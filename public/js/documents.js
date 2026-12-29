import { CATEGORIES, CONTEXT, EXTRA } from './words.js';
import { suggestions } from './ideas.js';
import { isConfirmed, isSupplyDate, buildChecklist } from './brief.js';
import { buildQuestions, MAX_QUESTIONS } from './questions.js';
import { clean, codeRisks, UNDECIDED } from './advice.js';
import { readSentences } from './rules.js';
import { INJECTION } from './words.js';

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
function confirmedByArea(items) {
  const listed = new Set();
  return AREAS.flatMap(([key, name]) => {
    const found = items.filter((i) => i.category === key && isConfirmed(i) && !listed.has(i.quote));
    found.forEach((i) => listed.add(i.quote));
    const also = (i) => {
      const other = unique(items.filter((x) => x.quote === i.quote && x.category !== key && isConfirmed(x)).map((x) => NAMES[x.category]));
      return other.length ? ` (also: ${other.join(', ')})` : '';
    };
    return found.length ? [`${name}: ${unique(found.map((i) => `${plain(i.quote)}${note(i)}${also(i)}`)).join('. ')}`] : [];
  });
}

// For the person doing the work.
// extras: { original, advice, rulesOnly }. advice is null without the model.
export function internalDocument(items, conflicts = [], extras = {}) {
  // Points already under FIX THESE FIRST are not repeated.
  const loose = (i) => i.status === 'review' && !i.category && !i.locked && i.start >= 0;
  const open = items.filter((i) => !i.certainty && ['unclear', 'review'].includes(i.status) && !loose(i) && !UNDECIDED.test(i.quote)
    && !(i.reasons.length && i.reasons.every((r) => r.startsWith('Possible conflict'))));
  const unclear = unique(open.map((i) => i.quote)).map((quote) => {
    const same = open.filter((i) => i.quote === quote);
    const why = unique(same.flatMap((i) => i.reasons)).join('; ') || 'you moved it here';
    return same[0].start === -1
      ? `Suggestion that is NOT in the client's message: ${plain(quote)} (${why})`
      : `${plain(quote)} (${why})`;
  });
  const missing = buildChecklist(items).filter((row) => row.state === 'Missing' && row.key !== 'outOfScope').map((row) => NAMES[row.key]);
  const duties = items.filter((i) => i.who && i.status !== 'superseded')
    .map((i) => `${i.who}${i.due ? `, ${i.due}` : ''}: ${plain(i.quote)}`);
  const live = items.filter((i) => i.start >= 0 && !i.locked && i.status !== 'superseded');
  const undecided = live.filter((i) => i.certainty === 'undecided' || UNDECIDED.test(i.quote)).map((i) => plain(i.quote));
  for (const i of live) {
    const team = i.quote.match(/\b(?:the )?(?:development team|developers?) (?:must|will|should) [^.;]+/i);
    if (team) duties.push(`You: ${team[0]}`);
  }
  const risks = [...codeRisks(extras.original ?? live.map((i) => i.quote).join(' ')), ...(extras.advice?.risks || [])];
  const why = (extras.advice?.questions || []).map((q) => `${q.text} Why: ${q.why}`);
  const has = (key) => live.some((i) => i.category === key);
  const roles = unique(live.map((i) => i.quote.match(/^([A-Z][a-z]+(?: [a-z]+)?) (?:should|can|must) (?:also )?(?:be able to|have|receive)\b/)?.[1])
    .filter((r) => r && !/^(We|They|It|You|The)\b/.test(r)));
  const gaps = [!has('budget') && 'a budget', !has('timeline') && 'a date'].filter(Boolean);
  const readiness = conflicts.length ? ['Blocked: settle the conflicting statements first.'] : [
    `Quoting: ${gaps.length ? `ask for ${gaps.join(' and ')} first` : 'a provisional estimate is possible, with assumptions written down'}.`,
    `Final scope: ${undecided.length ? `settle ${undecided.length} undecided point(s) first` : 'have the client approve the list'}.`,
    'Development: start after the client approves the scope and price.'];
  return [
    'YOUR PROJECT NOTES (do not send to the client)',
    ...(extras.rulesOnly ? ['RULES ONLY MODE. The model was not used.'] : []),
    ...section('READINESS', readiness),
    ...section('USER ROLES', roles),
    ...section('FIX THESE FIRST', conflicts.map((c) => `Two answers about ${c.label}: ${plain(c.a.quote)}${c.a.start === c.b.start ? '' : ` / ${plain(c.b.quote)}`}`)),
    ...section('CLEAR', confirmedByArea(items)),
    ...section('NOT INCLUDED', live.some((i) => i.category === 'outOfScope') ? [] : ['No explicit exclusions were provided.']),
    ...section('STATED WITH A QUALIFIER', live.filter((i) => i.certainty && !['historical', 'possible_future', 'undecided'].includes(i.certainty))
      .map((i) => `${plain(i.quote)} (${i.certainty})`)),
    ...section('BACKGROUND, NOT A REQUIREMENT', live.filter((i) => ['historical', 'possible_future'].includes(i.certainty)).map((i) => plain(i.quote))),
    ...section('NOT CLEAR YET', unclear),
    ...section('UNDECIDED', undecided),
    ...section('ALSO SAID', items.filter(loose).map((i) => plain(i.quote))),
    ...section('RISKS', risks),
    ...section('WHY THE QUESTIONS MATTER', why),
    ...section('NOT MENTIONED', missing.length ? [missing.join(', ')] : []),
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

// Every sentence the client wrote that is still in play, in their own words.
function understood(items, conflicts, original) {
  if (!original) return confirmedByArea(items);
  const live = items.filter((i) => i.start >= 0 && !i.locked && i.status !== 'superseded');
  const covers = (s, x) => x.start < s.end && x.end > s.start;
  return readSentences(original)
    .filter((s) => !INJECTION.test(s.text) && live.some((i) => covers(s, i))
      && !conflicts.some((c) => covers(s, c.a) || covers(s, c.b)))
    .map((s) => s.text);
}

export function clientDocument(items, conflicts = [], extras = {}) {
  const questions = questionList(items, conflicts, extras.advice).slice(0, MAX_QUESTIONS);
  const ideas = extras.advice ? extras.advice.ideas : suggestions(items);
  const lines = ['Hello,', '', 'Thank you for your message. I want to make sure I get it right.',
    ...section('WHAT I UNDERSTOOD', understood(items, conflicts, extras.original))];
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
