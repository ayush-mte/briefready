// The detailed analysis for schema 2 replies.
import { $, make, button } from './dom.js';
import { fold } from './views.js';
import { LABELS, sourceName } from './engine.js';

const CLASS = { confirmed: 's-confirmed', implied: 's-confirmed', existing_asset: 's-confirmed',
  unresolved_implementation: 's-undecided', missing: 's-unclear', disputed: 's-unclear', detected: 's-undecided', proposed: 's-undecided' };

export function renderEngine(analysis, original, actions) {
  const row = (f) => {
    const line = make('p', undefined, 'plain');
    const body = make('span', f.statement, 'text');
    if (f.quote) body.append(make('span', `Client wrote: ${f.quote}`, 'also'));
    if (f.sources) body.append(make('span', `Found by: ${sourceName(f.sources)}`, 'also'));
    if (f.kind !== 'confirmed') body.append(button('Mark confirmed', () => actions.confirm(f), 'link'));
    body.append(button('Delete', () => actions.remove(f), 'link'));
    line.append(make('span', LABELS[f.kind], `status ${CLASS[f.kind] ?? ''}`), body);
    return line;
  };
  const parts = [];
  const group = (id, title, rows, open = true) => {
    if (!rows.length) return;
    const box = fold(id, 'part', title, rows.length, open);
    box.append(...rows);
    parts.push({ id, label: title, children: [], box });
  };
  const open = ['unresolved_implementation', 'proposed', 'conditional', 'missing', 'disputed'];
  group('attention', 'Needs a decision', analysis.findings.filter((f) => open.includes(f.kind)).map(row));
  group('covered', 'Already covered', analysis.findings.filter((f) => !open.includes(f.kind) && f.kind !== 'detected').map(row));
  group('rules-only', 'Found by word rules only, please check', analysis.findings.filter((f) => f.kind === 'detected').map(row));
  group('unclassified', 'Not classified', [...analysis.uncovered, ...analysis.unverified.map((f) => `Unverified: ${f.statement}`)].map((s) => make('p', s, 'small')));
  const source = make('div', original);
  source.id = 'original';
  group('source', 'Original request', [source], false);
  $('analysis').replaceChildren(...parts.map((p) => p.box));
  $('status').textContent = `${analysis.readiness.status}.`;
  return parts;
}
