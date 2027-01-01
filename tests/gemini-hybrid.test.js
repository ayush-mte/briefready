// MOCKED. Nothing here calls Gemini.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { propose, describe, configuration, scrub } from '../api/analyse.js';
import { analyseHybrid, reconcile, runRules } from '../public/js/hybrid.js';
import { buildAnalysis, clientQuestions, internalBrief } from '../public/js/engine.js';
import { requestProposals } from '../public/js/pipeline.js';

const finding = (quote, extra = {}) => ({ kind: 'confirmed', area: 'feature', statement: quote, quote, note: '', ...extra });
const decision = (topic, quotes, extra = {}) => ({ topic, category: 'budget', kind: quotes.length > 1 ? 'conflict' : 'open',
  statements: quotes.map((quote) => ({ who: '', quote })), question: `Do you approve ${topic}?`, owner: 'client', blocks: 'scope', ...extra });
const reply = (findings = [], decisions = [], extra = {}) => ({ schema: 2, findings, decisions, recommendations: [], risks: [],
  summary: [], objectiveClear: true, ...extra });
const merge = (text, findings, decisions) => reconcile(text, buildAnalysis(text, reply(findings, decisions)), runRules(text));
const ok = (json) => async () => ({ ok: true, json: async () => ({ status: 'completed', steps: [{ type: 'model_output', content: [{ type: 'text', text: JSON.stringify(json) }] }] }) });
const refusal = (status, error) => async () => ({ ok: false, status, text: async () => JSON.stringify({ error }) });
const failure = async (fetcher, model = 'gemini-3.8-flash') => {
  const error = await propose('a blog', 'k', fetcher, model, { delayMs: 0 }).then(() => assert.fail('should fail'), (e) => e);
  return describe(error, 'k', model);
};

test('the model ID from the production log is reported as the problem', async () => {
  const model = 'gemini-3.8-flash-lite';
  const found = await failure(refusal(400, { code: 'invalid_request', message: 'Invalid request.' }), model);
  assert.equal(found.code, 'MODEL_UNAVAILABLE');
  const config = configuration({ GEMINI_API_KEY: 'k', GEMINI_MODEL: `${model}\n` });
  assert.equal(config.configValid, false);
  assert.match(config.problems.join(), /not a published Gemini text model/);
});

test('403 keeps Google\'s reason; network failure has its own code', async () => {
  const found = await failure(refusal(403, { status: 'PERMISSION_DENIED', message: 'blocked', details: [{ reason: 'API_KEY_SERVICE_BLOCKED' }] }));
  assert.deepEqual([found.code, found.apiReason], ['PERMISSION_ERROR', 'API_KEY_SERVICE_BLOCKED']);
  assert.equal((await failure(async () => { throw new TypeError('fetch failed'); })).code, 'NETWORK_ERROR');
  assert.ok(!scrub(`bad AIza${'x'.repeat(35)}`).includes('AIza'));
});

test('empty findings with a real decision is accepted end to end', async () => {
  const json = reply([], [decision('the platform', [], { question: 'Web or mobile app?' })]);
  await propose('a blog', 'k', ok(json), 'm');
  const result = await analyseHybrid('I need an app.', { requestAI: async (t) => requestProposals(t, async () => ({ ok: true, status: 200, json: async () => json })) });
  assert.equal(result.mode, 'hybrid');
  assert.equal(clientQuestions(result.analysis).length, 1);
  await assert.rejects(propose('a', 'k', ok(reply()), 'm'), /empty analysis/);
});

test('the browser shows the provider status and reason, and a platform timeout', async () => {
  const send = (status, data) => requestProposals('x', async () => ({ ok: false, status, json: async () => data }));
  await assert.rejects(send(502, { error: 'No.', code: 'PERMISSION_ERROR', providerStatus: 403, providerReason: 'SERVICE_DISABLED' }), /HTTP 403, SERVICE_DISABLED.*PERMISSION_ERROR/);
  await assert.rejects(send(504, {}), /TIMEOUT/);
});

test('a partial quote does not cover the rest of the sentence', () => {
  const a = merge('We need login, chat and a blog.', [finding('a blog')]);
  const rest = a.findings.find((f) => f.sources.join() === 'rules');
  assert.equal(rest.kind, 'detected');
  assert.match(rest.note, /login/);
});

const money = 'Our budget is Rs 3 lakh. We pay 30% advance. Our budget is Rs 4 lakh.';
test('an unrelated AI decision does not absorb a rule contradiction', () => {
  const a = merge(money, [], [decision('Advance payment', ['Our budget is Rs 3 lakh.'], { category: 'pricing', question: 'Is the advance 30%?' })]);
  assert.deepEqual(a.decisions.find((d) => d.title === 'Advance payment').sources, ['ai']);
  assert.equal(a.conflicts.length, 1);
});

test('an open AI question on the same subject becomes one conflict, not two questions', () => {
  const a = merge(money, [], [decision('the budget', ['Our budget is Rs 3 lakh.'])]);
  assert.equal(a.conflicts.length, 1);
  assert.equal(clientQuestions(a).length, 1);
  assert.match(clientQuestions(a)[0].text, /Rs 3 lakh[\s\S]*Rs 4 lakh/);
});

test('three conflicting budgets make one question', () => {
  const a = merge('Budget is Rs 3 lakh. Budget is Rs 4 lakh. Budget is Rs 5 lakh.', []);
  assert.equal(a.conflicts.length, 1);
  assert.equal(a.decisions[0].statements.length, 3);
});

test('a dropped denial or a changed figure falls back to the client\'s words', () => {
  const a = buildAnalysis('Do not store card data. Launch in 30 days.', reply([
    finding('Do not store card data.', { statement: 'Store card data' }),
    finding('Launch in 30 days.', { statement: 'Launch in 20 days' })]));
  assert.deepEqual(a.findings.map((f) => f.statement), ['Do not store card data.', 'Launch in 30 days.']);
});

test('repeated findings and decisions are listed once; sources are shown', () => {
  const text = 'We need a blog.';
  const d = decision('the blog host', [text]);
  const a = merge(text, [finding(text), finding(text)], [d, { ...d }]);
  assert.equal(a.findings.length, 1);
  assert.equal(a.decisions.length, 1);
  assert.match(internalBrief(a), /\[Confirmed, AI \+ rules\]/);
});
