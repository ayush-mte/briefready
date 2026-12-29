// Schema 2. The model judges meaning; this file checks evidence and structure only.
// No keyword rule here may reclassify what a client's sentence means.
import { splitSentences } from './split.js';

export const KINDS = {
  confirmed: 'Confirmed', implied: 'Strongly implied', approximate: 'Approximate', proposed: 'Proposed, not final',
  conditional: 'Conditional', unresolved_implementation: 'Implementation undecided', existing_asset: 'Existing asset',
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

  const analysis = { schema: 2, summary: list(reply.summary).map((s) => text(s)).filter((s) => s && !inventedMoney(s, original)),
    objectiveClear: reply.objectiveClear !== false, findings, unverified, conflicts, recommendations, questions, engineering,
    uncovered, rejected, risks: list(reply.risks).map((r) => text(r)).filter((r) => r && !inventedMoney(r, original)) };
  analysis.readiness = readiness(analysis);
  return analysis;
}

// Based on what each open decision blocks, never on a count of missing details.
export function readiness({ findings, conflicts, questions, objectiveClear }) {
  const open = [...conflicts.map((c) => ({ blocks: c.blocks, label: `Conflict: ${c.topic || c.question}` })),
    ...questions.map((q) => ({ blocks: q.blocks, label: q.topic || q.question }))];
  const at = (level) => open.filter((o) => o.blocks === level).map((o) => o.label);
  const result = (status, reasons) => ({ status, reasons });
  if (!objectiveClear || !findings.some((f) => f.kind !== 'missing')) {
    return result('Needs clarification', ['The product and its main workflow are not yet known.', ...at('estimate')]);
  }
  const conflictStops = conflicts.filter((c) => c.blocks === 'estimate');
  if (conflictStops.length) return result('Blocked by a material decision', at('estimate'));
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
  const now = all.filter((q) => q.priority !== 'Optional').slice(0, MAX_CLIENT_QUESTIONS);
  const later = all.filter((q) => !now.includes(q));
  const ideas = analysis.recommendations.filter((r) => r.audience === 'client');
  const lines = ['Hello,', '', 'Thank you for the details. Here is my understanding and what we need to settle.',
    ...section('WHAT I UNDERSTOOD', analysis.summary),
    ...section('OUR SUGGESTIONS (not agreed until you approve)', ideas.map((r) => `${r.title}: ${r.detail}`))];
  if (now.length) {
    lines.push('', 'DECISIONS WE NEED');
    now.forEach((q, i) => lines.push('', `${i + 1}. ${q.text}`, 'Your answer:'));
  } else lines.push('', 'We have what we need to proceed. Please tell us if anything above is wrong.');
  lines.push(...section('CAN BE DECIDED LATER', later.map((q) => `- ${q.text.split('\n').at(-1)}`)), '', 'Thank you.');
  return lines.join('\n');
}

export function internalBrief(analysis) {
  const { findings, conflicts, recommendations, engineering, readiness: ready } = analysis;
  const line = (f) => `[${KINDS[f.kind]}] ${f.statement}${f.note ? ` (${f.note})` : ''}${f.quote ? ` | Client wrote: ${f.quote}` : ''}`;
  const advice = (r) => `${r.title}: ${r.detail}${r.tradeoff ? ` Trade-off: ${r.tradeoff}` : ''}`;
  return [
    'YOUR PROJECT NOTES (do not send to the client)',
    ...section('READINESS', [ready.status, ...ready.reasons]),
    ...section('CONTRADICTIONS', conflicts.map((c) => `${c.topic}: ${c.a} / ${c.b}. ${c.impact}`)),
    ...Object.entries(AREAS).flatMap(([key, title]) => section(title, findings.filter((f) => f.area === key).map(line))),
    ...section('PROPOSED FIRST RELEASE (our recommendation)', recommendations.filter((r) => r.phase === 'mvp').map(advice)),
    ...section('RECOMMENDED FOR LATER', recommendations.filter((r) => r.phase === 'later').map(advice)),
    ...section('OPEN DECISIONS', analysis.questions.map((q) => `${q.question} Blocks: ${q.blocks}. ${q.why}`)),
    ...section('ENGINEERING DECISIONS (do not ask the client)', engineering.map((q) => `${q.question} ${q.recommendation}`)),
    ...section('RISKS AND ASSUMPTIONS', analysis.risks),
    ...section('NOT INCLUDED', findings.some((f) => f.kind === 'exclusion') ? [] : ['No explicit exclusions provided.']),
    ...section('NOT CLASSIFIED, READ THESE YOURSELF', analysis.uncovered),
    ...section('UNVERIFIED, NOT TRACEABLE TO THE MESSAGE', analysis.unverified.map((f) => f.statement)),
  ].join('\n');
}
