// Turns the analysis data into the three result sections. No analysis happens here.
import { $, make, button, copy } from './dom.js';
import { CATEGORIES, CONTEXT, EXTRA } from './words.js';
import { isConfirmed } from './brief.js';
import { inOpenConflict } from './conflicts.js';

const AREAS = [...CATEGORIES, CONTEXT, ...EXTRA];
const areaName = (key) => AREAS.find(([k]) => k === key)?.[1] ?? 'Not categorised';
const slug = (text) => text.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
const sentenceCase = (text) => text.charAt(0) + text.slice(1).toLowerCase();

// Remembers which groups are open, so a rebuild does not fold them again.
const openState = new Map();
export function fold(id, className, title, count, openByDefault) {
  const box = make('details', undefined, className);
  box.id = id;
  box.open = openState.get(id) ?? openByDefault;
  box.addEventListener('toggle', () => openState.set(id, box.open));
  const summary = make('summary', title);
  if (count !== undefined) summary.append(make('span', String(count), 'count'));
  box.append(summary);
  return box;
}

const GROUP_TITLES = { Critical: 'Decide before quoting', Important: 'Confirm before building', Optional: 'Can wait until later' };

export function renderQuestions(questions) {
  const box = $('question-list');
  box.replaceChildren();
  if (!questions.length) box.append(make('p', 'No questions. Ask the client to confirm your understanding.'));
  let group = null;
  questions.forEach((q, index) => {
    if (q.priority !== group) {
      group = q.priority;
      box.append(make('h3', GROUP_TITLES[group] ?? group));
    }
    const row = make('div', undefined, 'q');
    const body = make('div');
    // Quoted wording is context; the last line is the question itself.
    const lines = q.text.split('\n');
    if (lines.length > 1) body.append(make('p', lines.slice(0, -1).join('\n'), 'context'));
    body.append(make('p', lines.at(-1)));
    if (q.why) body.append(make('p', `Why it matters: ${q.why}`, 'context'));
    if (q.choices?.length) body.append(make('p', `Choices: ${q.choices.join(' / ')}`, 'context'));
    const action = button('Copy', () => copy(q.text, `Question ${index + 1} copied`));
    action.setAttribute('aria-label', `Copy question ${index + 1}`);
    row.append(make('span', String(index + 1), 'q-num'), body, action);
    box.append(row);
  });
}

// Splits the brief text at its capital-letter headings, so edits show up here too.
export function briefSections(text) {
  const sections = [];
  for (const line of text.split('\n')) {
    if (line.startsWith('YOUR PROJECT NOTES')) continue;
    if (/^[A-Z][A-Z ,']{3,}$/.test(line)) sections.push({ title: sentenceCase(line), lines: [] });
    else if (line.trim()) {
      if (!sections.length) sections.push({ title: 'Notes', lines: [] });
      sections.at(-1).lines.push(line);
    }
  }
  return sections.filter((s) => s.lines.length).map((s) => ({ ...s, id: `brief-${slug(s.title)}` }));
}

const OPEN_BY_DEFAULT = new Set(['Readiness', 'Overview', 'Missing specifications']);

// "Area: first. Second" is shown as an area with one point per line.
function briefLine(title, line) {
  const match = title === 'Confirmed' && line.match(/^([^:]{3,40}): (.+)$/);
  if (!match) return make('li', line);
  const item = make('li');
  const points = make('ul');
  points.append(...match[2].split(/\. (?=[A-Z])/).map((point) => make('li', point)));
  item.append(make('strong', match[1]), points);
  return item;
}

export function renderBrief(text) {
  const sections = briefSections(text);
  $('brief-view').replaceChildren(...sections.map((s) => {
    const box = fold(s.id, 'group', s.title, s.lines.length, OPEN_BY_DEFAULT.has(s.title));
    const list = make('ul', undefined, 'doc-lines');
    list.append(...s.lines.map((line) => briefLine(s.title, line)));
    box.append(list);
    return box;
  }));
  return sections;
}

// One status word per item, from the values the analysis already provides.
export function statusOf(item, conflicts) {
  if (item.start === -1) return 'Suggestion';
  if (item.status === 'superseded') return 'Set aside';
  if (inOpenConflict(item, conflicts)) return 'Contradiction';
  if (item.status === 'review') return 'Needs review';
  if (item.labels?.includes('Undecided')) return 'Undecided';
  if (item.status === 'unclear') return 'Unclear';
  if (item.category === 'outOfScope') return 'Excluded';
  return item.labels?.[0] ?? (item.status === 'user' ? 'Confirmed by you' : 'Confirmed');
}

const RANK = ['Contradiction', 'Needs review', 'Suggestion', 'Undecided', 'Unclear'];
const COVERED = ['Confirmed', 'Confirmed by you'];
const statusClass = (status) => `status s-${slug(status).replace('needs-review', 'review').replace('confirmed-by-you', 'confirmed')}`;

// The same words filed under two areas appear once; the most doubtful status wins.
export function groupByQuote(items, conflicts) {
  const map = new Map();
  for (const item of items) {
    const key = `${item.start}|${item.quote}`;
    if (!map.has(key)) map.set(key, []);
    map.get(key).push(item);
  }
  return [...map.values()].map((same) => {
    same.sort((a, b) => AREAS.findIndex(([k]) => k === a.category) - AREAS.findIndex(([k]) => k === b.category));
    const statuses = same.map((i) => statusOf(i, conflicts));
    const status = RANK.find((r) => statuses.includes(r)) ?? statuses[0];
    const bucket = RANK.includes(status) ? 'attention' : COVERED.includes(status) ? 'covered' : 'other';
    return { items: same, status, bucket, quote: same[0].quote, category: same[0].category };
  });
}

function controls(item, conflicts, actions) {
  const box = make('div', undefined, 'item');
  const facts = [`Area: ${areaName(item.category)}`, item.labels?.length && `Wording: ${item.labels.join(', ').toLowerCase()}`,
    item.who && `Responsible: ${item.who}${item.due ? `, ${item.due}` : ''}`].filter(Boolean);
  box.append(make('p', facts.join(' · ')));
  if (item.start === -1) box.append(make('p', 'This is a suggestion. These are not the client\'s words.'));
  if (item.value && item.value !== item.quote) box.append(make('p', `Read as: ${item.value}`));
  if (item.reasons.length) box.append(make('p', `Why: ${item.reasons.join('. ')}`));
  if (item.locked) return box;

  const select = make('select');
  select.setAttribute('aria-label', 'Area');
  if (!item.category) select.add(new Option('Choose an area', ''));
  for (const [key, name] of AREAS) select.add(new Option(name, key));
  select.value = item.category || '';
  select.addEventListener('change', () => actions.setCategory(item, select.value || null));
  box.append(select);
  if (item.start !== -1) {
    const confirmed = isConfirmed(item);
    const toggle = button(confirmed ? 'Move to unclear' : 'Mark as confirmed', () => actions.toggle(item));
    toggle.disabled = !confirmed && (!item.category || inOpenConflict(item, conflicts));
    box.append(toggle);
  }
  box.append(button('Delete', () => actions.remove(item), 'link'));
  return box;
}

function row(group, conflicts, actions) {
  const box = fold(`row-${group.items[0].start}-${group.items[0].id}`, 'row', '', undefined, false);
  const summary = box.querySelector('summary');
  const text = make('span', group.quote, 'text');
  text.append(make('span', group.items.map((i) => areaName(i.category)).join(', '), 'also'));
  summary.replaceChildren(make('span', group.status, statusClass(group.status)), text);
  const evidence = make('div', undefined, 'evidence');
  evidence.append(...group.items.map((item) => controls(item, conflicts, actions)));
  box.append(evidence);
  return box;
}

function plainRow(status, text, note) {
  const line = make('p', undefined, 'plain');
  const body = make('span', text, 'text');
  if (note) body.append(make('span', note, 'also'));
  line.append(make('span', status, statusClass(status)), body);
  return line;
}

function sub(id, title, rows, open = true) {
  const box = fold(id, 'group', title, rows.length, open);
  box.append(...rows);
  return box;
}

function conflictRow(conflict, index, actions) {
  const same = conflict.a.start === conflict.b.start;
  const box = make('div', undefined, 'conflict');
  box.append(make('strong', same ? `Two answers about ${conflict.label}` : `Which applies for ${conflict.label}?`));
  const pair = make('div', undefined, 'pair');
  for (const [side, name] of same ? [['a', 'I have checked this']] : [['a', 'Use the first'], ['b', 'Use the second']]) {
    const column = make('div');
    column.append(make('blockquote', conflict[side].quote), button(name, () => actions.choose(index, side)));
    pair.append(column);
  }
  box.append(pair);
  return box;
}

// data: { items, conflicts, flags, missing, risks, readiness, original }
export function renderAnalysis(data, actions) {
  const { items, conflicts, flags, missing, risks, readiness, original } = data;
  const groups = groupByQuote(items, conflicts);
  const rows = (bucket) => groups.filter((g) => g.bucket === bucket).map((g) => row(g, conflicts, actions));
  const parts = [];
  const part = (id, title, children) => {
    const kept = children.filter(Boolean);
    if (!kept.length) return;
    const box = fold(id, 'part', title, undefined, true);
    box.append(...kept);
    parts.push({ id, title, box });
  };
  const some = (id, title, list, open) => (list.length ? sub(id, title, list, open) : null);

  const open = conflicts.map((c, i) => (c.resolved ? null : conflictRow(c, i, actions))).filter(Boolean);
  const words = [...new Map(flags.map((f) => [f.word.toLowerCase(), f])).values()].map((flag) => {
    const line = plainRow('Unclear', `"${flag.word}": ${flag.question}`);
    line.querySelector('.text').append(button('Copy', () => copy(`You wrote "${flag.word}". ${flag.question}`), 'link'));
    return line;
  });
  part('attention', 'Pay attention', [
    some('attention-conflicts', 'Contradictions', open),
    some('attention-missing', 'Unanswered and missing', missing.map((m) => plainRow('Open', m.gap, m.priority))),
    some('attention-statements', 'Unclear or undecided statements', rows('attention')),
    some('attention-words', 'Words to clarify', words, false),
    some('attention-risks', 'Risks and dependencies', risks.map((r) => make('p', r, 'small')), false),
  ]);
  part('covered', 'Already covered', rows('covered'));
  part('other', 'Other observations', rows('other'));
  if (original) {
    const source = fold('source', 'part', 'Original request', undefined, false);
    source.append(original);
    parts.push({ id: 'source', title: 'Original request', box: source });
  }
  $('analysis').replaceChildren(...parts.map((p) => p.box));
  $('status').textContent = `${readiness}.`;

  return parts.map((p) => ({ id: p.id, label: p.title,
    children: [...p.box.querySelectorAll(':scope > .group')].map((g) => ({ id: g.id, label: g.firstChild.firstChild.textContent })) }));
}

export const resetViews = () => openState.clear();
