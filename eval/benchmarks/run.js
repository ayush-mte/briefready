// Live Gemini benchmark. Needs GEMINI_API_KEY and GEMINI_PROJECT_ID. Read the output by hand.
import { readFile } from 'node:fs/promises';
import { propose } from '../../api/analyse.js';
import { buildAnalysis, clientMessage, internalBrief } from '../../public/js/engine.js';

const read = (name) => readFile(new URL(name, import.meta.url), 'utf8');
const cases = { ...JSON.parse(await read('./cases.json')), '9 healthcare': await read('./healthcare.txt') };
const only = process.argv[2];
for (const [name, message] of Object.entries(cases)) {
  if (only && !name.startsWith(`${only} `)) continue;
  const started = Date.now();
  const reply = await propose(message, process.env.GEMINI_API_KEY);
  const analysis = buildAnalysis(message, reply);
  console.log(`\n===== ${name} | ${Date.now() - started} ms | ${JSON.stringify(reply.usage)}\n${clientMessage(analysis)}\n\n${internalBrief(analysis)}`);
}
