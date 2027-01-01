// One analysis from two engines. The model judges meaning; the word rules catch
// figures and statements it left out, and point at readings they disagree with.
// Nothing found only by the rules is ever confirmed.
import { rulesOnly } from './pipeline.js';
import { readSentences } from './rules.js';
import { findConflicts, applyConflicts, openConflicts, touches } from './conflicts.js';
import { topicQuestions } from './topics.js';
import { codeRisks } from './advice.js';
import { UNDECIDED } from './labels.js';
import { responsibility } from './who.js';
import { NEGATION, LIMITS } from './words.js';
import { buildAnalysis, readiness, conflictView, questionView, byUrgency } from './engine.js';

export const normalise = (message) => String(message ?? '').replace(/\r\n?/g, '\n').normalize('NFC');

export function runRules(original) {
  const items = rulesOnly(original);
  const conflicts = findConflicts(original);
  applyConflicts(items, conflicts);
  return { items, conflicts, topics: topicQuestions(items, openConflicts(conflicts)), risks: codeRisks(original) };
}

const UNAPPROVED = /\b(?:not (?:yet )?(?:been )?(?:approved|agreed|confirmed|finali[sz]ed|decided)|unapproved|(?:was|is|been) (?:discussed|suggested|proposed|floated))\b/i;
const OPTIONAL = /\b(?:maybe|perhaps|possibly|might|optional(?:ly)?|nice to have|would be nice)\b/i;
const CONDITIONAL = /\bif (?:possible|(?:the |our )?budget|(?:\w+ ){1,3}(?:is|are) (?:included|approved))\b/i;
const FUTURE = /\b(?:phase (?:2|two|ii)|later (?:phase|release|version)|in (?:a |the )?future|eventually|in a later)\b/i;
const AT_LAUNCH = /\b(?:at launch|(?:in|for) the (?:first release|first version|mvp))\b/i;

// Reasons a sentence should not be read as settled.
function doubts(text) {
  return [[UNDECIDED, 'undecided'], [UNAPPROVED, 'not approved'], [CONDITIONAL, 'conditional'], [FUTURE, 'for later'], [OPTIONAL, 'optional']]
    .filter(([pattern]) => pattern.test(text)).map(([, name]) => name);
}

// "…may take 100 days; this is not approved." The second half speaks about the first.
const BACK_REFERENCE = /^(?:but |and )?(?:this|that|it)\b/i;

// Figures that change price or schedule, checked one by one against what the model quoted.
const FIGURES = [
  ['money', /(?:₹|\$|\brs\.?\s?|\binr\s?)\s?\d[\d,.]*\d?(?:\s?(?:lakhs?|crores?|k)\b)?|\b\d[\d,.]*\s?(?:lakhs?|crores?|rupees)\b/gi],
  ['payment', /\b\d+(?:\.\d+)?\s?%/g],
  ['timeline', /\b\d+(?:\s?(?:-|–|to)\s?\d+)?[- ](?:days?|weeks?|months?)\b|\b\d{1,2}(?:st|nd|rd|th)? (?:january|february|march|april|may|june|july|august|september|october|november|december)\b/gi],
  ['other', /\b\d[\d,]*\+?\s(?:[a-z]+ )?(?:users|customers|tenants|owners|properties|listings|registrations|orders|students|patients|restaurants|staff|products|branches)\b/gi],
];
const spot = (match) => ({ start: match.index, end: match.index + match[0].length, value: match[0] });
const figures = (original) => FIGURES.flatMap(([area, pattern]) => [...original.matchAll(pattern)].map((m) => ({ area, ...spot(m) })));
// "no cash", "must not be shown": the denying word itself must have been read.
const negations = (original) => [...original.replace(LIMITS, (m) => ' '.repeat(m.length))
  .matchAll(new RegExp(NEGATION.source, 'gi'))].map((m) => ({ area: 'other', ...spot(m) }));

const overlaps = (a, b) => a.start < b.end && b.start < a.end;
const inside = (span, all) => all.some((x) => overlaps(span, x));
const spans = (decision) => decision.statements.map((s) => ({ start: s.start, end: s.start + s.quote.length }));

const AREA_OF = { deliverables: 'feature', features: 'feature', content: 'other', outOfScope: 'other', timeline: 'timeline',
  budget: 'budget', revisions: 'support', ownership: 'support', done: 'acceptance', context: 'overview', scale: 'nonfunctional',
  communication: 'support', support: 'support', technical: 'other', integrations: 'integration', security: 'security',
  infrastructure: 'nonfunctional', responsibility: 'support' };
// Which AI decision categories may describe the same clash as a rule alert.
const SAME_CLASH = { budget: ['budget', 'pricing'], timeline: ['timeline', 'scheduling'], deliverables: ['scope', 'platform', 'feature'],
  features: ['scope', 'feature', 'payment', 'platform'], revisions: ['acceptance'], content: ['scope'], done: ['acceptance'] };

function ruleKind(sentence, items, area) {
  if (UNDECIDED.test(sentence)) return 'unresolved_implementation';
  if (UNAPPROVED.test(sentence)) return 'proposed';
  if (FUTURE.test(sentence)) return 'future_phase';
  if (CONDITIONAL.test(sentence)) return 'conditional';
  if (OPTIONAL.test(sentence) || /\bprefers?\b/i.test(sentence) || items.some((i) => i.labels?.includes('Preferred'))) return 'proposed';
  if (area !== 'other' && items.some((i) => i.labels?.includes('Approximate'))) return 'approximate';
  if (items.some((i) => i.category === 'outOfScope' && i.status === 'confirmed')) return 'exclusion';
  return 'detected';
}

function ruleDecision({ title, category, statements, issue, question, why,
  recommendation = 'We recommend treating this as not agreed until you confirm one answer in writing.' }) {
  return { title, category, conflict: new Set(statements.map((s) => s.start)).size > 1, statements, issue, options: [],
    context: '', recommendation,
    reason: '', tradeoff: '', question, why, ifPostponed: 'The estimate has to assume an answer.', impact: '',
    owner: 'client', approver: 'not stated', priority: 'high', blocks: 'scope', sources: ['rules'] };
}

// Returns the same shape as buildAnalysis(), with the source of every record.
export function reconcile(original, ai, rules) {
  const analysis = structuredClone(ai);
  const sentences = readSentences(original);
  const sentenceAt = (at) => sentences.find((s) => at >= s.start && at < s.end);
  const live = rules.items.filter((i) => i.start >= 0 && !i.locked);
  const context = (sentence) => {
    const next = sentences[sentences.indexOf(sentence) + 1];
    return next && BACK_REFERENCE.test(next.text) && UNAPPROVED.test(next.text) ? `${sentence.text} ${next.text}` : sentence.text;
  };

  for (const d of analysis.decisions) d.sources = ['ai'];
  for (const f of analysis.findings) {
    f.sources = ['ai'];
    if (f.start >= 0 && live.some((i) => i.category && overlaps(i, f))) f.sources.push('rules');
  }

  // Disagreements: keep both readings and leave the finding open.
  const disagreements = [];
  for (const f of analysis.findings) {
    if (!['confirmed', 'implied'].includes(f.kind) || f.start < 0) continue;
    const sentence = sentenceAt(f.start);
    // A cue elsewhere in a sentence with several findings belongs to another clause.
    const alone = sentence && analysis.findings.filter((x) => x.start >= sentence.start && x.start < sentence.end).length === 1;
    const scope = alone ? sentence.text : f.quote;
    const why = doubts(scope);
    if (!why.length) continue;
    disagreements.push({ quote: scope, ai: f.kind, rules: why.join(', ') });
    f.note = [f.note, `AI read this as ${f.kind}; word rules found wording that is ${why.join(', ')}`].filter(Boolean).join('. ');
    f.kind = 'disputed';
    f.sources = ['ai', 'rules'];
  }
  for (const f of analysis.findings) {
    if (f.kind !== 'future_phase' || !AT_LAUNCH.test(f.quote) || FUTURE.test(f.quote)) continue;
    disagreements.push({ quote: f.quote, ai: 'future phase', rules: 'wanted at launch' });
    f.kind = 'disputed';
    f.sources = ['ai', 'rules'];
  }

  // Contradictions found by the rules join the model's record, or become their own.
  for (const c of rules.conflicts) {
    const sides = [c.a, c.b].map((s) => ({ who: '', quote: s.quote, start: s.start, end: s.end }));
    const hits = (d) => sides.filter((side) => d.statements.some((s) => touches({ start: s.start, end: s.start + s.quote.length }, side)));
    const match = analysis.decisions.find((d) => hits(d).length === 2 || (hits(d).length === 1 && SAME_CLASH[c.category]?.includes(d.category)));
    if (match) {
      match.sources = ['ai', 'rules'];
      const seen = hits(match);
      for (const { who, quote, start } of sides.filter((side) => !seen.includes(side))) match.statements.push({ who, quote, start });
      continue;
    }
    const statements = sides.filter((s, i) => !i || s.start !== sides[0].start).map(({ who, quote, start }) => ({ who, quote, start }));
    analysis.decisions.push(ruleDecision({ title: c.label, category: SAME_CLASH[c.category]?.[0] ?? 'scope', statements,
      issue: `Two different answers about ${c.label}.`, question: `Which answer about ${c.label} is right?`,
      why: 'The two answers lead to different plans.' }));
  }

  // A figure nobody has approved needs a decision, whether or not the model raised one.
  for (const figure of figures(original).filter((f) => f.area === 'money' || f.area === 'payment')) {
    const sentence = sentenceAt(figure.start);
    if (!sentence || !UNAPPROVED.test(context(sentence)) || analysis.decisions.some((d) => inside(sentence, spans(d)))) continue;
    analysis.decisions.push(ruleDecision({ title: `Approval of ${figure.value}`, category: figure.area === 'money' ? 'budget' : 'pricing',
      statements: [{ who: '', quote: sentence.text, start: sentence.start }], issue: `${figure.value} is mentioned but not approved.`,
      question: `Is ${figure.value} approved?`, why: 'It changes what can be priced and promised.',
      recommendation: 'We recommend treating it as not approved until you confirm it in writing.' }));
  }

  // Statements, figures and denials the model did not quote anywhere.
  const read = [...analysis.findings.filter((f) => f.start >= 0), ...analysis.decisions.filter((d) => d.sources.includes('ai')).flatMap(spans)];
  const gaps = [...figures(original), ...negations(original)].filter((x) => !inside(x, read));
  for (const sentence of sentences) {
    const items = live.filter((i) => i.start >= sentence.start && i.start < sentence.end);
    const missed = gaps.filter((g) => overlaps(g, sentence));
    const unread = !inside(sentence, read) && items.some((i) => i.category);
    // Instructions aimed at a tool are locked by the rules and never promoted.
    if ((!unread && !missed.length) || rules.items.some((i) => i.locked && overlaps(i, sentence))) continue;
    const area = missed.find((g) => g.area !== 'other')?.area ?? AREA_OF[items.find((i) => i.category)?.category] ?? 'other';
    analysis.findings.push({ kind: ruleKind(context(sentence), items, area), area, statement: sentence.text,
      note: missed.length ? `The AI did not quote: ${[...new Set(missed.map((g) => g.value))].join(', ')}` : 'The AI did not quote this',
      quote: sentence.text, start: sentence.start, end: sentence.end, sources: ['rules'] });
  }

  // Number records, then rebuild the two views from the one decision list.
  analysis.decisions.sort(byUrgency);
  analysis.decisions.forEach((d, i) => { d.id = `D${i + 1}`; d.status = 'pending'; });
  analysis.findings.forEach((f, i) => {
    f.id = `R${i + 1}`;
    f.confidence = f.sources.length === 2 && f.kind !== 'disputed' ? 'high' : f.sources[0] === 'ai' ? 'medium' : 'low';
    f.status = ['disputed', 'detected'].includes(f.kind) ? 'needs_review' : f.kind === 'confirmed' ? 'confirmed' : 'open';
    f.stakeholder = f.quote ? responsibility(f.quote)?.who ?? '' : '';
  });
  const known = (d) => analysis.questions.some((q) => q.decision.id === d.id) || analysis.engineering.some((q) => q.decision.id === d.id)
    || analysis.conflicts.some((c) => c.decision.id === d.id);
  for (const d of analysis.decisions.filter((x) => x.sources.join() === 'rules' && !known(x))) {
    if (d.conflict) analysis.conflicts.push(conflictView(d));
    else analysis.questions.push(questionView({ ...d, context: `You wrote: ${d.statements[0].quote}` }, d));
  }
  analysis.conflicts.sort(byUrgency);
  analysis.questions.sort(byUrgency);

  const quoted = [...analysis.findings.filter((f) => f.start >= 0), ...analysis.decisions.flatMap(spans)];
  analysis.uncovered = analysis.uncovered.filter((text) => !inside({ start: original.indexOf(text), end: original.indexOf(text) + text.length }, quoted));
  analysis.disagreements = disagreements;
  // Template questions and risks are for the developer to read, never sent as they are.
  const raised = analysis.risks.filter((r) => r.quote).map((r) => ({ start: original.indexOf(r.quote), end: original.indexOf(r.quote) + r.quote.length }));
  analysis.ruleChecks = [
    ...rules.topics.map((t) => `Topic to check: ${t.gap} (${t.priority.toLowerCase()})`),
    ...rules.risks.filter((risk) => !raised.some((span) => risk.includes(original.slice(span.start, span.end)))),
    ...rules.items.filter((i) => i.locked).map((i) => `Not treated as a requirement, it reads like an instruction: ${i.quote}`),
  ];
  analysis.readiness = readiness(analysis);
  return analysis;
}

export const reviewCount = (analysis) => analysis.findings.filter((f) => ['disputed', 'detected'].includes(f.kind)).length;

// Runs both engines on the same text. One failing never discards the other.
// mode: hybrid | ai-only | rules-only | failed
export async function analyseHybrid(message, { requestAI, rules = runRules, merge = reconcile }) {
  const text = normalise(message);
  const [model, words] = await Promise.allSettled([
    (async () => {
      const reply = await requestAI(text);
      const built = buildAnalysis(text, reply);
      // A reply in which no statement traces back to the message is a failure.
      if (!built.findings.length) throw new Error('The AI reply could not be traced to your message. (code: SCHEMA_VALIDATION_ERROR)');
      return { reply, built };
    })(),
    (async () => rules(text))(),
  ]);
  const result = { text, mode: 'failed', analysis: null, rules: words.value ?? null, raw: { reply: model.value?.reply ?? null },
    errors: { ai: model.reason?.message ?? null, rules: words.reason?.message ?? null, merge: null } };
  if (!model.value) return { ...result, mode: words.value ? 'rules-only' : 'failed' };
  if (!words.value) return { ...result, mode: 'ai-only', analysis: label(model.value.built, ['AI analysis only. The word rules did not run.']) };
  try {
    const merged = merge(text, model.value.built, words.value);
    return { ...result, mode: 'hybrid', analysis: label(merged, ['Gemini AI and word rules both contributed.']) };
  } catch (error) {
    result.errors.merge = error.message;
    return { ...result, mode: 'ai-only',
      analysis: label(model.value.built, ['AI analysis only. The word-rule findings could not be merged and are not included.']) };
  }
}

const label = (analysis, sources) => Object.assign(analysis, { sources });
