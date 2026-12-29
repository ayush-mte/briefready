// Scenarios A to J. Model replies are simulated: these test the code, not the model.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { fromModel, rulesOnly } from '../public/js/pipeline.js';
import { clientDocument, internalDocument } from '../public/js/documents.js';

// rows: [category, quote, certainty, actor]
function run(text, rows) {
  const items = fromModel(text, rows.map(([category, quote, certainty = 'stated', actor = '']) =>
    ({ category, quote, value: quote, certainty, actor })));
  const advice = { questions: [], risks: [], ideas: [] };
  return { items, notes: internalDocument(items, [], { original: text, advice }),
    client: clientDocument(items, [], { original: text, advice }) };
}
const of = (r, category) => r.items.filter((i) => i.category === category);

for (const [name, text, category, quote, certainty, section] of [
  ['A approximate budget', 'Our budget is around ₹50,000.', 'budget', 'Our budget is around ₹50,000', 'approximate', 'APPROXIMATE'],
  ['B preference', 'We prefer React but are open to Vue.', 'technical', 'We prefer React but are open to Vue', 'preferred', 'PREFERRED'],
  ['D undecided', "We haven't selected hosting or a database.", 'infrastructure', 'hosting or a database', 'undecided', 'UNDECIDED'],
  ['F conditional', 'Add live location tracking if possible.', 'features', 'live location tracking', 'conditional', 'CONDITIONAL'],
  ['I history', 'Our old website used WordPress.', 'technical', 'used WordPress', 'historical', 'BACKGROUND'],
  ['J flexible budget', 'Our budget is around ₹80,000, and we may increase it if absolutely necessary.', 'budget', 'Our budget is around ₹80,000', 'approximate', 'APPROXIMATE'],
]) {
  test(name, () => {
    const r = run(text, [[category, quote, certainty]]);
    assert.ok(of(r, category).length);
    // Stated but qualified: labelled. History and open choices are never plain facts.
    assert.ok(of(r, category).every((i) => i.status !== 'confirmed' || i.labels.length));
    assert.ok(r.notes.includes(section), r.notes);
    assert.doesNotMatch(r.client, /to spend|like me to make/);
  });
}

test('C exclusion is confirmed and not asked about', () => {
  const r = run('No login is needed.', [['outOfScope', 'No login is needed', 'excluded']]);
  assert.equal(of(r, 'outOfScope')[0].status, 'confirmed');
  assert.doesNotMatch(r.client, /login\?/i);
});

test('E four responsibilities with the right owners', () => {
  const r = run('We will provide the logo. Rahul will coordinate. The development team will deploy the website. I will approve the final result.',
    [['content', 'We will provide the logo', 'stated', 'We'], ['responsibility', 'Rahul will coordinate', 'stated', 'Rahul'],
      ['responsibility', 'The development team will deploy the website', 'stated', 'development team'],
      ['ownership', 'I will approve the final result', 'stated', 'I']]);
  for (const line of [/Client: We will provide the logo/, /Rahul: Rahul will coordinate/, /development team: The development/, /Client: I will approve/]) {
    assert.match(r.notes, line);
  }
});

test('G each feature in a list is its own item', () => {
  const text = 'Build a website with customer accounts, online payment, order tracking and an admin dashboard.';
  const parts = ['customer accounts', 'online payment', 'order tracking', 'admin dashboard'];
  const r = run(text, parts.map((p) => ['features', p]));
  for (const p of parts) assert.equal(r.items.find((i) => i.quote === p)?.status, 'confirmed', p);
});

test('H compliance is security, not a deliverable', () => {
  const items = rulesOnly('The platform must comply with applicable Indian data protection regulations.');
  assert.deepEqual(items.map((i) => i.category), ['security']);
});

test('a partial model reply cannot hide other requirements', () => {
  const r = run('Build a website with online payment for ₹80,000.', [['deliverables', 'Build a website']]);
  for (const category of ['features', 'budget']) assert.ok(of(r, category).length, category);
});

test('a vague clause does not hold a separate clear clause', () => {
  const r = run('Our budget is ₹80,000, and the design should be modern.', [['budget', 'Our budget is ₹80,000']]);
  assert.equal(of(r, 'budget')[0].status, 'confirmed');
});

test('a condition that refers back still holds the first clause', () => {
  const r = run('We need a blog, and we may drop it later.', [['features', 'a blog']]);
  assert.equal(r.items.find((i) => i.quote === 'a blog').status, 'unclear');
});

test('an actor the client did not write is ignored', () => {
  const r = run('Deploy the website.', [['responsibility', 'Deploy the website', 'stated', 'Rahul']]);
  assert.doesNotMatch(r.notes, /Rahul/);
});
