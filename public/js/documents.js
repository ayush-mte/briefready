import { CATEGORIES, CONTEXT } from './words.js';
import { suggestions } from './ideas.js';
import { isConfirmed, isSupplyDate, buildChecklist } from './brief.js';
import { buildQuestions, MAX_QUESTIONS } from './questions.js';

// Both documents are plain text, so they read well in WhatsApp or email.
const NAMES = {
  deliverables: 'What to make', features: 'What it should do', content: 'Text and photos',
  outOfScope: 'Not included', timeline: 'Dates', budget: 'Money', revisions: 'Changes',
  ownership: 'Who approves', done: 'When it is finished', context: 'Who it is for',
};
const AREAS = [...CATEGORIES, CONTEXT].map(([key]) => [key, NAMES[key]]);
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
    return found.length ? [`${name}: ${unique(found.map((i) => `${plain(i.quote)}${note(i)}`)).join('. ')}`] : [];
  });
}

// For the person doing the work.
export function internalDocument(items, conflicts = []) {
  // Points already under FIX THESE FIRST are not repeated.
  const open = items.filter((i) => ['unclear', 'review'].includes(i.status)
    && !(i.reasons.length && i.reasons.every((r) => r.startsWith('Possible conflict'))));
  const unclear = unique(open.map((i) => i.quote)).map((quote) => {
    const same = open.filter((i) => i.quote === quote);
    const why = unique(same.flatMap((i) => i.reasons)).join('; ') || 'you moved it here';
    return same[0].start === -1
      ? `Suggestion that is NOT in the client's message: ${plain(quote)} (${why})`
      : `${plain(quote)} (${why})`;
  });
  const missing = buildChecklist(items).filter((row) => row.state === 'Missing').map((row) => NAMES[row.key]);
  const duties = items.filter((i) => i.who && i.status !== 'superseded')
    .map((i) => `${i.who}${i.due ? `, ${i.due}` : ''}: ${plain(i.quote)}`);
  const ready = !conflicts.length && !unclear.length;
  return [
    'YOUR PROJECT NOTES (do not send to the client)',
    ready ? 'No unclear points found. Check the missing list before you start.' : 'Not ready to start. Sort out the points below first.',
    ...section('FIX THESE FIRST', conflicts.map((c) => `Two answers about ${c.label}: ${plain(c.a.quote)}${c.a.start === c.b.start ? '' : ` / ${plain(c.b.quote)}`}`)),
    ...section('CLEAR', confirmedByArea(items)),
    ...section('NOT CLEAR YET', unclear),
    ...section('NOT MENTIONED', missing.length ? [missing.join(', ')] : []),
    ...section('WHO DOES WHAT', duties),
    ...section('SET ASIDE BY YOU', items.filter((i) => i.status === 'superseded').map((i) => plain(i.quote))),
  ].join('\n');
}

// For the client.
export function clientDocument(items, conflicts = []) {
  const questions = buildQuestions(items, conflicts).slice(0, MAX_QUESTIONS);
  const lines = ['Hello,', '', 'Thank you for your message. I want to make sure I get it right.',
    ...section('WHAT I UNDERSTOOD', confirmedByArea(items))];
  if (questions.length) lines.push('', 'MY QUESTIONS');
  else lines.push('', 'I have no questions. Please reply "yes" if the points above are right.');
  questions.forEach((q, index) => {
    lines.push('', `${index + 1}. ${q.text}`);
    if (q.choices.length) lines.push(`You can choose: ${q.choices.join(' / ')}`);
    lines.push('Your answer:');
  });
  lines.push(...section('EXTRAS YOU MAY WANT (optional, tell me yes or no)', suggestions(items).map((text) => text)));
  lines.push('', 'Thank you.');
  return lines.join('\n');
}
