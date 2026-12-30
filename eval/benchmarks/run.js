// LIVE Gemini benchmark: calls the real model. Needs GEMINI_API_KEY.
//   node eval/benchmarks/run.js [word from a scenario name] [--show]
import { propose } from '../../api/analyse.js';
import { buildAnalysis, clientMessage, internalBrief } from '../../public/js/engine.js';
import { SCENARIOS } from './scenarios.js';
import { grade } from './grade.js';

const key = process.env.GEMINI_API_KEY;
if (!key) { console.error('Not run: set GEMINI_API_KEY. This benchmark has no mocked mode.'); process.exit(1); }
const show = process.argv.includes('--show');
const only = process.argv.slice(2).find((a) => a !== '--show');
let passed = 0;
let total = 0;
for (const scenario of SCENARIOS.filter((s) => !only || s.id.includes(only))) {
  total++;
  const started = Date.now();
  try {
    const analysis = buildAnalysis(scenario.message, await propose(scenario.message, key));
    const failures = grade(scenario, analysis);
    if (!failures.length) passed++;
    console.log(`\n${failures.length ? 'FAIL' : 'PASS'} ${scenario.id} (${Date.now() - started} ms)${failures.map((f) => `\n  - ${f}`).join('')}`);
    if (show) console.log(`${clientMessage(analysis)}\n\n${internalBrief(analysis)}`);
  } catch (error) {
    console.log(`\nERROR ${scenario.id}: ${error.message}`);
  }
}
console.log(`\n${passed} of ${total} passed against the live model.`);
process.exitCode = passed === total ? 0 : 1;
