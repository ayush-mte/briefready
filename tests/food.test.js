// The food-delivery message in rules mode, and limits that protect long model replies.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { propose } from '../api/analyse.js';
import { acceptAdvice } from '../public/js/advice.js';
import { rulesOnly } from '../public/js/pipeline.js';
import { clientDocument, internalDocument } from '../public/js/documents.js';

const text = readFileSync(new URL('../eval/food.txt', import.meta.url), 'utf8');
const items = rulesOnly(text);

test('no filler questions, and open decisions are asked', () => {
  const questions = clientDocument(items, [], { original: text }).split('MY QUESTIONS')[1];
  assert.doesNotMatch(questions, /How many exactly|would that look like|would you like to spend|Which country/);
  for (const part of [/highest total amount/, /compare alternatives/, /first release/]) assert.match(questions, part);
});

test('workflows are not dates; roles, Rahul and exclusions are reported', () => {
  assert.ok(items.filter((i) => i.category === 'timeline').every((i) => !/Delivery partners|platform should have/.test(i.quote)));
  const notes = internalDocument(items, [], { original: text });
  for (const part of [/USER ROLES\nCustomers/, /Rahul: /, /No explicit exclusions/, /Client wrote:/]) assert.match(notes, part);
});

test('a reply with 100 findings is kept', async () => {
  process.env.GEMINI_PROJECT_ID = 'test-project';
  const findings = Array.from({ length: 100 }, () => ({ quote: 'cart' }));
  const body = JSON.stringify({ findings, conflicts: [], recommendations: [], questions: [], risks: [], summary: [], objectiveClear: true });
  const fetcher = async () => ({ ok: true, json: async () => ({ status: 'completed', steps: [{ type: 'model_output', content: [{ type: 'text', text: body }] }] }) });
  assert.equal((await propose('cart', 'k', fetcher)).findings.length, 100);
});

test('model questions about supplied facts are dropped', () => {
  const q = (t) => ({ text: t, why: 'x', priority: 'High' === t ? 'Critical' : 'Important' });
  const advice = acceptAdvice(text, { questions: [q('How much would you like to spend?'), q('Which country are your users in?'), q('Who settles restaurant payouts?')] });
  assert.deepEqual(advice.questions.map((x) => x.text), ['Who settles restaurant payouts?']);
});
