// Finds where a LIVE call fails. Needs GEMINI_API_KEY.
//   node eval/diagnose.js           small request, then healthcare
//   node eval/diagnose.js --smoke   small request only
import { readFile } from 'node:fs/promises';
import { propose, describe, configuration, modelName } from '../api/analyse.js';
import { buildAnalysis } from '../public/js/engine.js';
import { runRules, reconcile } from '../public/js/hybrid.js';

const key = process.env.GEMINI_API_KEY?.trim();
if (!key) { console.log('NOT RUN, live integration unverified: GEMINI_API_KEY is not set in this window.'); process.exit(1); }
const { problems } = configuration();
console.log(`model ${modelName()}${problems.map((p) => `\nconfiguration warning: ${p}`).join('')}`);
const cases = {
  'small request': 'Build a one page website for my shop. Budget Rs 10,000.',
  'healthcare request': await readFile(new URL('./benchmarks/healthcare.txt', import.meta.url), 'utf8'),
};
const names = process.argv.includes('--smoke') ? ['small request'] : Object.keys(cases);
for (const [name, message] of names.map((n) => [n, cases[n]])) {
  const started = Date.now();
  try {
    const reply = await propose(message, key);
    const a = reconcile(message, buildAnalysis(message, reply), runRules(message));
    console.log(`${name}: LIVE OK (AI + rules merged) in ${Date.now() - started} ms, model ${reply.model}, attempts ${reply.attempts}, schema valid, ${a.findings.length} findings, ${a.decisions.length} decisions, ${a.conflicts.length} conflicts, ${a.rejected.length} rejected`);
  } catch (error) {
    const { code, stage, status, attempts, requestId, endpoint, apiCode, apiReason, detail } = describe(error, key, modelName());
    console.log(`${name}: FAILED after ${Date.now() - started} ms, code ${code}, stage ${stage}, HTTP ${status ?? 'none'}, attempts ${attempts}, request ID ${requestId ?? 'none'}, API code ${apiCode ?? 'none'}, reason ${apiReason ?? 'none'}\n  ${endpoint ?? 'no endpoint'}\n  ${detail}`);
    process.exitCode = 1;
  }
}
