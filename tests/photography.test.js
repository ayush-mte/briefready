// A realistic enquiry that exposed wrong results. Proposals stand in for the model.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { fromModel } from '../public/js/pipeline.js';
import { findFlags } from '../public/js/flags.js';

const text = "I need a homepage and gallery. The design should be elegant and minimal, with a black-and-white colour scheme. "
  + "I would prefer WordPress, but I'm open to other platforms. I need the website completed before the end of next month.";
const one = (category, quote) => fromModel(text, [{ category, quote, value: quote }]).find((i) => i.quote === quote);

test('a preference is labelled Preferred', () => {
  assert.ok(one('deliverables', 'WordPress').labels.includes('Preferred'));
});

test('"before the end of next month" is a timeline', () => {
  assert.equal(one('timeline', 'before the end of next month').status, 'confirmed');
});

test('style words are flagged and stay highlighted; named colours settle the direction', () => {
  assert.deepEqual(findFlags(text).map((f) => f.word), ['elegant', 'minimal']);
  assert.equal(one('deliverables', 'black-and-white colour scheme').status, 'confirmed');
});
