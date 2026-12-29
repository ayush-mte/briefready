// What the client reads back. Short messages are listed in full. Long ones are
// grouped and trimmed, using only the client's own words.
import { readSentences } from './rules.js';
import { INJECTION } from './words.js';

const SHORT = 12; // sentences

const GROUPS = [
  ['The project', (c) => c === 'deliverables'], ['What people can do', (c) => c === 'features'],
  ['Your side', (c) => c === 'content'], ['Budget', (c) => c === 'budget'], ['Timeline', (c) => c === 'timeline'],
  ['Technology and hosting', (c) => ['technical', 'infrastructure', 'integrations'].includes(c)],
  ['Security and compliance', (c) => c === 'security'], ['Expected size and growth', (c) => c === 'scale'],
  ['Working together', (c) => ['communication', 'responsibility', 'ownership', 'revisions'].includes(c)],
  ['Finished when', (c) => c === 'done'], ['After launch', (c) => c === 'support'],
  ['Not included', (c) => c === 'outOfScope'], ['Also noted', () => true],
];

// Removes lead-ins that carry no information. It never adds or swaps words.
const trim = (text) => text
  .replace(/^(?:however|also),? /i, '')
  .replace(/^(?:we are planning to|we would (?:also |eventually )?like|we (?:also )?(?:need|want|expect)(?: to)?|the project will be considered complete when) (?!the )/i, '')
  .replace(/^(.{3,40}?) should (?:also )?be able to /i, '$1: ')
  .replace(/[.;,]+$/, '');

// Null means "no original text"; the caller then lists the confirmed items.
export function summary(items, conflicts, original) {
  if (!original) return null;
  const live = items.filter((i) => i.start >= 0 && !i.locked && i.status !== 'superseded');
  const covers = (s, x) => x.start < s.end && x.end > s.start;
  const sentences = readSentences(original).filter((s) => !INJECTION.test(s.text) && live.some((i) => covers(s, i))
    && !conflicts.some((c) => covers(s, c.a) || covers(s, c.b)));
  if (sentences.length <= SHORT) return sentences.map((s) => s.text);
  const groups = new Map(GROUPS.map(([name]) => [name, []]));
  // Long per-role feature lists are named, not repeated back.
  const roles = [];
  for (const sentence of sentences) {
    const role = sentence.text.match(/^(.{3,40}?) should (?:also )?(?:be able to|have)\b/i)?.[1];
    if (role && !/^(we|they|it)$|platform|website|system|\bapp\b/i.test(role)) { roles.push(role.toLowerCase()); continue; }
    if (roles.length && /^they should\b/i.test(sentence.text)) continue;
    const categories = live.filter((i) => covers(sentence, i)).map((i) => i.category);
    const [name] = GROUPS.find(([, fits]) => categories.some(fits)) ?? GROUPS.at(-1);
    groups.get(name).push(trim(sentence.text));
  }
  if (roles.length) {
    groups.get('What people can do').unshift(`the features you listed for ${[...new Set(roles)].join(', ')}`);
  }
  groups.delete('Also noted');
  return [...groups].filter(([, lines]) => lines.length).map(([name, lines]) => `${name}: ${lines.join('; ')}.`);
}
