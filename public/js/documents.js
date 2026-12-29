import { CATEGORIES, CONTEXT } from './words.js';
import { isConfirmed, isSupplyDate, readiness } from './brief.js';
import { buildQuestions, MAX_QUESTIONS } from './questions.js';

const held = (item) => {
  const why = item.reasons.join('; ') || 'moved by me';
  return item.start === -1
    ? `- Model suggestion that is NOT in the client's message: ${item.quote} (${why})`
    : `- "${item.quote}" (${why})`;
};
const quoted = (item) => `- "${item.quote}"${item.status === 'user' ? ' (marked confirmed by me)' : ''}${isSupplyDate(item) ? ' (date for the client to send material, not the project deadline)' : ''}`;
const unique = (lines) => [...new Set(lines)];
const orNone = (lines, none = '- To be confirmed') => (lines.length ? unique(lines) : [none]);

// Document for the person doing the work.
export function internalDocument(items, conflicts = []) {
  const confirmed = (key) => items.filter((i) => i.category === key && isConfirmed(i)).map(quoted);
  const byStatus = (status) => items.filter((i) => i.status === status).map(held);
  const lines = [
    '# Internal project brief (draft)',
    'Lines in quotes are the client\'s words. "Confirmed" does not mean agreed or verified.',
    '', `Readiness: ${readiness(items)}.`,
    '', '## Project overview', 'Project name: To be confirmed', '', `### ${CONTEXT[1]}`, ...orNone(confirmed(CONTEXT[0])),
    '', '## Confirmed requirements',
  ];
  // An area with nothing confirmed still shows what was said, clearly not confirmed.
  const waiting = (key) => unique(items
    .filter((i) => i.category === key && i.start !== -1 && ['review', 'unclear'].includes(i.status))
    .map((i) => `- To be confirmed. The message says: "${i.quote}"`));
  for (const [key, name] of CATEGORIES) {
    const found = confirmed(key);
    lines.push('', `### ${name}`, ...orNone(found.length ? found : waiting(key)));
  }
  const duties = items.filter((i) => i.who && i.status !== 'superseded').map((i) =>
    `- ${i.who}${i.due ? `, ${i.due}` : ''}: "${i.quote}"${isConfirmed(i) ? '' : ' (not confirmed)'}`);
  lines.push('', '## Who is responsible', ...orNone(duties));
  lines.push('', '## Unclear (not agreed)', ...orNone(byStatus('unclear'), '- None found by the rules'));
  lines.push('', '## Possible conflicts', ...orNone(
    conflicts.map((c) => `- ${c.label}: "${c.a.quote}"${c.a.start === c.b.start ? '' : ` / "${c.b.quote}"`}`), '- None found by the rules'));
  const aside = items.filter((i) => i.status === 'superseded').map((i) => `- "${i.quote}"`);
  if (aside.length) lines.push('', '## Set aside by you after a conflict', ...unique(aside));
  lines.push('', '## Needs review', ...orNone(byStatus('review'), '- None'));
  lines.push('', '## Deliverables checklist');
  const work = items.filter((i) => ['deliverables', 'features'].includes(i.category) && isConfirmed(i));
  lines.push(...orNone(work.map((i) => `[ ] "${i.quote}"`), '[ ] To be confirmed'));
  if (!items.some((i) => i.category === 'done' && isConfirmed(i))) {
    lines.push('', '## Suggested acceptance criteria (NOT agreed, needs client approval)',
      '- Every agreed page or feature works on a phone and a computer.',
      '- The client has reviewed the work and approved it in writing.');
  }
  return lines.join('\n');
}

// Friendly document to send to the client.
export function clientDocument(items, conflicts = []) {
  const understood = [];
  const listed = new Set();
  for (const [key, name] of [...CATEGORIES, CONTEXT]) {
    const lines = unique(items.filter((i) => i.category === key && isConfirmed(i) && !listed.has(i.quote)).map((i) => `- "${i.quote}"`));
    lines.forEach((line) => listed.add(line.slice(3, -1)));
    if (lines.length) understood.push('', `### ${name}`, ...lines);
  }
  const questions = buildQuestions(items, conflicts).slice(0, MAX_QUESTIONS);
  const lines = ['# Your project: what I understood', '',
    'Thank you for your message. Before starting, I want to make sure I understand it correctly.',
    ...understood,
  ];
  if (questions.length) lines.push('', '# What I still need to know');
  else lines.push('', 'I have no questions from this check. Please confirm the points above.');
  let priority = '';
  questions.forEach((q, index) => {
    if (q.priority !== priority) {
      priority = q.priority;
      lines.push('', `## ${priority}`);
    }
    lines.push('', `${index + 1}. ${q.text}`);
    for (const choice of q.choices) lines.push(`   [ ] ${choice}`);
    lines.push('   Your answer: ______');
  });
  return lines.join('\n');
}
