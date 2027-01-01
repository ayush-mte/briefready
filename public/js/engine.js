// Schema 2. The model judges meaning; this file checks evidence and structure only.
// No keyword rule here may reclassify what a client's sentence means.
import { splitSentences } from './split.js';
import { NEGATION, LIMITS } from './words.js';

export const KINDS = {
  confirmed: 'Confirmed', implied: 'Strongly implied', approximate: 'Approximate', proposed: 'Proposed, not final',
  conditional: 'Conditional', unresolved_implementation: 'Unresolved', existing_asset: 'Existing asset',
  client_responsibility: 'Client responsibility', developer_responsibility: 'Development team responsibility',
  external_dependency: 'External dependency', future_phase: 'Future phase', exclusion: 'Excluded', missing: 'Missing and material',
};
// Set only by the merge with the word rules, never by the model.
export const LABELS = { ...KINDS, disputed: 'Disputed, needs review', detected: 'Found by word rules only, check' };
export const AREAS = {
  overview: 'OVERVIEW', objective: 'BUSINESS OBJECTIVES', users: 'USERS AND ROLES', feature: 'FUNCTIONAL REQUIREMENTS',
  permission: 'PERMISSIONS', nonfunctional: 'NON FUNCTIONAL REQUIREMENTS', security: 'SECURITY AND PRIVACY',
  budget: 'BUDGET', timeline: 'TIMELINE', payment: 'PAYMENTS', integration: 'THIRD PARTY SERVICES',
  support: 'DELIVERY AND SUPPORT', acceptance: 'ACCEPTANCE CRITERIA', other: 'OTHER',
};
export const BLOCKS = ['estimate', 'scope', 'architecture', 'acceptance', 'nothing'];
export const PRIORITIES = ['critical', 'high', 'medium', 'low'];
export const CATEGORIES = ['scope', 'feature', 'roles and permissions', 'workflow', 'payment', 'pricing', 'scheduling', 'data and privacy',
  'security', 'integration', 'platform', 'operations', 'budget', 'timeline', 'acceptance', 'future phase'];
const OWNERS = { client: 'Client approval required', developer: 'Developer technical decision', joint: 'Joint decision', external: 'External dependency' };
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

// The model's restatement must not drop a denial or change a number. If it might have, show the client's words.
const NEGATES = new RegExp(NEGATION.source, 'i');
const numbers = (s) => (s.match(/\d[\d,]*(?:\.\d+)?/g) || []).map((n) => n.replace(/,/g, ''));
function distorted(item, original) {
  if (!item.quote) return false;
  const denied = item.kind !== 'exclusion' && NEGATES.test(item.quote.replace(LIMITS, ''))
    && !NEGATES.test(item.statement) && !/\b(?:exclu\w+|without|only|undecided|unapproved)\b/i.test(item.statement);
  const known = new Set(numbers(original));
  return denied || numbers(item.statement).some((n) => !known.has(n));
}

const sameStart = (a, b) => a.statements.map((s) => s.start).sort().join() === b.statements.map((s) => s.start).sort().join();
const repeats = (a, b) => sameStart(a, b) && (a.title.toLowerCase() === b.title.toLowerCase() || similar(a.question, b.question))
  && (a.statements.length > 0 || a.question.toLowerCase() === b.question.toLowerCase());

export const byUrgency = (a, b) => RANK[a.blocks] - RANK[b.blocks]
  || PRIORITIES.indexOf((a.decision ?? a).priority) - PRIORITIES.indexOf((b.decision ?? b).priority);
export const conflictView = (d) => ({ topic: d.title, impact: d.issue, a: d.statements[0].quote, b: d.statements[1].quote,
  blocks: d.blocks, why: d.why, decision: d, question: [d.recommendation, d.question].filter(Boolean).join('\n') });
export const questionView = (d, decision = d) => ({ topic: d.title.toLowerCase(), context: d.context,
  recommendation: d.recommendation || (d.options.length ? `Options: ${d.options.join('; ')}.` : ''),
  question: d.question, why: d.why, blocks: d.blocks, decision });

// Each decision is one record. Conflicts and client questions are views of it.
function decide(original, raw, rejected) {
  const said = list(raw.statements).map((s) => ({ who: text(s.who, 60), found: locate(original, s.quote) })).filter((s) => s.found)
    .map((s) => ({ who: s.who && original.toLowerCase().includes(s.who.toLowerCase()) ? s.who : '', quote: s.found.quote, start: s.found.start }));
  const two = new Set(said.map((s) => s.start)).size > 1;
  if (raw.kind === 'conflict' && !two) rejected.push(`Claimed conflict without two quotes, kept as an open decision: ${text(raw.topic)}`);
  const d = { title: text(raw.topic, 80), category: CATEGORIES.includes(raw.category) ? raw.category : 'scope',
    conflict: raw.kind === 'conflict' && two, statements: said, issue: text(raw.issue), options: list(raw.options).map((o) => text(o)).filter(Boolean),
    context: text(raw.context), recommendation: text(raw.recommendation, 900), reason: text(raw.reason), tradeoff: text(raw.tradeoff),
    question: text(raw.question, 800), why: text(raw.why), ifPostponed: text(raw.ifPostponed), impact: text(raw.impact),
    owner: OWNERS[raw.owner] ? raw.owner : 'client', approver: text(raw.approver, 80) || 'not stated',
    priority: PRIORITIES.includes(raw.priority) ? raw.priority : 'medium', blocks: BLOCKS.includes(raw.blocks) ? raw.blocks : 'nothing' };
  if (inventedMoney([d.context, d.recommendation, d.question, d.options.join(' ')].join(' '), original)) {
    rejected.push(`Decision removed, it contained an amount the client never wrote: ${d.title}`);
    return null;
  }
  return d.question ? d : null;
}

export function buildAnalysis(original, reply) {
  const rejected = [];
  const decisions = list(reply.decisions).map((raw) => decide(original, raw, rejected)).filter(Boolean)
    .sort(byUrgency)
    .filter((d, i, all) => !all.slice(0, i).some((earlier) => repeats(earlier, d)));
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
    else {
      if (distorted(item, original)) {
        item.statement = item.quote;
        item.note = [item.note, 'Shown in your words: the AI wording may have changed a number or a denial'].filter(Boolean).join('. ');
      }
      if (!findings.some((f) => f.kind === item.kind && f.start === item.start && f.statement.toLowerCase() === item.statement.toLowerCase())) findings.push(item);
    }
  }

  const joined = (...parts) => parts.filter(Boolean).join(' ');
  const conflicts = decisions.filter((d) => d.conflict && d.owner !== 'developer').map(conflictView);

  const recommendations = list(reply.recommendations).map((r) => ({ title: text(r.title, 100), detail: text(r.detail, 900),
    tradeoff: text(r.tradeoff), audience: r.audience === 'client' ? 'client' : 'team',
    phase: r.phase === 'later' ? 'later' : 'mvp' }))
    .filter((r) => r.title && r.detail && !inventedMoney(`${r.detail} ${r.tradeoff}`, original));

  const questions = [];
  const engineering = [];
  for (const d of decisions) {
    const q = questionView(d);
    if (d.owner === 'developer') engineering.push({ ...q, recommendation: joined(d.recommendation, d.reason) });
    else if (d.conflict || conflicts.some((c) => c.topic.toLowerCase() === q.topic && q.topic)) continue;
    else if (asksExactAgain(q.question, findings)) rejected.push(`Asked again for a figure already given: ${q.question}`);
    else if (questions.some((k) => k.topic === q.topic || similar(k.question, q.question))) continue;
    else questions.push(q);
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
    workflows: list(profile.workflows).map((w) => text(w)).filter(Boolean), roles: list(profile.roles).map((r) => ({ name: text(r.name, 80), does: text(r.does, 300),
      basis: backed(['stated', 'implied'].includes(r.basis) ? r.basis : 'recommended', r.quote, 'implied') }))
      .filter((r) => r.name) };
  const acceptance = list(reply.acceptance).map((a) => ({ criterion: text(a.criterion),
    basis: backed(a.basis === 'stated' ? 'stated' : 'proposed', a.quote, 'proposed') }))
    .filter((a) => a.criterion && !inventedMoney(a.criterion, original));

  // A risk must say what, why and what to do, and any quote must be real.
  const risks = [];
  for (const raw of list(reply.risks)) {
    const risk = { issue: text(raw.issue), why: text(raw.why), affects: text(raw.affects), action: text(raw.action),
      quote: locate(original, raw.quote)?.quote ?? '', severity: PRIORITIES.includes(raw.severity) ? raw.severity : 'medium',
      owner: text(raw.owner, 80) || 'not assigned' };
    if (!risk.issue || !risk.why || !risk.action) rejected.push(`Risk without a reason or action: ${risk.issue}`);
    else if (text(raw.quote) && !risk.quote) rejected.push(`Risk quoting words the client never wrote: ${risk.issue}`);
    else if (inventedMoney(`${risk.issue} ${risk.why} ${risk.action}`, original)) rejected.push(`Risk with an invented amount: ${risk.issue}`);
    else risks.push(risk);
  }
  const warnings = decisions.filter((d) => d.owner !== 'developer' && !d.recommendation && !d.options.length)
    .map((d) => `No default or options, add them before sending: ${d.question}`);

  const analysis = { schema: 2, summary: clean(reply.summary), objectiveClear: reply.objectiveClear !== false,
    decisions, project, findings, unverified, conflicts, recommendations, questions, engineering, uncovered, rejected, warnings,
    acceptance, risks, assumptions: clean(reply.assumptions), developerDuties: clean(reply.developerDuties),
    budgetNotes: clean(reply.budgetNotes) };
  analysis.readiness = readiness(analysis);
  return analysis;
}

const STAGES = [
  ['Provisional estimate', ['estimate']],
  ['Final quotation', ['estimate', 'scope', 'architecture']],
  ['Scope approval', ['estimate', 'scope', 'acceptance']],
  ['Architecture', ['estimate', 'architecture']],
  ['Development', ['estimate', 'scope', 'architecture']],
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
  if (at('scope', 'architecture').length) return result('Ready for estimation, with stated assumptions', at('scope', 'architecture'));
  if (at('acceptance').length) return result('Ready for technical planning', at('acceptance'));
  if (open.length) return result('Ready with conditions', at('nothing'));
  return result('Ready for development', ['No open decision affects estimate, design or acceptance.']);
}

const section = (title, lines) => (lines.length ? ['', title, ...new Set(lines)] : []);

export function clientQuestions(analysis) {
  const clashes = analysis.conflicts.map((c) => ({ priority: c.blocks === 'nothing' ? 'Optional' : 'Critical', choices: [], why: c.why || c.impact,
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

export const sourceName = (sources) => (sources.length > 1 ? 'AI + rules' : sources[0] === 'ai' ? 'AI' : 'rules');
const BASIS = { stated: 'Confirmed', implied: 'Strongly implied', recommended: 'Recommendation, not confirmed', proposed: 'Recommendation, not confirmed' };
const WHEN = { estimate: 'Before estimate', scope: 'Before scope approval', architecture: 'Before development', acceptance: 'Before testing', nothing: 'Later phase' };
const record = (d, i) => [`${i + 1}. ${d.title} (${d.conflict ? 'CONFLICT' : 'open'}, ${d.category}, ${d.priority} priority)`,
  ...d.statements.map((s) => `   ${s.who || 'Client'} wrote: ${s.quote}`),
  ...[['Issue', d.issue], ['Options', d.options.join('; ')], ['Recommended, NOT approved', d.recommendation], ['Reason', d.reason],
    ['Trade-off', d.tradeoff], ['Impact', d.impact], ['If postponed', d.ifPostponed]].filter(([, v]) => v).map(([k, v]) => `   ${k}: ${v}`),
  `   ${OWNERS[d.owner]}. Approver: ${d.approver}. ${WHEN[d.blocks]}. Approval pending.${d.sources?.join() === 'rules' ? ' Found by word rules only.' : d.sources?.length > 1 ? ' Supported by AI and word rules.' : ''}`];
// Each finding is listed once: its kind decides the section first, then its area.
const BY_KIND = { disputed: 'open', exclusion: 'excluded', existing_asset: 'assets', client_responsibility: 'client', developer_responsibility: 'developer',
  external_dependency: 'depends', future_phase: 'future', unresolved_implementation: 'open', missing: 'open' };
const BY_AREA = { feature: 'features', payment: 'features', integration: 'features', users: 'roles', permission: 'roles',
  nonfunctional: 'quality', security: 'quality', budget: 'money', timeline: 'money', acceptance: 'accept',
  overview: 'overview', objective: 'objective', support: 'other', other: 'other' };

export function internalBrief(analysis) {
  const { findings, conflicts, recommendations, engineering, project, readiness: ready } = analysis;
  const line = (f) => `[${LABELS[f.kind]}${f.sources ? `, ${sourceName(f.sources)}` : ''}] ${f.statement}${f.note ? ` (${f.note})` : ''}${f.quote ? ` | Client wrote: ${f.quote}` : ''}`;
  const found = (bucket) => findings.filter((f) => (BY_KIND[f.kind] ?? BY_AREA[f.area]) === bucket).map(line);
  const advice = (r) => `[Recommendation] ${r.title}: ${r.detail}${r.tradeoff ? ` Trade-off: ${r.tradeoff}` : ''}`;
  const excluded = found('excluded');
  return [
    'YOUR PROJECT NOTES (do not send to the client)',
    ...section('ANALYSIS SOURCES', analysis.sources ?? []),
    ...section('THE AI AND WORD RULES READ THESE DIFFERENTLY', (analysis.disagreements ?? []).map((d) => `${d.quote} | AI: ${d.ai}. Word rules: ${d.rules}.`)),
    ...section('READINESS', [ready.status, ...ready.reasons.map((r) => `Open: ${r}`),
      ...ready.stages.map((s) => `${s.stage}: ${s.ready ? 'ready' : `waiting on ${s.blockers.join('; ')}`}`)]),
    ...section('PROJECT OVERVIEW', [project.type && `Type: ${project.type}`,
      project.businessModel && `How it works (our reading): ${project.businessModel}`, ...found('overview')].filter(Boolean)),
    ...section('BUSINESS OBJECTIVE', [project.objective && `Our reading: ${project.objective}`, ...found('objective')].filter(Boolean)),
    ...section('USER ROLES AND PERMISSIONS', [...project.roles.map((r) => `[${BASIS[r.basis]}] ${r.name}: ${r.does}`), ...found('roles')]),
    ...section('FUNCTIONAL REQUIREMENTS', found('features')),
    ...section('NON FUNCTIONAL REQUIREMENTS', found('quality')),
    ...section('CONFIRMED EXCLUSIONS', excluded.length ? excluded : ['No explicit exclusions provided.']),
    ...section('EXISTING ASSETS', found('assets')),
    ...section('BUSINESS WORKFLOWS', project.workflows),
    ...(analysis.decisions.length ? ['', 'DECISION REGISTER', ...analysis.decisions.flatMap(record)] : []),
    ...section('OTHER UNRESOLVED ITEMS', found('open')),
    ...section('ASSUMPTIONS', analysis.assumptions),
    ...section('DEPENDENCIES', found('depends')),
    ...section('CLIENT RESPONSIBILITIES', found('client')),
    ...section('DEVELOPER RESPONSIBILITIES', [...found('developer'), ...analysis.developerDuties.map((d) => `[Proposed] ${d}`)]),
    ...section('ACCEPTANCE CRITERIA', [...found('accept'), ...analysis.acceptance.map((a) => `[${BASIS[a.basis]}] ${a.criterion}`)]),
    ...section('BUDGET AND TIMELINE', [...found('money'), ...analysis.budgetNotes]),
    ...section('SCOPE RISKS', analysis.risks.map((r) => `${r.issue} Why: ${r.why}${r.affects ? ` Affects: ${r.affects}` : ''} Action: ${r.action} Severity: ${r.severity}. Owner: ${r.owner}.${r.quote ? ` | Client wrote: ${r.quote}` : ''}`)),
    ...section('RECOMMENDED MVP', recommendations.filter((r) => r.phase === 'mvp').map(advice)),
    ...section('FUTURE PHASE', [...found('future'), ...recommendations.filter((r) => r.phase === 'later').map(advice)]),
    ...section('OTHER STATED DETAILS', found('other')),
    ...section('ENGINEERING DECISIONS, NOT FOR THE CLIENT', engineering.map((q) => `${q.question} ${q.recommendation}`)),
    ...section('WORD RULE CHECKS, FOR YOU ONLY (skip any already answered above)', analysis.ruleChecks ?? []),
    ...section('CHECK BEFORE SENDING', [...analysis.warnings, ...analysis.rejected]),
    ...section('NOT CLASSIFIED, READ THESE YOURSELF', analysis.uncovered),
    ...section('UNVERIFIED, NOT TRACEABLE TO THE MESSAGE', analysis.unverified.map((f) => f.statement)),
  ].join('\n');
}
