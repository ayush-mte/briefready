import { rulesOnly, fromModel, requestProposals } from './pipeline.js';
import { buildChecklist, isConfirmed, readiness } from './brief.js';
import { buildQuestions, MAX_QUESTIONS } from './questions.js';
import { internalDocument, clientDocument } from './documents.js';
import { findConflicts, applyConflicts, openConflicts, chooseSide, inOpenConflict } from './conflicts.js';
import { download, fillPrintArea } from './export.js';
import { CATEGORIES, CONTEXT, isPickedUp } from './words.js';
import { findFlags } from './flags.js';
import { SAMPLES } from './samples.js';

const MAX_LENGTH = 10000;
const LABELS = { confirmed: 'Confirmed', user: 'Confirmed by you', unclear: 'Unclear', review: 'Needs review', superseded: 'Set aside by you' };
const $ = (id) => document.getElementById(id);

let original = '';
let items = [];
let conflicts = [];
let flags = [];
let edited = false; // true once the user has changed anything

// Creates an element. textContent means pasted text is never run as HTML.
function make(tag, text, className) {
  const element = document.createElement(tag);
  if (text !== undefined) element.textContent = text;
  if (className) element.className = className;
  return element;
}

// The original is cut wherever a quote or a flagged word starts or ends.
function renderOriginal() {
  const box = $('original');
  box.replaceChildren();
  const quoted = items.filter((item) => item.start >= 0);
  const cuts = [...new Set([0, original.length, ...[...quoted, ...flags].flatMap((x) => [x.start, x.end])])]
    .sort((a, b) => a - b);
  const covers = (x, from, to) => x.start <= from && x.end >= to;
  cuts.slice(0, -1).forEach((from, index) => {
    const to = cuts[index + 1];
    const text = original.slice(from, to);
    const here = quoted.filter((item) => covers(item, from, to));
    const status = ['review', 'unclear', 'user', 'confirmed', 'superseded'].find((s) => here.some((i) => i.status === s));
    const flagged = flags.some((flag) => covers(flag, from, to));
    if (status || flagged) box.append(make('mark', text, [status, flagged && 'flag'].filter(Boolean).join(' ')));
    else box.append(text);
    // Label a highlight where it ends, so colour is not the only signal.
    if (status && !quoted.some((item) => item.start < to && item.end > to)) {
      box.append(make('span', `[${LABELS[status]}]`, 'tag'));
    }
  });
}

function renderFlags() {
  const unique = [...new Map(flags.map((f) => [f.word.toLowerCase(), f])).values()];
  $('flag-section').hidden = !unique.length;
  $('flags').replaceChildren(...unique.map((flag) => {
    const row = make('li', undefined, 'card');
    row.append(make('strong', `"${flag.word}"`), make('span', ` ${flag.kind}`, 'note'), make('div', flag.question));
    const button = make('button', 'Copy question');
    button.type = 'button';
    button.addEventListener('click', async () => {
      try {
        await navigator.clipboard.writeText(`You wrote "${flag.word}". ${flag.question}`);
        button.textContent = 'Copied';
      } catch {
        button.textContent = 'Could not copy';
      }
    });
    row.append(button);
    return row;
  }));
}

function renderCard(item) {
  const card = make('div', undefined, 'card');
  const invented = item.start === -1;
  card.append(make('strong', LABELS[item.status]));
  if (invented) card.append(make('div', 'Model suggestion. These are not the client\'s words:', 'note'));
  card.append(make('blockquote', item.quote));
  if (item.who) card.append(make('div', `Responsible: ${item.who}${item.due ? `, ${item.due}` : ''}`, 'note'));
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
    const conflicted = inOpenConflict(item, conflicts);
    toggle.disabled = !confirmed && (!item.category || conflicted);
    if (conflicted) card.append(make('div', 'Choose between the two statements under Possible conflicts first.', 'note'));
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
  renderConflicts();
}

function renderConflicts() {
  $('conflict-section').hidden = !openConflicts(conflicts).length;
  $('conflicts').replaceChildren(...conflicts.map((c, index) => {
    if (c.resolved) return null;
    const same = c.a.start === c.b.start;
    const box = make('li', undefined, 'card');
    box.append(make('p', same ? `This sentence gives two answers about ${c.label}. Which applies?`
      : `Which applies for ${c.label}?`, 'conflict-question'));
    const pair = make('div', undefined, 'pair');
    for (const [side, name] of same ? [['a', 'I have checked this']] : [['a', 'Use the first'], ['b', 'Use the second']]) {
      const column = make('div');
      const button = make('button', name);
      button.type = 'button';
      button.addEventListener('click', () => change(() => { items = chooseSide(items, conflicts, index, side); }, true));
      column.append(make('blockquote', c[side].quote), button);
      pair.append(column);
    }
    box.append(pair);
    return box;
  }).filter(Boolean));
}

// Only the user can confirm in rules-only mode.
const pickedUp = () => items.filter((item) => isPickedUp(item) && item.category && !inOpenConflict(item, conflicts));

function render() {
  const count = pickedUp().length;
  $('confirm-picked').hidden = !count;
  $('confirm-picked').textContent = `I have read them: confirm all ${count} picked-up points`;
  renderOriginal();
  renderFlags();
  renderItems();
  renderSummary();
}

const briefText = () => internalDocument(items, openConflicts(conflicts));
const questionsText = () => clientDocument(items, openConflicts(conflicts));

// True if the user has typed in either document.
function hasTypedEdits() {
  return $('brief').value !== briefText() || $('questions').value !== questionsText();
}

function fillText() {
  $('brief').value = briefText();
  $('questions').value = questionsText();
  const extra = buildQuestions(items, openConflicts(conflicts)).length - MAX_QUESTIONS;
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
  conflicts = findConflicts(original);
  flags = findFlags(original);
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
$('confirm-picked').addEventListener('click', () => change(() => {
  for (const item of pickedUp()) item.status = 'user';
}));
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
