import { test } from 'node:test';
import assert from 'node:assert/strict';
import { findFlags } from '../public/js/flags.js';
import { checkProposal } from '../public/js/check.js';

test('Hinglish words are located and each has a question', () => {
  const text = 'Chhota sa website chahiye, jaldi. Login vagera bhi.';
  const found = findFlags(text).filter((f) => f.kind.startsWith('Hinglish'));
  assert.deepEqual(found.map((f) => f.word), ['Chhota', 'jaldi', 'vagera']);
  assert.ok(found.every((f) => text.slice(f.start, f.end) === f.word && f.question.endsWith('?')));
});

test('a Hinglish sentence is never confirmed', () => {
  const text = 'Website with login vagera.';
  assert.equal(checkProposal(text, { category: 'features', quote: 'login', value: 'login' }).status, 'unclear');
});
