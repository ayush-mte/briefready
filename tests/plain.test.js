// The documents must read as plain text, and extras stay optional.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { rulesOnly } from '../public/js/pipeline.js';
import { clientDocument, internalDocument } from '../public/js/documents.js';

test('no markdown symbols in either document', () => {
  const items = rulesOnly('Build a website. No login needed.');
  for (const text of [clientDocument(items), internalDocument(items)]) assert.doesNotMatch(text, /[#*_]|\[ \]/);
});

test('the draft without AI offers no generic extras and says it is incomplete', () => {
  const draft = clientDocument(rulesOnly('Build a website.'), [], { rulesOnly: true });
  assert.doesNotMatch(draft, /pay online|OPTIONAL IDEAS/);
  assert.match(draft, /^\[INCOMPLETE AUTOMATIC DRAFT/);
});
