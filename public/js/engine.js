// Schema 2. The model judges meaning; this file checks evidence and structure only.
// No keyword rule here may reclassify what a client's sentence means.
import { splitSentences } from './split.js';

export const KINDS = {
  confirmed: 'Confirmed', implied: 'Strongly implied', approximate: 'Approximate', proposed: 'Proposed, not final',
  conditional: 'Conditional', unresolved_implementation: 'Unresolved', existing_asset: 'Existing asset',
  client_responsibility: 'Client responsibility', developer_responsibility: 'Development team responsibility',
  external_dependency: 'External dependency', future_phase: 'Future phase', exclusion: 'Excluded', missing: 'Missing and material',
};
export const AREAS = {
  overview: 'OVERVIEW', objective: 'BUSINESS OBJECTIVES', users: 'USERS AND ROLES', feature: 'FUNCTIONAL REQUIREMENTS',
  permission: 'PERMISSIONS', nonfunctional: 'NON FUNCTIONAL REQUIREMENTS', security: 'SECURITY AND PRIVACY',
  budget: 'BUDGET', timeline: 'TIMELINE', payment: 'PAYMENTS', integration: 'THIRD PARTY SERVICES',
  support: 'DELIVERY AND SUPPORT', acceptance: 'ACCEPTANCE CRITERIA', other: 'OTHER',
};
export const BLOCKS = ['estimate', 'architecture', 'acceptance', 'nothing'];
export const MAX_CLIENT_QUESTIONS = 7;
const RANK = Object.fromEntries(BLOCKS.map((b, i) => [b, i]));

const text = (v, max = 600) => (typeof v === 'string' ? v.replace(/[*`]/g, '').replace(/\s+/g, ' ').trim().slice(0, max) : '');
const list = (v) => (Array.isArray(v) ? v.filter(Boolean) : []);
const escape = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

// Finds a quote in the message, forgiving only whitespace and quote-mark style.
export function locate(original, quote) {
  const tokens = text(quote).split(' ').filter(Boolean);
  if (!tokens.length) return null;
  const pattern = tokens.map((t) => escape(t).replace(/['’]/g, "['’]").replace(/["“”]/g, '["“”]')).join('\\s+');
  const match = original.match(new RegExp(pattern));
  return match && { start: match.index, end: match.index + match[0].length, quote: match[0] };
}

// Money the client never wrote is treated as invented.
const MONEY = /(?:₹|\$|\brs\.?\s?|\binr\s?)\s?\d[\d,.]*(?:\s?(?:lakh|crore|k))?|\b\d[\d,.]*\s?(?:lakh|crore|rupees)\b/gi;
const digits = (s) => s.toLowerCase().replace(/[^0-9a-z]/g, '').replace(/^(rs|inr)/, '');
export function inventedMoney(value, original) {
  const known = digits(original);
  return (value.match(MONEY) || []).some((m) => !known.includes(digits(m)));
}

const words = (s) => new Set(s.toLowerCase().match(/[a-z]{4,}/g) || []);
function similar(a, b) {
  const [x, y] = [words(a), words(b)];
  const shared = [...x].filter((w) => y.has(w)).length;
  return shared / (x.size + y.size - shared || 1) >= 0.6;
}

// Asking for an exact figure where the client gave an approximate one.
function asksExactAgain(question, findings) {
  const match = question.match(/\b(?:exact|precise)(?:ly)?\b.{0,30}?\b(budget|date|deadline|number|how many)\b|\bwhat (?:is|'s) your (budget)\b|\bhow many\b.{0,30}\bexactly\b/i);
  if (!match) return false;
  return findings.some((f) => f.kind === 'approximate');
}

export function buildAnalysis(original, reply) {
  const rejected = [];
  const findings = [];
  const unverified = [];
  for (const raw of list(reply.findings)) {
    const kind = KINDS[raw.kind] ? raw.kind : null;
    const statement = text(raw.statement);
    if (!kind || !statement) continue;
    const found = locate(original, raw.quote);
    const item = { kind, area: AREAS[raw.area] ? raw.area : 'other', statement, note: text(raw.note),
      quote: found?.quote ?? '', start: found?.start ?? -1, end: found?.end ?? -1 };
    // Only a "missing" entry may stand without the client's words.
    if (!found && kind !== 'missing') unverified.push(item);
    else if (inventedMoney(`${statement} ${item.note}`, original)) unverified.push(item);
    else findings.push(item);
  }

  const conflicts = [];
  for (const raw of list(reply.conflicts)) {
    const a = locate(original, raw.first);
    const b = locate(original, raw.second);
    const question = text(raw.question, 800);
    if (!a || !b || a.start === b.start || !question) { rejected.push('A conflict without two separate quotes'); continue; }
    conflicts.push({ topic: text(raw.topic, 80), a: a.quote, b: b.quote, impact: text(raw.impact), question,
      blocks: BLOCKS.includes(raw.blocks) ? raw.blocks : 'architecture' });
  }

  const recommendations = list(reply.recommendations).map((r) => ({ title: text(r.title, 100), detail: text(r.detail, 900),
    tradeoff: text(r.tradeoff), audience: r.audience === 'client' ? 'client' : 'team',
    phase: r.phase === 'later' ? 'later' : 'mvp' }))
    .filter((r) => r.title && r.detail && !inventedMoney(`${r.detail} ${r.tradeoff}`, original));

  const questions = [];
  const engineering = [];
  const topics = new Set();
  const sorted = list(reply.questions).map((q) => ({ topic: text(q.topic, 80).toLowerCase(), context: text(q.context),
    recommendation: text(q.recommendation, 900), question: text(q.question), why: text(q.why),
    owner: q.owner === 'engineering' ? 'engineering' : 'client', blocks: BLOCKS.includes(q.blocks) ? q.blocks : 'nothing' }))
    .filter((q) => q.question)
    .sort((a, b) => RANK[a.blocks] - RANK[b.blocks]);
  for (const q of sorted) {
    if (q.owner === 'engineering') engineering.push(q);
    else if (asksExactAgain(q.question, findings)) rejected.push(`Asked again for a figure already given: ${q.question}`);
    else if (inventedMoney(`${q.context} ${q.recommendation} ${q.question}`, original)) rejected.push(`Contained an amount the client never wrote: ${q.question}`);
    else if ((q.topic && topics.has(q.topic)) || questions.some((k) => similar(k.question, q.question))
      || conflicts.some((c) => similar(c.question, q.question) || (q.topic && c.topic.toLowerCase() === q.topic))) continue;
    else { topics.add(q.topic); questions.push(q); }
  }

  // Sentences no finding or conflict touches are shown, so nothing is silently lost.
  const spans = [...findings, ...conflicts.flatMap((c) => [locate(original, c.a), locate(original, c.b)])].filter((s) => s.start >= 0);
  const uncovered = splitSentences(original)
    .filter((s) => (s.text.match(/\S+/g) || []).length > 3 && !spans.some((x) => x.start < s.end && x.end > s.start))
    .map((s) => s.text);

  const clean = (values) => list(values).map((v) => text(v)).filter((v) => v && !inventedMoney(v, original));
  // "stated" must be backed by the client's words, otherwise it is downgraded.
  const backed = (basis, quote, fallback) => (basis === 'stated' && !locate(original, quote) ? fallback : basis);
  const profile = reply.project ?? {};
  const project = { type: text(profile.type, 120), businessModel: text(profile.businessModel), objective: text(profile.objective),
    roles: list(profile.roles).map((r) => ({ name: text(r.name, 80), does: text(r.does, 300),
      basis: backed(['stated', 'implied'].includes(r.basis) ? r.basis : 'recommended', r.quote, 'implied') }))
      .filter((r) => r.name) };
  const acceptance = list(reply.acceptance).map((a) => ({ criterion: text(a.criterion),
    basis: backed(a.basis === 'stated' ? 'stated' : 'proposed', a.quote, 'proposed') }))
    .filter((a) => a.criterion && !inventedMoney(a.criterion, original));

  // A risk must say what, why and what to do, and any quote must be real.
  const risks = [];
  for (const raw of list(reply.risks)) {
    const risk = { issue: text(raw.issue), why: text(raw.why), affects: text(raw.affects), action: text(raw.action),
      quote: locate(original, raw.quote)?.quote ?? '' };
    if (!risk.issue || !risk.why || !risk.action) rejected.push(`Risk without a reason or action: ${risk.issue}`);
    else if (text(raw.quote) && !risk.quote) rejected.push(`Risk quoting words the client never wrote: ${risk.issue}`);
    else if (inventedMoney(`${risk.issue} ${risk.why} ${risk.action}`, original)) rejected.push(`Risk with an invented amount: ${risk.issue}`);
    else risks.push(risk);
  }
  const warnings = questions.filter((q) => !q.recommendation).map((q) => `No recommended default, add one before sending: ${q.question}`);

  const analysis = { schema: 2, summary: clean(reply.summary), objectiveClear: reply.objectiveClear !== false,
    project, findings, unverified, conflicts, recommendations, questions, engineering, uncovered, rejected, warnings,
    acceptance, risks, assumptions: clean(reply.assumptions), developerDuties: clean(reply.developerDuties),
    budgetNotes: clean(reply.budgetNotes) };
  analysis.readiness = readiness(analysis);
  return analysis;
}

const STAGES = [
  ['Provisional estimate', ['estimate']],
  ['Final quotation', ['estimate', 'architecture']],
  ['Scope approval', ['estimate', 'architecture', 'acceptance']],
  ['Architecture and development', ['estimate', 'architecture']],
  ['Testing and sign off', ['acceptance']],
];

// Based on what each open decision blocks, never on a count of missing details.
export function readiness({ findings, conflicts, questions, objectiveClear }) {
  const open = [...conflicts.map((c) => ({ blocks: c.blocks, label: `Conflict: ${c.topic || c.question}` })),
    ...questions.map((q) => ({ blocks: q.blocks, label: q.topic || q.question }))];
  const at = (...levels) => open.filter((o) => levels.includes(o.blocks)).map((o) => o.label);
  const known = objectiveClear && findings.some((f) => f.kind !== 'missing');
  const stages = STAGES.map(([stage, levels]) => {
    const blockers = known ? at(...levels) : ['the product and its main workflow are not yet known', ...at(...levels)];
    return { stage, ready: !blockers.length, blockers };
  });
  const result = (status, reasons) => ({ status, reasons, stages });
  if (!known) return result('Needs clarification', ['The product and its main workflow are not yet known.', ...at('estimate')]);
  if (conflicts.some((c) => c.blocks === 'estimate')) return result('Blocked by a material decision', at('estimate'));
  if (at('estimate').length) return result('Needs clarification', at('estimate'));
  if (at('architecture').length) return result('Ready for estimation, with stated assumptions', at('architecture'));
  if (at('acceptance').length) return result('Ready for technical planning', at('acceptance'));
  if (open.length) return result('Ready with conditions', at('nothing'));
  return result('Ready for development', ['No open decision affects estimate, design or acceptance.']);
}

const section = (title, lines) => (lines.length ? ['', title, ...new Set(lines)] : []);

export function clientQuestions(analysis) {
  const clashes = analysis.conflicts.map((c) => ({ priority: 'Critical', choices: [], why: c.impact,
    text: `You wrote: ${c.a}\nYou also wrote: ${c.b}\n${c.question}` }));
  const rest = analysis.questions.map((q) => ({ choices: [], why: q.why,
    priority: q.blocks === 'estimate' ? 'Critical' : q.blocks === 'nothing' ? 'Optional' : 'Important',
    text: [q.context, q.recommendation, q.question].filter(Boolean).join('\n') }));
  return [...clashes, ...rest];
}

export function clientMessage(analysis) {
  const all = clientQuestions(analysis);
  const before = all.filter((q) => q.priority === 'Critical');
  const building = all.filter((q) => q.priority === 'Important');
  const later = all.filter((q) => q.priority === 'Optional');
  // Estimate blockers are never cut. Development questions fill what room is left.
  const soon = building.slice(0, Math.max(0, MAX_CLIENT_QUESTIONS - before.length));
  const next = building.slice(soon.length);
  const ideas = analysis.recommendations.filter((r) => r.audience === 'client'
    && !analysis.questions.some((q) => similar(`${r.title} ${r.detail}`, `${q.topic} ${q.recommendation}`))).slice(0, 3);
  const short = (q) => q.text.split('\n').slice(-2).join(' ');
  const lines = ['Hello,', '', 'Thank you for the details. Here is my understanding and what we need to settle.',
    ...section('WHAT I UNDERSTOOD', analysis.summary),
    ...section('OUR SUGGESTIONS (not agreed until you approve)', ideas.map((r) => `${r.title}: ${r.detail}`))];
  let number = 0;
  const ask = (title, group) => {
    if (!group.length) return;
    lines.push('', title);
    for (const q of group) {
      lines.push('', `${++number}. ${q.text}`);
      if (q.priority === 'Critical' && q.why) lines.push(`Why we ask: ${q.why}`);
      lines.push('Your answer:');
    }
  };
  ask('DECISIONS NEEDED BEFORE WE ESTIMATE', before);
  ask('DECISIONS NEEDED BEFORE WE BUILD', soon);
  if (!before.length && !soon.length) lines.push('', 'We have what we need to proceed. Please tell us if anything above is wrong.');
  lines.push(...section('WE WILL ASK THESE NEXT', next.map((q) => `- ${short(q)}`)),
    ...section('CAN BE DECIDED LATER', later.map((q) => `- ${short(q)}`)), '', 'Thank you.');
  return lines.join('\n');
}

const BASIS = { stated: 'Confirmed', implied: 'Strongly implied', recommended: 'Recommendation, not confirmed', proposed: 'Recommendation, not confirmed' };
const WHEN = { estimate: 'Before estimate', architecture: 'Before development', acceptance: 'Before sign off', nothing: 'Can wait' };
// Each finding is listed once: its kind decides the section first, then its area.
const BY_KIND = { exclusion: 'excluded', existing_asset: 'assets', client_responsibility: 'client', developer_responsibility: 'developer',
  external_dependency: 'depends', future_phase: 'future', unresolved_implementation: 'open', missing: 'open' };
const BY_AREA = { feature: 'features', payment: 'features', integration: 'features', users: 'roles', permission: 'roles',
  nonfunctional: 'quality', security: 'quality', budget: 'money', timeline: 'money', acceptance: 'accept',
  overview: 'overview', objective: 'objective', support: 'other', other: 'other' };

export function internalBrief(analysis) {
  const { findings, conflicts, recommendations, engineering, project, readiness: ready } = analysis;
  const line = (f) => `[${KINDS[f.kind]}] ${f.statement}${f.note ? ` (${f.note})` : ''}${f.quote ? ` | Client wrote: ${f.quote}` : ''}`;
  const found = (bucket) => findings.filter((f) => (BY_KIND[f.kind] ?? BY_AREA[f.area]) === bucket).map(line);
  const advice = (r) => `[Recommendation] ${r.title}: ${r.detail}${r.tradeoff ? ` Trade-off: ${r.tradeoff}` : ''}`;
  const excluded = found('excluded');
  return [
    'YOUR PROJECT NOTES (do not send to the client)',
    ...section('READINESS', [ready.status, ...ready.reasons.map((r) => `Open: ${r}`),
      ...ready.stages.map((s) => `${s.stage}: ${s.ready ? 'ready' : `waiting on ${s.blockers.join('; ')}`}`)]),
    ...section('PROJECT OVERVIEW', [project.type && `Type: ${project.type}`,
      project.businessModel && `How it works (our reading): ${project.businessModel}`, ...found('overview')].filter(Boolean)),
    ...section('BUSINESS OBJECTIVE', [project.objective && `Our reading: ${project.objective}`, ...found('objective')].filter(Boolean)),
    ...section('USER ROLES AND PERMISSIONS', [...project.roles.map((r) => `[${BASIS[r.basis]}] ${r.name}: ${r.does}`), ...found('roles')]),
    ...section('CONTRADICTIONS', conflicts.map((c) => `${c.topic}: ${c.a} / ${c.b}. ${c.impact}`)),
    ...section('FUNCTIONAL REQUIREMENTS', found('features')),
    ...section('NON FUNCTIONAL REQUIREMENTS', found('quality')),
    ...section('CONFIRMED EXCLUSIONS', excluded.length ? excluded : ['No explicit exclusions provided.']),
    ...section('EXISTING ASSETS', found('assets')),
    ...section('UNRESOLVED DECISIONS', [...analysis.questions.map((q) => `${WHEN[q.blocks]}: ${q.question}${q.recommendation ? ` Proposed default: ${q.recommendation}` : ''}`), ...found('open')]),
    ...section('ASSUMPTIONS', analysis.assumptions),
    ...section('DEPENDENCIES', found('depends')),
    ...section('CLIENT RESPONSIBILITIES', found('client')),
    ...section('DEVELOPER RESPONSIBILITIES', [...found('developer'), ...analysis.developerDuties.map((d) => `[Proposed] ${d}`)]),
    ...section('ACCEPTANCE CRITERIA', [...found('accept'), ...analysis.acceptance.map((a) => `[${BASIS[a.basis]}] ${a.criterion}`)]),
    ...section('BUDGET AND TIMELINE', [...found('money'), ...analysis.budgetNotes]),
    ...section('SCOPE RISKS', analysis.risks.map((r) => `${r.issue} Why: ${r.why}${r.affects ? ` Affects: ${r.affects}` : ''} Action: ${r.action}${r.quote ? ` | Client wrote: ${r.quote}` : ''}`)),
    ...section('RECOMMENDED MVP', recommendations.filter((r) => r.phase === 'mvp').map(advice)),
    ...section('FUTURE PHASE', [...found('future'), ...recommendations.filter((r) => r.phase === 'later').map(advice)]),
    ...section('OTHER STATED DETAILS', found('other')),
    ...section('ENGINEERING DECISIONS, NOT FOR THE CLIENT', engineering.map((q) => `${q.question} ${q.recommendation}`)),
    ...section('CHECK BEFORE SENDING', analysis.warnings),
    ...section('NOT CLASSIFIED, READ THESE YOURSELF', analysis.uncovered),
    ...section('UNVERIFIED, NOT TRACEABLE TO THE MESSAGE', analysis.unverified.map((f) => f.statement)),
  ].join('\n');
}
