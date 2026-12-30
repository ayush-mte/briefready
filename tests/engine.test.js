// Mocked model replies. These test our checks, not the quality of Gemini's judgement.
import { test, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { buildAnalysis, clientMessage, internalBrief, clientQuestions, locate } from '../public/js/engine.js';
import { briefSections } from '../public/js/views.js';
import { propose } from '../api/analyse.js';

const msg = 'Our approximate budget is Rs 90,000. Administrators must not access records. We already have a domain.';
const finding = (kind, quote, area = 'other') => ({ kind, area, statement: quote || 'gap', quote, note: '' });
const question = (question, extra = {}) => ({ kind: 'open', topic: '', context: '', recommendation: '', question, why: '', owner: 'client', blocks: 'architecture', ...extra });
const reply = (extra = {}) => ({ findings: [finding('approximate', 'Our approximate budget is Rs 90,000', 'budget'),
  finding('confirmed', 'Administrators must not access records', 'permission'), finding('existing_asset', 'We already have a domain')],
  decisions: [], recommendations: [], objectiveClear: true, risks: [], summary: ['You want records protected.'], ...extra });
beforeEach(() => { process.env.GEMINI_PROJECT_ID = 'p'; });

test('restrictions, approximations and assets keep the model reading', () => {
  const a = buildAnalysis(msg, reply());
  assert.deepEqual(a.findings.map((f) => f.kind), ['approximate', 'confirmed', 'existing_asset']);
  assert.equal(a.readiness.status, 'Ready for development');
  assert.match(clientMessage(a), /We have what we need/);
});
test('evidence: an invented quote is never listed as a finding', () => {
  const a = buildAnalysis(msg, reply({ findings: [finding('confirmed', 'We want an app')] }));
  assert.equal(a.findings.length, 0);
  assert.equal(a.unverified.length, 1);
  assert.equal(a.uncovered.length, 3);
});
test('evidence: whitespace and apostrophes are forgiven, words are not', () => {
  assert.equal(locate('we haven’t\ndecided', "haven't decided").quote, 'haven’t\ndecided');
  assert.equal(locate('we have decided', 'we have not decided'), null);
});
test('questions: duplicates, repeated figures, invented money and engineering choices', () => {
  const a = buildAnalysis(msg, reply({ decisions: [
    question('Should customers pay online or at the counter?', { topic: 'payment' }),
    question('Is cash also accepted?', { topic: 'payment' }),
    question('What is your exact budget?'),
    question('Can you raise it to Rs 2,00,000?'),
    question('Which database index?', { owner: 'developer' })] }));
  assert.equal(a.questions.length, 1);
  assert.equal(a.engineering.length, 1);
  assert.equal(a.rejected.length, 2);
});
test('conflicts need two quotes and block when they block the estimate', () => {
  const text = 'Launch in 60 days. Launch in 90 days.';
  const c = { topic: 'deadline', kind: 'conflict', statements: [{ quote: 'Launch in 60 days' }, { quote: 'Launch in 90 days' }], question: 'Which date holds?', blocks: 'estimate' };
  const base = { findings: [finding('proposed', 'Launch in 60 days')] };
  const a = buildAnalysis(text, reply({ ...base, decisions: [c] }));
  assert.equal(a.readiness.status, 'Blocked by a material decision');
  assert.match(clientQuestions(a)[0].text, /60 days[\s\S]*90 days/);
  assert.equal(buildAnalysis(text, reply({ ...base, decisions: [{ ...c, statements: [c.statements[0], { quote: 'Launch in 30 days' }] }] })).conflicts.length, 0);
});
test('readiness follows what a decision blocks, and optional ones are deferred', () => {
  const status = (blocks) => buildAnalysis(msg, reply({ decisions: [question('Pick one?', { blocks })] })).readiness.status;
  assert.equal(status('estimate'), 'Needs clarification');
  assert.equal(status('nothing'), 'Ready with conditions');
  assert.match(clientMessage(buildAnalysis(msg, reply({ decisions: [question('Which colour?', { blocks: 'nothing' })] }))), /CAN BE DECIDED LATER\n- Which colour/);
  assert.equal(buildAnalysis(msg, reply({ objectiveClear: false })).readiness.status, 'Needs clarification');
});
test('brief renders into sections and recommendations stay labelled', () => {
  const a = buildAnalysis(msg, reply({ recommendations: [{ title: 'Web first', detail: 'One codebase.', tradeoff: '', audience: 'client', phase: 'mvp' }] }));
  const titles = briefSections(internalBrief(a)).map((s) => s.title);
  assert.ok(titles.includes('User roles and permissions') && titles.includes('Recommended mvp') && titles.includes('Readiness'));
  assert.match(clientMessage(a), /not agreed until you approve/);
});
test('malformed model output is rejected', async () => {
  const fetcher = async () => ({ ok: true, json: async () => ({ status: 'completed', steps: [{ type: 'model_output', content: [{ type: 'text', text: '{"findings":[]}' }] }] }) });
  await assert.rejects(propose('x', 'k', fetcher));
});
