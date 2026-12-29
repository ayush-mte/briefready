import { rulesOnly, fromModel, requestProposals } from './pipeline.js';
import { buildChecklist, isConfirmed, readiness } from './brief.js';
import { buildQuestions, MAX_QUESTIONS } from './questions.js';
import { internalDocument, clientDocument } from './documents.js';
import { findConflicts, applyConflicts, openConflicts } from './conflicts.js';
import { download, fillPrintArea } from './export.js';
import { CATEGORIES, CONTEXT } from './words.js';
import { SAMPLES } from './samples.js';

const MAX_LENGTH = 10000;
const LABELS = { confirmed: 'Confirmed', user: 'Confirmed by you', unclear: 'Unclear', review: 'Needs review' };
const $ = (id) => document.getElementById(id);

let original = '';
let items = [];
let conflicts = [];
let edited = false; // true once the user has changed anything

// Creates an element. textContent means pasted text is never run as HTML.
function make(tag, text, className) {
  const element = document.createElement(tag);
  if (text !== undefined) element.textContent = text;
  if (className) element.className = className;
  return element;
}

function renderOriginal() {
  const box = $('original');
  box.replaceChildren();
  const spans = new Map();
  for (const item of items.filter((i) => i.start >= 0)) {
    const list = spans.get(item.start) || [];
    spans.set(item.start, [...list, item]);
  }
  let position = 0;
  for (const [start, list] of [...spans].sort((a, b) => a[0] - b[0])) {
    const status = ['review', 'unclear', 'user', 'confirmed'].find((s) => list.some((i) => i.status === s));
    box.append(original.slice(position, start));
    box.append(make('mark', original.slice(start, list[0].end), status));
    box.append(make('span', `[${LABELS[status]}]`, 'tag'));
    position = list[0].end;
  }
  box.append(original.slice(position));
}

function renderCard(item) {
  const card = make('div', undefined, 'card');
  const invented = item.start === -1;
  card.append(make('strong', LABELS[item.status]));
  if (invented) card.append(make('div', 'Model suggestion. These are not the client\'s words:', 'note'));
  card.append(make('blockquote', item.quote));
  if (item.tags?.length) card.append(make('div', `Held: ${item.tags.join(', ')}`, 'held'));
  if (item.value && item.value !== item.quote) card.append(make('div', `Model read this as: ${item.value}`, 'note'));
  if (item.reasons.length) card.append(make('div', item.reasons.join('. '), 'note'));

  const label = make('label', 'Category');
  const select = make('select');
  if (!item.category) select.add(new Option('Choose a category', ''));
  for (const [key, name] of [...CATEGORIES, CONTEXT]) select.add(new Option(name, key));
  select.value = item.category || '';
  select.disabled = item.locked;
  select.addEventListener('change', () => change(() => { item.category = select.value || null; }));
  label.append(select);
  card.append(label);

  if (!item.locked && !invented) {
    const confirmed = isConfirmed(item);
    const toggle = make('button', confirmed ? 'Move to Unclear' : 'Mark as confirmed');
    toggle.type = 'button';
    toggle.disabled = !confirmed && !item.category;
    toggle.addEventListener('click', () => change(() => { item.status = confirmed ? 'unclear' : 'user'; }));
    card.append(toggle);
  }
  const remove = make('button', 'Delete');
  remove.type = 'button';
  remove.addEventListener('click', () => change(() => { items = items.filter((i) => i !== item); }));
  card.append(remove);
  return card;
}

function renderItems() {
  const box = $('items');
  box.replaceChildren();
  const groups = [...CATEGORIES, CONTEXT, [null, 'General (no category yet)']];
  for (const [key, name] of groups) {
    const list = items.filter((item) => item.category === key);
    if (!list.length && (!key || key === CONTEXT[0])) continue;
    box.append(make('h3', name));
    if (!list.length) box.append(make('p', 'Missing: To be confirmed', 'note'));
    else box.append(...list.map(renderCard));
  }
  const count = items.filter(isConfirmed).length;
  $('status').textContent = `${count} confirmed, ${items.length - count} to check.`;
}

function renderSummary() {
  $('readiness').textContent = `${readiness(items)}.`;
  $('checklist').replaceChildren(...buildChecklist(items).map((row) => make('li', `${row.name}: ${row.state}`)));
  const open = openConflicts(items, conflicts);
  $('conflict-section').hidden = !open.length;
  $('conflicts').replaceChildren(...open.map((c) => make('li', `${c.label}: "${c.quoteA}" and "${c.quoteB}"`)));
}

function render() {
  renderOriginal();
  renderItems();
  renderSummary();
}

const briefText = () => internalDocument(items, openConflicts(items, conflicts));
const questionsText = () => clientDocument(items, openConflicts(items, conflicts));

// True if the user has typed in either document.
function hasTypedEdits() {
  return $('brief').value !== briefText() || $('questions').value !== questionsText();
}

function fillText() {
  $('brief').value = briefText();
  $('questions').value = questionsText();
  const extra = buildQuestions(items, openConflicts(items, conflicts)).length - MAX_QUESTIONS;
  $('more').textContent = extra > 0 ? `${extra} lower-priority question(s) not listed.` : '';
  $('copied').textContent = '';
  $('copied-questions').textContent = '';
}

// Every move or delete goes through here so the screen and brief stay in step.
function change(action) {
  if (hasTypedEdits() && !confirm('This rebuilds the brief and questions and removes your typed edits. Continue?')) {
    render();
    return;
  }
  action();
  edited = true;
  render();
  fillText();
  $('status').focus(); // keeps keyboard users in the review list
}

async function review() {
  const text = $('message').value;
  $('error').textContent = '';
  if (!text.trim()) {
    $('error').textContent = 'Paste a message first, or choose a sample.';
    return;
  }
  if (text.length > MAX_LENGTH) {
    $('error').textContent = `The message is too long (limit ${MAX_LENGTH} characters).`;
    return;
  }
  const typed = !$('results').hidden && hasTypedEdits();
  if ((edited || typed) && !confirm('Reviewing again replaces your edits. Continue?')) return;

  const button = $('analyse');
  button.disabled = true;
  button.textContent = 'Reviewing...';
  let proposals = null;
  try {
    proposals = (await requestProposals(text)).items;
  } catch (error) {
    $('error').textContent = `${error.message} Showing rules-only results instead.`;
  }
  button.disabled = false;
  button.textContent = 'Review request';

  original = text;
  $('rules-only').hidden = proposals !== null;
  items = proposals ? fromModel(original, proposals) : rulesOnly(original);
  conflicts = findConflicts(items);
  applyConflicts(items, conflicts);
  edited = false;
  render();
  fillText();
  $('results').hidden = false;
  $('stale').hidden = $('message').value === original;
}

async function copyFrom(boxId, messageId) {
  try {
    await navigator.clipboard.writeText($(boxId).value);
    $(messageId).textContent = 'Copied.';
  } catch {
    $(boxId).select();
    $(messageId).textContent = 'Could not copy. The text is selected, so copy it yourself.';
  }
}

for (const [name, text] of Object.entries(SAMPLES)) {
  const button = make('button', name);
  button.type = 'button';
  button.addEventListener('click', () => {
    $('message').value = text;
    $('message').dispatchEvent(new Event('input'));
  });
  $('samples').append(button);
}
$('analyse').addEventListener('click', review);
$('copy-brief').addEventListener('click', () => copyFrom('brief', 'copied'));
$('copy-questions').addEventListener('click', () => copyFrom('questions', 'copied-questions'));
for (const [boxId, name, style] of [['brief', 'brief', 'internal'], ['questions', 'questions', 'client']]) {
  $(`save-${name}`).addEventListener('click', () => download(`briefready-${name}.md`, $(boxId).value));
  $(`print-${name}`).addEventListener('click', () => {
    fillPrintArea($('print-area'), $(boxId).value, style);
    window.print();
  });
}
$('message').addEventListener('input', () => {
  $('stale').hidden = $('results').hidden || $('message').value === original;
});
