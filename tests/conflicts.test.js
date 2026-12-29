import { test } from 'node:test';
import assert from 'node:assert/strict';
import { findConflicts, applyConflicts, chooseSide, openConflicts } from '../public/js/conflicts.js';
import { fromModel } from '../public/js/pipeline.js';
import { clientDocument } from '../public/js/documents.js';

const labels = (text) => findConflicts(text).map((c) => c.label);

test('same unit with different numbers, dates and opposites', () => {
  assert.deepEqual(labels('Include 2 rounds of changes.\nThere will be 5 revisions.'), ['number of rounds']);
  assert.deepEqual(labels('Launch on Friday.\nWe go live on Monday.'), ['launch date']);
  assert.deepEqual(labels('No rush.\nThis is urgent.'), ['urgency']);
  assert.deepEqual(labels('Make it mobile only.\nIt is desktop only.'), ['screen type']);
});

test('different units are not compared', () => {
  assert.deepEqual(labels('We need 5 pages and 2 logos.'), []);
  assert.deepEqual(labels('Deliver in 2 weeks.\nReply within 3 days.'), []);
});

test('model items in a conflict lose Confirmed until the user chooses', () => {
  const text = 'Build 5 pages.\nBuild 3 pages.';
  const conflicts = findConflicts(text);
  let items = fromModel(text, [
    { category: 'deliverables', quote: 'Build 5 pages', value: '5 pages' },
    { category: 'deliverables', quote: 'Build 3 pages', value: '3 pages' }]);
  applyConflicts(items, conflicts);
  assert.ok(items.every((i) => i.status === 'unclear'));
  assert.match(clientDocument(items, openConflicts(conflicts)), /different things:\nBuild 5 pages\.\nBuild 3 pages\./);
  items = chooseSide(items, conflicts, 0, 'b');
  assert.deepEqual(items.map((i) => i.status), ['superseded', 'user']);
});

test('a conflict is found even if the model listed neither side', () => {
  const conflicts = findConflicts('Build 5 pages.\nBuild 3 pages.');
  const items = chooseSide([], conflicts, 0, 'a');
  assert.equal(items[0].quote, 'Build 5 pages.');
  assert.equal(items[0].status, 'user');
});

test('two amounts are compared, but an advance is not a second budget', () => {
  assert.deepEqual(labels('Budget is 20000.\nActually we can pay 30000.'), ['budget']);
  assert.deepEqual(labels('Budget is 20000.\nWe will pay 5000 advance.'), []);
});
