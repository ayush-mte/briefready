// Rules-only, AI-only and hybrid on the same messages, with one test for all three:
// how many expected topics and stated figures appear anywhere in what you would read.
// This measures coverage, NOT quality. Score quality by hand with run.js's rubric.
// AI and hybrid need GEMINI_API_KEY; there is no mocked mode.
//   node eval/benchmarks/compare.js [word from a scenario name]
import { readFileSync } from 'node:fs';
import { propose, describe } from '../../api/analyse.js';
import { buildAnalysis, clientMessage, internalBrief } from '../../public/js/engine.js';
import { internalDocument, clientDocument } from '../../public/js/documents.js';
import { runRules, reconcile, normalise } from '../../public/js/hybrid.js';
import { openConflicts } from '../../public/js/conflicts.js';
import { SCENARIOS } from './scenarios.js';

const food = { id: 'food delivery', message: readFileSync(new URL('../food.txt', import.meta.url), 'utf8'),
  ask: [/refund|cancel/i, /commission/i, /app/i, /budget/i, /hosting/i] };
const only = process.argv[2];
const key = process.env.GEMINI_API_KEY;
if (!key) console.log('GEMINI_API_KEY is not set: AI-only and hybrid were NOT run.');

const coverage = (scenario, output) => {
  const figures = [...new Set(scenario.message.match(/\d[\d,.]*\d|\d/g) || [])];
  const count = (list) => `${list.filter(Boolean).length}/${list.length}`;
  return `topics ${count((scenario.ask ?? []).map((p) => p.test(output)))}, figures ${count(figures.map((f) => output.includes(f)))}`;
};
const both = (a) => `${clientMessage(a)}\n${internalBrief(a)}`;

for (const scenario of [...SCENARIOS, food].filter((s) => !only || s.id.includes(only))) {
  const text = normalise(scenario.message);
  const rules = runRules(text);
  const open = openConflicts(rules.conflicts);
  console.log(`\n${scenario.id}\n  rules-only  ${coverage(scenario, `${clientDocument(rules.items, open)}\n${internalDocument(rules.items, open, { original: text })}`)}`);
  if (!key) continue;
  try {
    const ai = buildAnalysis(text, await propose(text, key));
    console.log(`  AI-only     ${coverage(scenario, both(ai))}`);
    console.log(`  hybrid      ${coverage(scenario, both(reconcile(text, ai, rules)))}`);
  } catch (error) {
    console.log(`  AI failed: ${describe(error, key).code}`);
    process.exitCode = 1;
  }
}
