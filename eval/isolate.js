// Finds which part of the request Gemini rejects. LIVE calls, synthetic input only.
//   GEMINI_API_KEY=... GEMINI_MODEL=<same value as Vercel> npm run isolate
import { buildRequest, post, describe } from '../api/analyse.js';

const key = process.env.GEMINI_API_KEY;
if (!key) { console.log('Not run: GEMINI_API_KEY is not set.'); process.exit(1); }

const full = buildRequest('Build a one page website for my shop. Budget Rs 10,000.');
const { model, store, input, system_instruction, generation_config } = full;
const schema = full.response_format[0].schema;
const format = (s) => ({ response_format: [{ type: 'text', mime_type: 'application/json', schema: s }] });
const object = (properties) => ({ type: 'object', properties, required: Object.keys(properties) });
const without = (node, word) => (Array.isArray(node) ? node.map((n) => without(n, word))
  : node && typeof node === 'object'
    ? Object.fromEntries(Object.entries(node).filter(([k]) => k !== word).map(([k, v]) => [k, without(v, word)]))
    : node);

const A = { model, store, input: 'Reply with the word ready.' };
const D = { ...A, ...format(schema) };
const tests = [
  ['A  text only', A],
  ['B  one-string schema', { ...A, ...format(object({ answer: { type: 'string' } })) }],
  ['C  small nested schema', { ...A, ...format(object({ items: { type: 'array', items: object({ name: { type: 'string' } }) } })) }],
  ['D  BriefReady schema', D],
  ['E1 D without propertyOrdering', { ...A, ...format(without(schema, 'propertyOrdering')) }],
  ['E2 D without enum', { ...A, ...format(without(schema, 'enum')) }],
  ['E3 D without required', { ...A, ...format(without(schema, 'required')) }],
  ['F  D + real input', { ...D, input }],
  ['G  F + system_instruction', { ...D, input, system_instruction }],
  ['H  G + max_output_tokens', { ...D, input, system_instruction, generation_config: { max_output_tokens: generation_config.max_output_tokens } }],
  ['I  full production request', full],
];
// Changes only the model, to tell a bad model ID apart from a bad request.
const CONTROL = 'gemini-3.8-flash';
if (model !== CONTROL) tests.splice(1, 0, [`A2 text only, ${CONTROL}`, { ...A, model: CONTROL }]);

console.log(`model ${model}, thinking_level ${generation_config.thinking_level}`);
for (const [name, request] of tests) {
  const started = Date.now();
  try {
    const data = await (await post(request, key, { message: request.input })).json();
    console.log(`${name.padEnd(34)} HTTP 200 ${Date.now() - started} ms, status ${data.status}`);
  } catch (error) {
    const { status, apiCode, detail } = describe(error, key);
    console.log(`${name.padEnd(34)} HTTP ${status ?? 'none'} ${Date.now() - started} ms, ${apiCode ?? ''} ${detail}`);
    process.exitCode = 1;
  }
}
