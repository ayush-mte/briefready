import { analyse } from './rules.js';
import { buildBrief, buildChecklist, isConfirmed } from './brief.js';
import { buildQuestions, questionText, MAX_QUESTIONS } from './questions.js';
import { CATEGORIES } from './words.js';
import { SAMPLES } from './samples.js';

const MAX_LENGTH = 10000;
const LABELS = { confirmed: 'Confirmed', user: 'Confirmed by you', unclear: 'Unclear', review: 'Needs review' };
const $ = (id) => document.getElementById(id);

let original = '';
let items = [];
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
  for (const item of items) {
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
  card.append(make('strong', LABELS[item.status]), make('blockquote', item.quote));
  if (item.reasons.length) card.append(make('div', item.reasons.join('. '), 'note'));

  const label = make('label', 'Category');
  const select = make('select');
  if (!item.category) select.add(new Option('Choose a category', ''));
  for (const [key, name] of CATEGORIES) select.add(new Option(name, key));
  select.value = item.category || '';
  select.disabled = item.locked;
  select.addEventListener('change', () => change(() => { item.category = select.value || null; }));
  label.append(select);
  card.append(label);

  if (!item.locked) {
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
  const groups = [...CATEGORIES, [null, 'General (no category yet)']];
  for (const [key, name] of groups) {
    const list = items.filter((item) => item.category === key);
    if (!list.length && !key) continue;
    box.append(make('h3', name));
    if (!list.length) box.append(make('p', 'Missing: To be confirmed', 'note'));
    else box.append(...list.map(renderCard));
  }
  const count = items.filter(isConfirmed).length;
  $('status').textContent = `${count} confirmed, ${items.length - count} to check.`;
}

function renderChecklist() {
  $('checklist').replaceChildren(...buildChecklist(items).map((row) => make('li', `${row.name}: ${row.state}`)));
}

function render() {
  renderOriginal();
  renderItems();
  renderChecklist();
}

// True if the user has typed in the brief or the questions.
function hasTypedEdits() {
  return $('brief').value !== buildBrief(items) || $('questions').value !== questionText(items);
}

function fillText() {
  $('brief').value = buildBrief(items);
  $('questions').value = questionText(items);
  $('questions').placeholder = 'No questions from the rules. Still check the items yourself.';
  const extra = buildQuestions(items).length - MAX_QUESTIONS;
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

function review() {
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

  original = text;
  items = analyse(original);
  edited = false;
  render();
  fillText();
  $('results').hidden = false;
  $('stale').hidden = true;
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
$('message').addEventListener('input', () => {
  $('stale').hidden = $('results').hidden || $('message').value === original;
});
