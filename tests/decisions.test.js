// MOCKED replies. These check how our code handles decisions, not Gemini's judgement.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { buildAnalysis, clientMessage, internalBrief } from '../public/js/engine.js';

const msg = 'The founder says web only at launch. Marketing announced Android and iOS apps at launch. A 15% commission was discussed but not approved.';
const platform = { topic: 'Launch platform', category: 'platform', kind: 'conflict', owner: 'client', approver: 'not stated', priority: 'critical', blocks: 'estimate',
  statements: [{ who: 'founder', quote: 'web only at launch' }, { who: 'Investor', quote: 'Android and iOS apps at launch' }],
  recommendation: 'We recommend web first.', question: 'Shall we launch on the web first?', why: 'It changes cost and date.' };
const build = (decisions) => buildAnalysis(msg, { findings: [{ kind: 'proposed', area: 'payment', statement: '15% commission', quote: 'A 15% commission was discussed but not approved' }],
  decisions, recommendations: [], objectiveClear: true, summary: [], risks: [] });

test('one conflict record drives message, brief and readiness', () => {
  const a = build([platform]);
  assert.equal(a.conflicts.length, 1);
  assert.equal(a.readiness.status, 'Blocked by a material decision');
  assert.match(clientMessage(a), /web only at launch[\s\S]*Android and iOS[\s\S]*We recommend web first/);
  assert.match(internalBrief(a), /CONFLICT[\s\S]*founder wrote[\s\S]*Recommended, NOT approved[\s\S]*Client approval required/);
  assert.doesNotMatch(internalBrief(a), /Investor/); // a speaker the client never named is dropped
});
test('technical choices stay out of the client message; unsupported conflicts are not claimed', () => {
  const a = build([{ ...platform, topic: 'db', owner: 'developer', kind: 'open', question: 'Which database?' },
    { ...platform, statements: [platform.statements[0]] }]);
  assert.doesNotMatch(clientMessage(a), /database/);
  assert.equal(a.conflicts.length, 0);
  assert.equal(a.rejected.length, 1);
});
