// The documents must read as plain text, and extras stay optional.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { rulesOnly } from '../public/js/pipeline.js';
import { clientDocument, internalDocument } from '../public/js/documents.js';

test('no markdown symbols in either document', () => {
  const items = rulesOnly('Build a website. No login needed.');
  for (const text of [clientDocument(items), internalDocument(items)]) assert.doesNotMatch(text, /[#*_]|\[ \]/);
});

test('extras are offered only when not already mentioned', () => {
  assert.match(clientDocument(rulesOnly('Build a website.')), /pay online/);
  assert.doesNotMatch(clientDocument(rulesOnly('Build a website with online payments.')), /pay online/);
});
