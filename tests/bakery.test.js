// MOCKED model reply, written by hand. It tests what our code does with a good or
// bad reply. It says nothing about what Gemini actually returns.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { buildAnalysis, clientMessage, internalBrief } from '../public/js/engine.js';
import { briefSections } from '../public/js/views.js';
import { SCENARIOS } from '../eval/benchmarks/scenarios.js';
import { grade } from '../eval/benchmarks/grade.js';

const bakery = SCENARIOS.find((s) => s.id === 'bakery');
const f = (kind, area, quote) => ({ kind, area, statement: quote, quote, note: '' });
const q = (topic, blocks, recommendation, question) => ({ topic, kind: 'open', blocks, recommendation, question, context: 'Customers order from your bakery through the form.', ifPostponed: 'The form cannot be finished.', why: 'It changes what we build.', owner: 'client' });
const reply = () => ({
  findings: [f('confirmed', 'overview', 'We need a 5-page website for our bakery'), f('confirmed', 'feature', 'Users can order through a booking form'),
    f('client_responsibility', 'other', 'We will provide all photos and text'), f('exclusion', 'feature', 'No login needed'),
    f('confirmed', 'timeline', 'Deliver by 20 January'), f('confirmed', 'budget', 'Budget ₹25,000'), f('confirmed', 'support', 'Two rounds of revisions'),
    f('confirmed', 'acceptance', 'Priya approves the final design'), f('confirmed', 'acceptance', 'Work is complete when the form is tested on phones')],
  project: { type: 'bakery ordering website', businessModel: 'The bakery sells to local customers', objective: 'Take orders online',
    roles: [{ name: 'Customer', does: 'sends an order', basis: 'stated', quote: 'Users can order' },
      { name: 'Bakery staff', does: 'receives orders', basis: 'stated', quote: 'our staff read orders' }] },
  objectiveClear: true, recommendations: [], developerDuties: ['Test the form on phones'],
  assumptions: ['No online payment'], budgetNotes: ['Hosting and domain costs are not specified'], acceptance: [], risks: [], summary: ['You want a bakery website.'],
  decisions: [q('pages', 'architecture', 'We recommend Home, Menu, Custom Cakes, About and Contact.', 'Shall we use these pages?'),
    q('order details', 'architecture', 'We recommend name, phone, product, quantity and date needed.', 'Shall the form collect these?'),
    q('collection', 'architecture', 'We recommend pick-up only at launch.', 'Is pick-up enough, or do you also deliver?'),
    q('order confirmation', 'architecture', 'We recommend treating each form as an enquiry that you confirm by phone.', 'Does that suit you?')],
});

test('bakery regression: facts, roles, sections and readiness', () => {
  const a = buildAnalysis(bakery.message, reply());
  assert.deepEqual(grade(bakery, a), []);
  assert.equal(a.readiness.status, 'Ready for estimation, with stated assumptions');
  assert.deepEqual(a.readiness.stages.map((s) => s.ready), [true, false, true, false, false, true]);
  const brief = internalBrief(a);
  assert.match(brief, /\[Confirmed\] Customer/);
  assert.match(brief, /\[Strongly implied\] Bakery staff/); // claimed as stated, but the quote is not real
  const titles = briefSections(brief).map((s) => s.title);
  for (const title of ['Project overview', 'User roles and permissions', 'Functional requirements', 'Confirmed exclusions', 'Client responsibilities',
    'Developer responsibilities', 'Decision register', 'Assumptions', 'Acceptance criteria', 'Budget and timeline']) assert.ok(titles.includes(title), title);
  assert.match(clientMessage(a), /BEFORE WE BUILD[\s\S]*Home, Menu, Custom Cakes/);
});

test('the grader rejects generic, over-reaching output', () => {
  const bad = reply();
  bad.decisions = [q('form', 'architecture', '', 'What should the form ask for?'), q('pay', 'estimate', 'We recommend a payment gateway and checkout.', 'Agree?')];
  const failures = grade(bakery, buildAnalysis(bakery.message, bad)).join('\n');
  for (const part of [/generic question/, /without a recommendation/, /should not appear/, /not raised/]) assert.match(failures, part);
});

test('risks need a reason, an action and a real quote', () => {
  const data = reply();
  const risk = { issue: 'Orders may be missed', why: 'No recipient is named', affects: 'sales', action: 'Name one', quote: '' };
  data.risks = [risk, { ...risk, action: '' }, { ...risk, quote: 'we have no money' }];
  const a = buildAnalysis(bakery.message, data);
  assert.equal(a.risks.length, 1);
  assert.equal(a.rejected.length, 2);
});

test('estimate blockers are never moved to later by the question limit', () => {
  const data = reply();
  data.decisions = Array.from({ length: 9 }, (_, i) => q(`t${i}`, i < 8 ? 'estimate' : 'architecture', 'We recommend it.', `Choice number${'x'.repeat(i + 4)} acceptable${i}?`));
  const message = clientMessage(buildAnalysis(bakery.message, data));
  assert.match(message, /8\. /);
  assert.match(message, /WE WILL ASK THESE NEXT/);
  assert.doesNotMatch(message, /CAN BE DECIDED LATER/);
});

test('incomplete reply without the newer fields still builds', () => {
  const { project, assumptions, developerDuties, acceptance, budgetNotes, ...old } = reply();
  assert.ok(internalBrief(buildAnalysis(bakery.message, old)).includes('DECISION REGISTER'));
});
