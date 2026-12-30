import { CATEGORIES, CONTEXT, EXTRA } from './words.js';
import { isConfirmed, isSupplyDate } from './brief.js';
import { buildQuestions, MAX_QUESTIONS } from './questions.js';
import { codeRisks } from './advice.js';
import { LABELS } from './labels.js';
import { topicQuestions } from './topics.js';
import { summary } from './summary.js';

// Both documents are plain text, so they read well in WhatsApp or email.
const NAMES = {
  deliverables: 'What to make', features: 'What it should do', content: 'Text and photos',
  outOfScope: 'Not included', timeline: 'Dates', budget: 'Money', revisions: 'Changes',
  ownership: 'Who approves', done: 'When it is finished', context: 'Who it is for',
  ...Object.fromEntries(EXTRA),
};
const AREAS = [...CATEGORIES, CONTEXT, ...EXTRA].map(([key]) => [key, NAMES[key]]);
const unique = (lines) => [...new Set(lines)];
const plain = (text) => text.replace(/[.;,]+$/, '');
const section = (title, lines) => (lines.length ? ['', title, ...unique(lines)] : []);
const note = (item) => `${item.status === 'user' ? ' (you confirmed this)' : ''}${isSupplyDate(item) ? ' (date for the client to send material, not the project deadline)' : ''}`;

// Each confirmed sentence once, under the first area it belongs to.
const labelled = (i) => Boolean(i.labels?.length);

function confirmedByArea(items) {
  const listed = new Set();
  return AREAS.flatMap(([key, name]) => {
    const found = items.filter((i) => i.category === key && isConfirmed(i) && !labelled(i) && !listed.has(i.quote));
    found.forEach((i) => listed.add(i.quote));
    const also = (i) => {
      const other = unique(items.filter((x) => x.quote === i.quote && x.category !== key && isConfirmed(x)).map((x) => NAMES[x.category]));
      return other.length ? ` (also: ${other.join(', ')})` : '';
    };
    return found.length ? [`${name}: ${unique(found.map((i) => `${plain(i.quote)}${note(i)}${also(i)}`)).join('. ')}`] : [];
  });
}

// Each qualified statement appears once, under its main label.
function byLabel(items) {
  return LABELS.flatMap(([label]) => {
    const found = items.filter((i) => i.labels?.[0] === label && (isConfirmed(i) || label === 'Undecided'));
    const lines = unique(found.map((i) => i.quote)).map((quote) => {
      const more = found.find((i) => i.quote === quote).labels.slice(1);
      return `${plain(quote)}${more.length ? ` (also: ${more.join(', ').toLowerCase()})` : ''}`;
    });
    return section(label.toUpperCase(), lines);
  });
}

// For the person doing the work.
// extras: { original, advice, rulesOnly }. advice is null without the model.
export function internalDocument(items, conflicts = [], extras = {}) {
  // Points already under FIX THESE FIRST are not repeated.
  const loose = (i) => i.status === 'review' && !i.category && !i.locked && i.start >= 0 && !labelled(i);
  const open = items.filter((i) => ['unclear', 'review'].includes(i.status) && !loose(i) && i.labels?.[0] !== 'Undecided'
    && !(i.reasons.length && i.reasons.every((r) => r.startsWith('Possible conflict'))));
  const unclear = unique(open.map((i) => i.quote)).map((quote) => {
    const same = open.filter((i) => i.quote === quote);
    const why = unique(same.flatMap((i) => i.reasons)).join('; ') || 'you moved it here';
    return same[0].start === -1
      ? `Suggestion that is NOT in the client's message: ${plain(quote)} (${why})`
      : `${plain(quote)} (${why})`;
  });
  const live = items.filter((i) => i.start >= 0 && !i.locked && i.status !== 'superseded');
  const duties = items.filter((i) => i.who && i.status !== 'superseded')
    .map((i) => `${i.who}${i.due ? `, ${i.due}` : ''}: ${plain(i.quote)}`);
  for (const i of live) {
    const team = i.quote.match(/\b(?:the )?(?:development team|developers?) (?:must|will|should) [^.;]+/i);
    if (team) duties.push(`You: ${team[0]}`);
  }
  const risks = [...codeRisks(extras.original ?? live.map((i) => i.quote).join(' ')), ...(extras.advice?.risks || [])];
  const why = (extras.advice?.questions || []).map((q) => `${q.text} Why: ${q.why}`);
  const roles = unique(live.map((i) => i.quote.match(/^([A-Z][a-z]+(?: [a-z]+)?) (?:(?:should|can|must) (?:also )?(?:be able to|have|receive)|can (?!be\b|come\b|wait\b)\w+)\b/)?.[1])
    .filter((r) => r && !/^(We|They|It|You|The|This|That|These|Those|Our|Online)\b/.test(r)));
  const topics = topicQuestions(items, conflicts);
  const blocking = topics.filter((t) => t.priority === 'Critical').map((t) => t.gap.toLowerCase());
  const has = (pattern) => !topics.some((t) => pattern.test(t.gap));
  const quoting = [!has(/^Budget$/) && 'a budget', !has(/^Deadline$/) && 'a date'].filter(Boolean);
  const readiness = conflicts.length ? ['Blocked: settle the conflicting statements first.'] : [
    `Quoting: ${quoting.length ? `ask for ${quoting.join(' and ')} first` : 'a provisional estimate is possible, with assumptions written down'}.`,
    `Final scope: ${blocking.length ? `not ready. Settle: ${blocking.join('; ')}` : topics.length ? `close to ready. Still open: ${topics.map((t) => t.gap.toLowerCase()).join('; ')}` : 'have the client approve the list'}.`,
    'Development: start after the client approves the scope and price.'];
  const overview = (live.find((i) => i.category === 'deliverables' && !labelled(i)) ?? live[0])?.quote;
  return [
    'YOUR PROJECT NOTES (do not send to the client)',
    ...(extras.rulesOnly ? ['INCOMPLETE DRAFT. The AI did not analyse this message. Labels and questions come from word rules.'] : []),
    ...section('READINESS', readiness),
    ...section('OVERVIEW', overview ? [overview] : []),
    ...section('USER ROLES', roles),
    ...section('FIX THESE FIRST', conflicts.map((c) => `Two answers about ${c.label}: ${plain(c.a.quote)}${c.a.start === c.b.start ? '' : ` / ${plain(c.b.quote)}`}`)),
    ...section('CONFIRMED', confirmedByArea(items)),
    ...byLabel(live),
    ...section('BACKGROUND, NOT A REQUIREMENT', live.filter((i) => ['historical', 'possible_future'].includes(i.certainty)).map((i) => plain(i.quote))),
    ...section('NOT INCLUDED', live.some((i) => i.category === 'outOfScope') ? [] : ['No explicit exclusions were provided.']),
    ...section('NOT CLEAR YET', unclear),
    ...section('MISSING SPECIFICATIONS', topics.map((t) => `${t.gap} (${t.priority.toLowerCase()})`)),
    ...section('ALSO SAID', items.filter(loose).map((i) => plain(i.quote))),
    ...section('RISKS', risks),
    ...section('WHY THE QUESTIONS MATTER', why),
    ...section('WHO DOES WHAT', duties),
    ...section('SET ASIDE BY YOU', items.filter((i) => i.status === 'superseded').map((i) => plain(i.quote))),
  ].join('\n');
}

// For the client.
export function questionList(items, conflicts = [], advice = null) {
  const own = buildQuestions(items, conflicts);
  // With the model, no fixed template is used, even if it asks nothing.
  if (!advice) return own;
  // Conflicts found by code stay first; the model writes the rest.
  const clashes = own.filter((q) => /two different things|two answers/.test(q.text));
  return [...clashes, ...advice.questions];
}

export function clientDocument(items, conflicts = [], extras = {}) {
  const questions = questionList(items, conflicts, extras.advice).slice(0, MAX_QUESTIONS);
  const ideas = extras.advice?.ideas ?? [];
  const warning = extras.rulesOnly ? ['[INCOMPLETE AUTOMATIC DRAFT, NO AI ANALYSIS. Check it and delete this line before sending.]', ''] : [];
  const lines = [...warning, 'Hello,', '', 'Thank you for your message. I want to make sure I get it right.',
    ...section('WHAT I UNDERSTOOD', summary(items, conflicts, extras.original) ?? confirmedByArea(items))];
  if (questions.length) lines.push('', 'MY QUESTIONS');
  else lines.push('', 'I have no questions. Please reply "yes" if the points above are right.');
  questions.forEach((q, index) => {
    lines.push('', `${index + 1}. ${q.text}`);
    if (q.choices.length) lines.push(`You can choose: ${q.choices.join(' / ')}`);
    lines.push('Your answer:');
  });
  lines.push(...section('OPTIONAL IDEAS (tell me yes or no)', ideas));
  lines.push('', 'Thank you.');
  return lines.join('\n').replace(/["“”*]/g, '');
}
