// LIVE Gemini benchmark: calls the real model. Needs GEMINI_API_KEY.
// Each run is saved in eval/results/ with a blank sheet for a human to score.
//   node eval/benchmarks/run.js [word from a scenario name] [--show]
import { mkdirSync, writeFileSync } from 'node:fs';
import { propose, describe } from '../../api/analyse.js';
import { buildAnalysis, clientMessage, internalBrief } from '../../public/js/engine.js';
import { SCENARIOS } from './scenarios.js';
import { grade } from './grade.js';

const key = process.env.GEMINI_API_KEY;
if (!key) { console.error('Not run: set GEMINI_API_KEY. This benchmark has no mocked mode.'); process.exit(1); }
const show = process.argv.includes('--show');
const only = process.argv.slice(2).find((a) => a !== '--show');
// Scored by a person who read the output. The keyword checks are not a quality score.
const RUBRIC = { 'requirements and evidence': 15, 'stakeholder conflicts': 15, 'decisions and ownership': 15,
  'question quality and priority': 15, 'recommendation quality': 10, 'brief completeness and consistency': 10,
  'risks, dependencies, acceptance': 10, 'reliability and factual discipline': 10 };
const results = new URL('../results/', import.meta.url);
mkdirSync(results, { recursive: true });
const save = (id, record) => writeFileSync(new URL(`${new Date().toISOString().replace(/[:.]/g, '-')}-${id.replace(/\W+/g, '-')}.json`, results),
  JSON.stringify({ type: 'live model run', scenario: id, ...record }, null, 2));
let passed = 0;
let total = 0;
for (const scenario of SCENARIOS.filter((s) => !only || s.id.includes(only))) {
  total++;
  const started = Date.now();
  try {
    const reply = await propose(scenario.message, key);
    const analysis = buildAnalysis(scenario.message, reply);
    const failures = grade(scenario, analysis);
    save(scenario.id, { model: reply.model, ms: Date.now() - started, attempts: reply.attempts, usage: reply.usage,
      automatedChecks: failures, reply, clientMessage: clientMessage(analysis), internalBrief: internalBrief(analysis),
      humanReview: { reviewer: null, notes: '', scores: Object.fromEntries(Object.entries(RUBRIC).map(([k, max]) => [k, { max, score: null }])) } });
    if (!failures.length) passed++;
    console.log(`\n${failures.length ? 'FAIL' : 'PASS'} ${scenario.id} (${Date.now() - started} ms)${failures.map((f) => `\n  - ${f}`).join('')}`);
    if (show) console.log(`${clientMessage(analysis)}\n\n${internalBrief(analysis)}`);
  } catch (error) {
    const found = describe(error, key);
    save(scenario.id, { ms: Date.now() - started, error: found });
    console.log(`\nERROR ${scenario.id}: ${found.code} at ${found.stage}: ${found.detail}`);
  }
}
console.log(`\n${passed} of ${total} passed against the live model.`);
process.exitCode = passed === total ? 0 : 1;
