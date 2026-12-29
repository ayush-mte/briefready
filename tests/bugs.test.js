// One test for each reported bug.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { findFlags } from '../public/js/flags.js';
import { findConflicts } from '../public/js/conflicts.js';
import { fromModel, rulesOnly } from '../public/js/pipeline.js';
import { internalDocument, clientDocument } from '../public/js/documents.js';
import { buildChecklist } from '../public/js/brief.js';

test('bug 1: "modern" and "quickly" are both flagged', () => {
  const text = 'Build a modern website quickly';
  assert.deepEqual(findFlags(text).map((f) => f.word), ['modern', 'quickly']);
  const [item] = fromModel(text, [{ category: 'deliverables', quote: 'website', value: 'website' }]);
  assert.match(item.reasons.join(' '), /modern.*quickly/);
  assert.match(clientDocument(rulesOnly(text)), /modern mean.*exact date/); // documents now drop quote marks
});

test('bug 2: greetings and sign-off names are ignored', () => {
  const text = 'Hi Priya,\nHope you are doing good.\nWe need a blog.\n\nBest regards,\nRahul Sharma';
  assert.deepEqual([...new Set(rulesOnly(text).map((i) => i.quote))], ['We need a blog.']);
  assert.deepEqual(findFlags(text), []);
  assert.deepEqual(fromModel(text, [{ category: 'ownership', quote: 'Rahul Sharma', value: 'Rahul' }])
    .map((i) => i.quote), ['We need a blog.']);
  for (const end of ['Thanks, Rahul', 'Thanks\nRahul', '— Rahul']) {
    assert.deepEqual(rulesOnly(`We need a blog.\n${end}`).map((i) => i.quote), ['We need a blog.'], end);
  }
  assert.equal(rulesOnly('Hope you are doing good, we need a blog.')[0].quote, 'we need a blog.');
  assert.ok(rulesOnly('Thanks. We need:\n- Login\n- Blog').length >= 2);
});

test('bug 3: "I\'ll send the logo by Friday" is a responsibility and a date', () => {
  for (const text of ["I'll send the logo by Friday.", 'I’ll send the logo by Friday.']) {
    for (const items of [rulesOnly(text), fromModel(text, [{ category: 'deliverables', quote: 'logo', value: 'logo' }])]) {
      assert.deepEqual(items.map((i) => i.category).sort(), ['content', 'timeline'], text);
      assert.ok(items.every((i) => i.who === 'Client' && i.due === 'by Friday'));
      assert.match(internalDocument(items), /Client, by Friday/);
      // It must not stand in for the project deadline.
      assert.equal(buildChecklist(items).find((r) => r.key === 'timeline').state, 'Missing');
      assert.match(clientDocument(items), /When do you need it/);
    }
  }
});

test('bug 4: 5 pages then 3 pages is a contradiction', () => {
  for (const text of ['We need 5 pages. Actually make it 3 pages.', 'We need 5 pages. Actually make it 3.',
    'We need 5 pages, actually 3 pages.']) {
    assert.deepEqual(findConflicts(text).map((c) => c.label), ['number of pages'], text);
  }
});

test('bug 5: ordering is proposed, and held back if unsupported', () => {
  const text = 'We sell candles and want people to order them online';
  const rules = rulesOnly(text).find((i) => i.category === 'features');
  assert.equal(rules.status, 'confirmed');
  const one = (value, quote = 'order them online') =>
    fromModel(text, [{ category: 'features', quote, value }]).find((i) => i.category === 'features');
  assert.equal(one('order them online').status, 'confirmed');
  assert.equal(one('shopping cart').status, 'review');
  assert.equal(one('online ordering', 'online ordering').status, 'review');
});
