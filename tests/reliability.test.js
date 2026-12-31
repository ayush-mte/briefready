// MOCKED integration tests: fetch is faked. They prove our handling, not that Gemini works.
import { test, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import handler, { propose, buildRequest, describe, resetLimit } from '../api/analyse.js';
import { requestProposals } from '../public/js/pipeline.js';
import { buildAnalysis, clientQuestions } from '../public/js/engine.js';

const body = { findings: [{ kind: 'confirmed', area: 'feature', statement: 'blog', quote: 'a blog', note: '' }],
  decisions: [], recommendations: [], risks: [], summary: [], objectiveClear: true };
const ok = () => ({ ok: true, json: async () => ({ status: 'completed', model: 'm', steps: [{ type: 'model_output', content: [{ type: 'text', text: JSON.stringify(body) }] }] }) });
const bad = (status, message) => ({ ok: false, status, json: async () => ({ error: { message } }) });
const sequence = (...steps) => {
  const fetcher = async () => { const step = steps[Math.min(fetcher.calls++, steps.length - 1)]; return step(); };
  fetcher.calls = 0;
  return fetcher;
};
const run = (fetcher, projectId) => propose('a blog', 'k', fetcher, 'm', projectId, { delayMs: 0 });
const failure = (fetcher, projectId) => run(fetcher, projectId).then(() => assert.fail('should fail'), (e) => describe(e, 'k'));

beforeEach(() => { resetLimit(); delete process.env.GEMINI_API_KEY; delete process.env.GEMINI_PROJECT_ID; delete process.env.GEMINI_THINKING; delete process.env.GEMINI_MODEL; });

test('request uses a documented response_format shape', () => {
  const request = buildRequest('x');
  assert.equal(request.response_mime_type, undefined);
  for (const format of [request.response_format].flat()) {
    assert.equal(format.type, 'text');
    assert.equal(format.mime_type, 'application/json');
    assert.equal(format.schema.type, 'object');
  }
});

test('schema: every required name exists', () => {
  const walk = (node) => {
    for (const name of node.required ?? []) assert.ok(node.properties[name], name);
    Object.values(node.properties ?? {}).forEach(walk);
    if (node.items) walk(node.items);
  };
  walk([buildRequest('x').response_format].flat()[0].schema);
});

test('errors are classified from the provider response', async () => {
  const cases = [
    [400, 'API key not valid. Please pass a valid API key.', 'AUTHENTICATION_ERROR'],
    [400, 'Invalid value at response_format', 'INVALID_REQUEST'],
    [401, 'no', 'AUTHENTICATION_ERROR'],
    [403, 'no', 'PERMISSION_ERROR'],
    [404, 'no', 'MODEL_UNAVAILABLE'],
    [429, 'You exceeded your current quota', 'QUOTA_ERROR'],
    [429, 'Too many requests', 'RATE_LIMIT_ERROR'],
    [500, 'boom', 'UNKNOWN_PROVIDER_ERROR'],
    [503, 'overloaded', 'MODEL_UNAVAILABLE'],
  ];
  for (const [status, message, code] of cases) {
    const result = await failure(sequence(() => bad(status, message)));
    assert.equal(result.code, code, `${status} ${message}`);
    assert.equal(result.stage, 'request');
  }
  assert.equal((await failure(sequence(() => { throw new DOMException('slow', 'TimeoutError'); }))).code, 'TIMEOUT');
});

test('only transient failures are retried, once', async () => {
  const recovered = sequence(() => bad(503, 'busy'), ok);
  assert.equal((await run(recovered)).attempts, 2);
  const network = sequence(() => { throw new TypeError('fetch failed'); }, ok);
  assert.equal((await run(network)).attempts, 2);
  for (const status of [400, 401, 403, 404, 429]) {
    const fetcher = sequence(() => bad(status, 'no'));
    await failure(fetcher);
    assert.equal(fetcher.calls, 1, String(status));
  }
  const down = sequence(() => bad(500, 'boom'));
  assert.equal((await failure(down)).attempts, 2);
  assert.equal(down.calls, 2);
});

test('a failing Vertex fallback does not hide the first error', async () => {
  const fetcher = sequence(() => bad(403, 'refused'), () => { throw new TypeError('fetch failed'); });
  assert.equal((await failure(fetcher, 'p')).code, 'PERMISSION_ERROR');
});

test('an unreadable success response is a parse error at retrieval', async () => {
  const result = await failure(sequence(() => ({ ok: true, json: async () => { throw new SyntaxError('cut'); } })));
  assert.equal(result.code, 'RESPONSE_PARSE_ERROR');
  assert.equal(result.stage, 'retrieval');
});

test('diagnostics report configuration problems without claiming Gemini works', async () => {
  const get = async () => {
    const res = { setHeader() {}, end(text) { this.body = JSON.parse(text); } };
    await handler({ method: 'GET', headers: {} }, res);
    return res.body;
  };
  assert.equal((await get()).configValid, false);
  process.env.GEMINI_API_KEY = 'secret-key';
  assert.equal((await get()).configValid, true);
  assert.equal((await get()).liveVerified, false);
  process.env.GEMINI_THINKING = 'maximum';
  const result = await get();
  assert.equal(result.configValid, false);
  assert.match(result.problems.join(), /GEMINI_THINKING/);
  assert.doesNotMatch(JSON.stringify(result), /secret-key/);
});

test('frontend accepts only a complete schema 2 reply', async () => {
  const send = (data) => requestProposals('x', async () => ({ ok: true, status: 200, json: async () => data }));
  assert.equal((await send({ ...body, schema: 2 })).schema, 2);
  for (const data of [body, { schema: 2, findings: [] }, { items: [] }, { ...body, schema: 2, findings: [] }]) {
    await assert.rejects(send(data), /SCHEMA_VALIDATION_ERROR/);
  }
});

test('a decision already raised as a conflict is not asked twice', () => {
  const text = 'Founder wants web first. Marketing announced mobile apps at launch.';
  const clash = { topic: 'Launch platform', category: 'platform', kind: 'conflict', question: 'Should launch be web only, with apps later?', owner: 'client', blocks: 'estimate',
    statements: [{ quote: 'Founder wants web first' }, { quote: 'Marketing announced mobile apps at launch' }] };
  const again = { ...clash, kind: 'open', statements: [] };
  const a = buildAnalysis(text, { ...body, decisions: [clash, again] });
  assert.equal(clientQuestions(a).length, 1);
});
