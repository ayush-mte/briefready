// Test-set runner.
//   node eval/run.js                         rules only, no key, no cost
//   node eval/run.js --model                 real model, 3 runs each (needs ANTHROPIC_API_KEY)
//   node eval/run.js --model --file eval/unseen.json
import { readFile } from 'node:fs/promises';
import { propose } from '../api/analyse.js';
import { fromModel, rulesOnly } from '../public/js/pipeline.js';
import { findConflicts, applyConflicts } from '../public/js/conflicts.js';
import { findFlags } from '../public/js/flags.js';

const args = process.argv.slice(2);
const useModel = args.includes('--model');
const file = args.includes('--file') ? args[args.indexOf('--file') + 1] : 'eval/dev.json';
const RUNS = useModel ? 3 : 1;
const key = process.env.ANTHROPIC_API_KEY;
if (useModel && !key) { console.error('Set ANTHROPIC_API_KEY first.'); process.exit(1); }

const cases = JSON.parse(await readFile(file, 'utf8'));
if (!cases.length) { console.error(`${file} has no messages yet.`); process.exit(1); }

const matches = (item, label) => item.category === label.category && item.start >= 0
  && (item.quote.includes(label.phrase) || label.phrase.includes(item.quote));
const total = { confirmed: 0, wrong: 0, stated: 0, found: 0, conflicts: 0, conflictsFound: 0,
  extraConflicts: 0, vague: 0, vagueFound: 0, labels: 0, stable: 0, failed: 0 };

for (const test of cases) {
  const conflicts = findConflicts(test.message);
  const seen = new Map();
  let completed = 0;
  for (let run = 0; run < RUNS; run++) {
    let items;
    try {
      items = useModel
        ? fromModel(test.message, (await propose(test.message, key)).items)
        : rulesOnly(test.message);
    } catch (error) {
      total.failed++;
      console.log(`${test.id} run ${run + 1}: FAILED (${error.message.slice(0, 80)})`);
      continue;
    }
    completed++;
    applyConflicts(items, conflicts);
    for (const item of items) {
      const label = `${item.category}|${item.quote}`;
      seen.set(label, (seen.get(label) || new Set()).add(run));
      // A labelled statement (Optional, Approximate...) is not reported as a plain confirmed fact.
      if (item.status !== 'confirmed' || item.labels?.length) continue;
      total.confirmed++;
      if (!test.confirmed.some((l) => matches(item, l))) {
        total.wrong++;
        console.log(`${test.id} run ${run + 1}: WRONGLY CONFIRMED ${item.category}: "${item.quote}"`);
      }
    }
    for (const label of test.stated) {
      total.stated++;
      if (items.some((item) => matches(item, label))) total.found++;
      else console.log(`${test.id} run ${run + 1}: missed ${label.category}: "${label.phrase}"`);
    }
  }
  if (completed > 1) {
    total.labels += seen.size;
    total.stable += [...seen.values()].filter((runs) => runs.size === completed).length;
  }
  const found = conflicts.map((c) => c.label);
  total.conflicts += test.conflicts.length;
  total.conflictsFound += test.conflicts.filter((c) => found.includes(c)).length;
  total.extraConflicts += found.filter((c) => !test.conflicts.includes(c)).length;
  const words = findFlags(test.message).map((f) => f.word.toLowerCase());
  total.vague += test.vague.length;
  total.vagueFound += test.vague.filter((word) => words.includes(word.toLowerCase())).length;
}

console.log(`\n${file}, ${cases.length} messages, ${useModel ? `model, ${RUNS} runs` : 'rules only'}`);
console.log(`Wrongly confirmed: ${total.wrong} of ${total.confirmed} confirmed items`);
console.log(`Stated requirements found: ${total.found} of ${total.stated}`);
console.log(`Planted contradictions found: ${total.conflictsFound} of ${total.conflicts} (${total.extraConflicts} extra alerts)`);
console.log(`Vague words flagged: ${total.vagueFound} of ${total.vague}`);
if (useModel) console.log(`Same category and quote in every run: ${total.stable} of ${total.labels}; failed calls: ${total.failed}`);
