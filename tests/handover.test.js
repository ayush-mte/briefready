// The twelve request types from the project handover, in rules-only mode.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { rulesOnly } from '../public/js/pipeline.js';
import { findConflicts, applyConflicts } from '../public/js/conflicts.js';
import { buildQuestions } from '../public/js/questions.js';
import { clientDocument, internalDocument } from '../public/js/documents.js';

const food = readFileSync(new URL('../eval/food.txt', import.meta.url), 'utf8');
function run(text) {
  const conflicts = findConflicts(text);
  const items = applyConflicts(rulesOnly(text), conflicts);
  const questions = buildQuestions(items, conflicts).map((q) => q.text);
  const extras = { original: text, advice: null, rulesOnly: true };
  return { items, conflicts, questions, all: questions.join('\n'),
    notes: internalDocument(items, conflicts, extras), client: clientDocument(items, conflicts, extras) };
}
const has = (r, phrase, label) => r.items.some((i) => i.quote.includes(phrase) && i.labels?.includes(label));
const section = (notes, title) => notes.split(`\n${title}\n`)[1]?.split('\n\n')[0] ?? '';

test('1 vague: nothing is confirmed and the basics are asked', () => {
  const r = run('Build me a modern food delivery website like Swiggy. I need it quickly.');
  assert.ok(r.items.every((i) => i.status !== 'confirmed'));
  assert.match(r.all, /date/i);
  assert.match(r.all, /spend|budget/i);
});

test('2 structured: facts are labelled, not marked unclear', () => {
  const r = run(food);
  for (const [phrase, label] of [['80,000', 'Approximate'], ['React', 'Preferred'], ['Razorpay', 'Preferred'],
    ['2,000', 'Approximate'], ['location tracking', 'Conditional'], ['other cities', 'Future phase'],
    ['Android', 'Undecided']]) assert.ok(has(r, phrase, label), `${phrase} should be ${label}`);
  assert.doesNotMatch(section(r.notes, 'NOT CLEAR YET'), /80,000|React|2,000|twice a week/);
});

test('3 clear budget and timeline are not asked again', () => {
  const r = run('I need a 5 page website for my clinic. Budget is Rs 40,000. Deadline is 15 February.');
  assert.doesNotMatch(r.all, /spend|highest total|which date|when do you need/i);
});

test('4 approximate budget and time are recognised', () => {
  const r = run('We need a booking website for our salon. We can spend roughly 25k and need it in about 3 weeks.');
  assert.doesNotMatch(r.all, /How much would you like to spend|When do you need/);
  assert.ok(has(r, '25k', 'Approximate'));
  assert.doesNotMatch(r.notes, /NOT MENTIONED\n.*Money/);
});

test('5 preferred technology is kept as a preference', () => {
  const r = run('Build us an inventory app. We would prefer Flutter and Firebase.');
  assert.match(section(r.notes, 'PREFERRED'), /Flutter and Firebase/);
});

test('6 conditional features get their own label and one question', () => {
  const r = run('Create an online store for our bakery. Add delivery tracking if the budget allows.');
  assert.match(section(r.notes, 'CONDITIONAL'), /delivery tracking/);
  assert.equal(r.questions.filter((q) => /delivery tracking/.test(q)).length, 1);
});

test('7 a later phase is not current scope', () => {
  const r = run('We want a gym website with class schedules. Online payments can come in phase 2.');
  assert.match(section(r.notes, 'FUTURE PHASE'), /phase 2/);
  assert.doesNotMatch(section(r.notes, 'CONFIRMED'), /phase 2/);
  assert.doesNotMatch(r.all, /Which payment service/);
});

test('8 contradictions block readiness', () => {
  const r = run('Make a portfolio site. No login needed. Members should log in to see their photos. Budget is 20000. Our budget is 50000.');
  assert.equal(r.conflicts.length, 2);
  assert.match(r.notes, /Blocked/);
});

test('9 explicit exclusions are kept and not asked about', () => {
  const r = run('Build a restaurant website with a menu and gallery. Do not include online ordering or payments.');
  assert.match(r.notes, /online ordering or payments/);
  assert.doesNotMatch(r.all, /payment service|refund|delivery/i);
});

test('10 responsibilities are recorded', () => {
  const r = run('Please build a school website. We will provide all photos by 5 January. You will write the text. Meena will approve the design.');
  for (const who of [/Client, by 5 January/, /You: You will write/, /Meena: /]) assert.match(r.notes, who);
});

test('11 missing acceptance criteria are asked, and a CRM is recognised', () => {
  const r = run('We want a CRM for our sales team to track leads and send emails. Budget 2 lakh, deadline 3 months.');
  assert.doesNotMatch(r.all, /What would you like me to make|What should visitors/);
  assert.match(r.all, /finished/);
});

test('12 long marketplace: operational gaps, no duplicates, no parroting', () => {
  const r = run(food);
  for (const gap of [/delivery areas/i, /assigned/i, /refund/i, /commission/i, /notifications/i, /first release/i]) {
    assert.match(r.all, gap);
  }
  assert.equal(r.questions.filter((q) => /highest total|80,000/.test(q)).length, 1);
  assert.doesNotMatch(r.all, /will you decide this/);
  assert.match(r.notes, /free maintenance/);
  assert.doesNotMatch(r.notes, /share your proposal/);
  const summary = r.client.split('MY QUESTIONS')[0];
  assert.ok(summary.length < food.length * 0.8, `summary is ${summary.length} of ${food.length} characters`);
});

test('tutoring: features described with other verbs are found', () => {
  const r = run('We run a tutoring business. Parents should be able to book sessions, pay fees online and see attendance. Tutors can mark attendance and upload notes.');
  assert.ok(r.items.some((i) => i.category === 'features' && /book sessions/.test(i.quote)));
  assert.ok(r.items.some((i) => i.category === 'features' && /mark attendance/.test(i.quote)));
});

test('notes do not invent roles or call a preference conditional', () => {
  const r = run(food);
  assert.doesNotMatch(section(r.notes, 'USER ROLES'), /workflows/);
  assert.doesNotMatch(section(r.notes, 'CONDITIONAL'), /Razorpay/);
});

test('a price filter is a feature, not money', () => {
  assert.ok(rulesOnly('Customers can filter by cuisine and price.').every((i) => i.category !== 'budget'));
});
