// Model replies are simulated. The message is a different project from the reported one.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { propose } from '../api/analyse.js';
import { acceptAdvice } from '../public/js/advice.js';
import { fromModel, rulesOnly } from '../public/js/pipeline.js';
import { clientDocument, internalDocument } from '../public/js/documents.js';

const text = `We are a medical clinic and want a booking portal.
The site should preferably use Vue.
Our budget is approximately $4,500.
We expect around 900 users.
We haven't decided the hosting or database.
We will provide the logo, but the development team must write the text.
We want to launch within three months.`;
const q = (t, priority = 'Important') => ({ text: t, why: 'It changes the cost.', priority });
const reply = (body) => async () => ({ ok: true, json: async () => ({ stop_reason: 'end_turn', content: [{ type: 'text', text: JSON.stringify(body) }] }) });

test('rules mode: answered facts are not asked back, and all facts and risks appear', () => {
  const items = rulesOnly(text);
  const client = clientDocument(items, [], { original: text });
  const questions = client.slice(client.indexOf('MY QUESTIONS'));
  assert.doesNotMatch(questions, /would you like me to make|to spend|Could you explain|What exactly/i);
  assert.match(questions, /data protection/);
  for (const fact of ['Vue', '$4,500', '900 users', 'logo']) assert.ok(client.includes(fact), fact);
  const notes = internalDocument(items, [], { original: text, rulesOnly: true });
  for (const part of [/INCOMPLETE DRAFT/, /Data protection:/, /You: the development team/]) assert.match(notes, part);
  // Stating a budget or a date is not a risk.
  assert.doesNotMatch(notes, /(Budget|Timeline): inferred risk/);
  assert.doesNotMatch(notes, /Not placed in an area/);
});

test('invented numbers, duplicates and markdown are removed from advice', () => {
  const advice = acceptAdvice(text, { questions: [q('## Who hosts the site?'), q('Who hosts the site?'),
    q('Is $9,999 enough?'), q('Which law applies to patient data?', 'Critical')], risks: ['**Scope** is large'], ideas: [] });
  assert.deepEqual(advice.questions.map((x) => x.text), ['Which law applies to patient data?', 'Who hosts the site?']);
  assert.deepEqual(advice.risks, ['Scope is large']);
});

test('model mode: question limit, no symbols, approximate is labelled', () => {
  const items = fromModel(text, [{ category: 'budget', quote: 'Our budget is approximately $4,500.', value: '$4,500', certainty: 'approximate' }]);
  assert.ok(items.filter((i) => i.category === 'budget').every((i) => i.labels.includes('Approximate')));
  const many = 'hosting login payment refunds reports languages backups training support'.split(' ').map((w) => q(`Explain ${w}?`));
  const client = clientDocument(items, [], { original: text, advice: acceptAdvice(text, { questions: many }) });
  assert.equal(client.match(/Your answer:/g).length, 9);
  assert.doesNotMatch(client, /[#*"]|^-/m);
});

test('malformed model replies are rejected', async () => {
  const bad = [{ items: [], questions: [{ text: 'x' }] }, { items: [], questions: [q('x', 'Urgent')] },
    { items: [], risks: 'none' }, { items: [], status: 'confirmed' }];
  for (const body of bad) await assert.rejects(propose('a', 'k', reply(body)), JSON.stringify(body));
});
