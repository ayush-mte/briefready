// Finds where a LIVE call fails. Needs GEMINI_API_KEY.
//   node eval/diagnose.js           small request, then healthcare
//   node eval/diagnose.js --smoke   small request only
import { readFile } from 'node:fs/promises';
import { propose, describe } from '../api/analyse.js';
import { buildAnalysis } from '../public/js/engine.js';

const key = process.env.GEMINI_API_KEY;
if (!key) { console.log('STEP configuration: GEMINI_API_KEY is not set in this window.'); process.exit(1); }
const cases = {
  'small request': 'Build a one page website for my shop. Budget Rs 10,000.',
  'healthcare request': await readFile(new URL('./benchmarks/healthcare.txt', import.meta.url), 'utf8'),
};
const names = process.argv.includes('--smoke') ? ['small request'] : Object.keys(cases);
for (const [name, message] of names.map((n) => [n, cases[n]])) {
  const started = Date.now();
  try {
    const reply = await propose(message, key);
    const a = buildAnalysis(message, reply);
    console.log(`${name}: OK in ${Date.now() - started} ms, model ${reply.model}, attempts ${reply.attempts}, schema valid, ${a.findings.length} findings, ${a.decisions.length} decisions, ${a.conflicts.length} conflicts, ${a.rejected.length} rejected`);
  } catch (error) {
    const { code, stage, status, attempts, requestId, endpoint, apiCode, detail } = describe(error, key);
    console.log(`${name}: FAILED after ${Date.now() - started} ms, code ${code}, stage ${stage}, HTTP ${status ?? 'none'}, attempts ${attempts}, request ID ${requestId ?? 'none'}, API code ${apiCode ?? 'none'}\n  ${endpoint ?? 'no endpoint'}\n  ${detail}`);
    process.exitCode = 1;
  }
}
