// Regressions from the audit: stated facts are kept, gaps and conflicts are found.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { rulesOnly } from '../public/js/pipeline.js';
import { findConflicts, applyConflicts } from '../public/js/conflicts.js';
import { buildQuestions } from '../public/js/questions.js';

const run = (text) => {
  const conflicts = findConflicts(text);
  const items = applyConflicts(rulesOnly(text), conflicts);
  return { items, conflicts, questions: buildQuestions(items, conflicts).map((q) => q.text).join('\n') };
};

test('a structured request is confirmed and only real gaps are asked', () => {
  const { items, questions } = run('Build a 5-page website. The pages should be Home, About Us, Menu, Gallery and Contact. Budget is ₹25,000. Include two rounds of revisions.');
  assert.ok(items.every((i) => i.status === 'confirmed'));
  assert.doesNotMatch(questions, /budget|rounds|pages|You wrote/i);
});

test('a page count with no names is asked about', () => {
  assert.match(run('Build a 5-page website.').questions, /What should the 5 pages be/);
});

test('page list and deadline conflicts are found', () => {
  const { conflicts } = run('Build a 5-page website. It should contain Home, About, Services, Products, Blog, Contact and FAQ pages. The website must be completed within 7 days, but the launch date is next month.');
  assert.deepEqual(conflicts.map((c) => c.label), ['number of pages', 'the deadline']);
});

test('excluded payment does not ask for a provider', () => {
  assert.doesNotMatch(run('Online payment is not needed.').questions, /payment provider/);
});
