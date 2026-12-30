// Test-set runner.
//   node eval/run.js      keyword draft only, no key. For the model use eval/benchmarks/run.js.
import { readFile } from 'node:fs/promises';
import { rulesOnly } from '../public/js/pipeline.js';
import { findConflicts, applyConflicts } from '../public/js/conflicts.js';
import { findFlags } from '../public/js/flags.js';

const file = process.argv[2] ?? 'eval/dev.json';
const cases = JSON.parse(await readFile(file, 'utf8'));
if (!cases.length) { console.error(`${file} has no messages yet.`); process.exit(1); }

const matches = (item, label) => item.category === label.category && item.start >= 0
  && (item.quote.includes(label.phrase) || label.phrase.includes(item.quote));
const total = { confirmed: 0, wrong: 0, stated: 0, found: 0, conflicts: 0, conflictsFound: 0,
  extraConflicts: 0, vague: 0, vagueFound: 0 };

for (const test of cases) {
  const conflicts = findConflicts(test.message);
  const items = rulesOnly(test.message);
  applyConflicts(items, conflicts);
  for (const item of items) {
    // A labelled statement (Optional, Approximate...) is not reported as a plain confirmed fact.
    if (item.status !== 'confirmed' || item.labels?.length) continue;
    total.confirmed++;
    if (!test.confirmed.some((l) => matches(item, l))) {
      total.wrong++;
      console.log(`${test.id}: WRONGLY CONFIRMED ${item.category}: "${item.quote}"`);
    }
  }
  for (const label of test.stated) {
    total.stated++;
    if (items.some((item) => matches(item, label))) total.found++;
    else console.log(`${test.id}: missed ${label.category}: "${label.phrase}"`);
  }
  const found = conflicts.map((c) => c.label);
  total.conflicts += test.conflicts.length;
  total.conflictsFound += test.conflicts.filter((c) => found.includes(c)).length;
  total.extraConflicts += found.filter((c) => !test.conflicts.includes(c)).length;
  const words = findFlags(test.message).map((f) => f.word.toLowerCase());
  total.vague += test.vague.length;
  total.vagueFound += test.vague.filter((word) => words.includes(word.toLowerCase())).length;
}

console.log(`\n${file}, ${cases.length} messages, rules only`);
console.log(`Wrongly confirmed: ${total.wrong} of ${total.confirmed} confirmed items`);
console.log(`Stated requirements found: ${total.found} of ${total.stated}`);
console.log(`Planted contradictions found: ${total.conflictsFound} of ${total.conflicts} (${total.extraConflicts} extra alerts)`);
console.log(`Vague words flagged: ${total.vagueFound} of ${total.vague}`);
