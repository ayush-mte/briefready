// Finds where a LIVE call fails. Needs GEMINI_API_KEY. Run: node eval/diagnose.js
import { readFile } from 'node:fs/promises';
import { propose, describe } from '../api/analyse.js';
import { buildAnalysis } from '../public/js/engine.js';

const key = process.env.GEMINI_API_KEY;
if (!key) { console.log('STEP configuration: GEMINI_API_KEY is not set in this window.'); process.exit(1); }
const cases = {
  'small request': 'Build a one page website for my shop. Budget Rs 10,000.',
  'healthcare request': await readFile(new URL('./benchmarks/healthcare.txt', import.meta.url), 'utf8'),
};
for (const [name, message] of Object.entries(cases)) {
  const started = Date.now();
  try {
    const reply = await propose(message, key);
    const a = buildAnalysis(message, reply);
    console.log(`${name}: OK in ${Date.now() - started} ms, model ${reply.model}, ${a.findings.length} findings, ${a.decisions.length} decisions, ${a.conflicts.length} conflicts, ${a.rejected.length} rejected`);
  } catch (error) {
    const { code, detail } = describe(error, key);
    console.log(`${name}: FAILED after ${Date.now() - started} ms, code ${code}\n  ${detail}`);
    process.exitCode = 1;
  }
}
