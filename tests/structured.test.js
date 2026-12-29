// Clear, structured requests must give useful results. Proposals stand in for the model.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { fromModel, rulesOnly, isPickedUp } from '../public/js/pipeline.js';
import { clientDocument } from '../public/js/documents.js';
import { SAMPLES } from '../public/js/samples.js';

test('rules-only: a detailed request is listed for checking, not asked line by line', () => {
  const items = rulesOnly(SAMPLES.Detailed);
  assert.ok(items.every((i) => i.status !== 'confirmed'));
  assert.ok(items.filter(isPickedUp).length >= 9);
  const document = clientDocument(items);
  assert.match(document, /Please check that I have these right/);
  assert.ok(!document.includes('Can you confirm what you need here'));
  assert.ok(!document.includes('Nothing is clear enough'));
});

test('model mode: each clear line of a detailed request is confirmed', () => {
  const lines = [['deliverables', 'Build a 5 page website for our bakery'], ['features', 'Users can order through a booking form'],
    ['content', 'We will provide all photos and text'], ['outOfScope', 'No login needed'], ['timeline', 'Deliver by 20 January'],
    ['budget', 'Our budget is ₹25,000'], ['revisions', 'Two rounds of revisions are included'],
    ['ownership', 'Priya will approve the final design'], ['done', 'The work is complete when the form is tested on phones']];
  const items = fromModel(SAMPLES.Detailed, lines.map(([category, quote]) => ({ category, quote, value: quote })));
  for (const [category] of lines) {
    assert.ok(items.some((i) => i.category === category && i.status === 'confirmed'), category);
  }
});

const BRIEF = `## Project: clinic website
Pages:
- Home page
- Contact page
Features:
- Appointment booking form
Project details:
- Our budget is ₹30,000
Not included:
- Chat
Optional features:
- Blog`;
const model = (category, quote) => fromModel(BRIEF, [{ category, quote, value: quote }]).find((i) => i.quote === quote);

test('a brief written as lists under headings can be confirmed', () => {
  for (const [category, quote] of [['deliverables', 'Home page'], ['features', 'Appointment booking form'],
    ['budget', 'Our budget is ₹30,000'], ['outOfScope', 'Chat']]) {
    assert.equal(model(category, quote).status, 'confirmed', quote);
  }
});

test('headings still hold what they should', () => {
  assert.notEqual(model('features', 'Chat').status, 'confirmed');
  assert.notEqual(model('features', 'Blog').status, 'confirmed');
});
