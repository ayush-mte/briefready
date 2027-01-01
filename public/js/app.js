import { rulesOnly, requestProposals } from './pipeline.js';
import { analyseHybrid, normalise, reviewCount } from './hybrid.js';
import { readiness } from './brief.js';
import { MAX_QUESTIONS } from './questions.js';
import { internalDocument, clientDocument, questionList } from './documents.js';
import { codeRisks } from './advice.js';
import { findConflicts, applyConflicts, openConflicts, chooseSide } from './conflicts.js';
import { topicQuestions } from './topics.js';
import { download, fillPrintArea } from './export.js';
import { findFlags } from './flags.js';
import { SAMPLES } from './samples.js';
import { $, make, button, copy } from './dom.js';
import { renderQuestions, renderBrief, renderAnalysis, groupByQuote, resetViews } from './views.js';
import { buildTree, startTree, jump } from './tree.js';
import { readiness as assess, clientQuestions, clientMessage, internalBrief } from './engine.js';
import { renderEngine } from './engine-view.js';

const MAX_LENGTH = 10000;

let original = '';
let items = [];
let conflicts = [];
let flags = [];
let smart = null; // schema 2 analysis from the model
let advice = null; // model questions, risks and ideas; null for an automatic draft
let edited = false; // true once the user has changed anything
let shown = false; // true once there are results on screen
let aiError = ''; // why the last AI attempt failed
let analysisNodes = [];
let briefNodes = [];

// The original is cut wherever a quote or a flagged word starts or ends.
function originalView() {
  const box = make('div');
  box.id = 'original';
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
  });
  return box;
}

const missing = () => topicQuestions(items, openConflicts(conflicts));
const risks = () => [...codeRisks(original), ...(advice?.risks || [])];
const questions = () => smart ? clientQuestions(smart) : questionList(items, openConflicts(conflicts), advice);
// Without the model, both documents say they are incomplete, so a copy cannot pass as an AI analysis.
const extras = () => ({ original, advice, rulesOnly: advice === null });
const briefText = () => smart ? internalBrief(smart) : internalDocument(items, openConflicts(conflicts), extras());
const messageText = () => smart ? clientMessage(smart) : clientDocument(items, openConflicts(conflicts), extras());

const smartChange = (action) => change(() => { action(); smart.readiness = assess(smart); });
const smartActions = {
  confirm: (f) => smartChange(() => { f.kind = 'confirmed'; f.note = 'confirmed by you'; }),
  remove: (f) => smartChange(() => { smart.findings = smart.findings.filter((x) => x !== f); }),
};

const actions = {
  setCategory: (item, category) => change(() => { item.category = category; }),
  toggle: (item) => change(() => { item.status = ['confirmed', 'user'].includes(item.status) ? 'unclear' : 'user'; }),
  remove: (item) => change(() => { items = items.filter((i) => i !== item); }),
  choose: (index, side) => change(() => { items = chooseSide(items, conflicts, index, side); }),
};

function updateTree() {
  buildTree([
    { id: 'input', label: 'Project request' },
    { id: 'questions-section', label: 'Client questions' },
    { id: 'brief-section', label: 'Internal brief', children: briefNodes.map((s) => ({ id: s.id, label: s.title })) },
    { id: 'analysis-section', label: 'Detailed analysis', children: analysisNodes.flatMap((part) => [
      { id: part.id, label: part.label, children: part.children }]) },
  ]);
}

function render() {
  if (smart) { analysisNodes = renderEngine(smart, original, smartActions); return; }
  analysisNodes = renderAnalysis({ items, conflicts, flags, missing: missing(), risks: risks(),
    readiness: readiness(items), original: originalView() }, actions);
}

// Fills both documents and the two views made from them.
function fillDocuments() {
  $('questions').value = messageText();
  $('brief').value = briefText();
  renderQuestions(questions().slice(0, MAX_QUESTIONS));
  briefNodes = renderBrief($('brief').value);
  const extra = questions().length - MAX_QUESTIONS;
  $('more').textContent = extra > 0 ? `${extra} lower-priority question(s) not listed.` : '';
}

const hasTypedEdits = () => shown && ($('brief').value !== briefText() || $('questions').value !== messageText());

// Every move or delete goes through here so the whole page stays in step.
function change(action) {
  if (hasTypedEdits() && !confirm('This rebuilds the brief and message and removes your typed edits. Continue?')) {
    render();
    updateTree();
    return;
  }
  action();
  edited = true;
  const at = scrollY;
  render();
  fillDocuments();
  updateTree();
  $('status').focus({ preventScroll: true });
  scrollTo(0, at);
}

// merged: the combined analysis, or null for the basic word-rule draft.
function show(text, merged) {
  original = text;
  smart = merged;
  advice = null;
  items = smart ? [] : rulesOnly(original);
  conflicts = smart ? [] : findConflicts(original);
  flags = smart ? [] : findFlags(original);
  applyConflicts(items, conflicts);
  edited = false;
  resetViews();
  render();
  fillDocuments();
  shown = true;
  $('draft-note').textContent = `Rules only: ${aiError || 'the AI analysis did not run.'} This draft is incomplete. Check every item before you send it.`;
  $('draft-note').hidden = Boolean(smart);
  $('ai-note').hidden = !smart;
  $('results').hidden = false;
  $('tree').hidden = false;
  $('shell').classList.add('with-tree');
  updateTree();
  $('stale').hidden = normalise($('message').value) === original;
}

function showError(message, offerDraft = false) {
  $('error-text').textContent = message;
  $('retry').hidden = false;
  $('use-draft').hidden = !offerDraft;
  $('error').hidden = false;
}

async function analyse() {
  if ($('analyse').disabled) return;
  const text = $('message').value;
  $('error').hidden = true;
  if (!text.trim()) {
    showError('Paste the client\'s message first, or choose a sample.');
    $('retry').hidden = true;
    return;
  }
  if (text.length > MAX_LENGTH) {
    showError(`The message is too long. The limit is ${MAX_LENGTH.toLocaleString('en-IN')} characters.`);
    $('retry').hidden = true;
    return;
  }
  if ((edited || hasTypedEdits()) && !confirm('Analysing again replaces your edits. Continue?')) return;

  const control = $('analyse');
  control.disabled = true;
  control.textContent = 'Analysing...';
  let result = null;
  try {
    result = await analyseHybrid(text, { requestAI: requestProposals });
  } catch (error) {
    console.error(error);
  }
  control.disabled = false;
  control.textContent = 'Analyse project';

  if (!result || result.mode === 'failed') {
    showError(`The analysis could not be completed. ${result?.errors.ai ?? ''}${shown ? ' Your previous results are still shown.' : ''}`);
    return;
  }
  aiError = result.errors.ai ?? '';
  // Error text only, never the client's message.
  if (result.errors.rules || result.errors.merge) console.error('Degraded analysis', result.errors);
  try {
    if (result.mode === 'rules-only') {
      // A weaker draft must not replace a good AI analysis that is already on screen.
      if (shown && smart) {
        showError(`The AI analysis could not be completed. ${result.errors.ai} Your previous results are still shown.`, true);
        return;
      }
      show(result.text, null);
      showError(`The AI analysis could not be completed. ${result.errors.ai} A basic word-rule draft is shown below.`);
    } else {
      show(result.text, result.analysis);
      const review = reviewCount(result.analysis);
      $('ai-note').textContent = result.mode === 'hybrid'
        ? `AI + rules: both contributed to this analysis.${review ? ` ${review} item(s) need your review.` : ''} Check it before you send anything.`
        : `AI only: ${result.analysis.sources[0]} This is a limited analysis. Check it carefully before you send anything.`;
    }
  } catch (error) {
    console.error(error);
    showError('Something went wrong while showing this analysis.', !shown);
    return;
  }
  jump('questions-section');
}

function analysisText() {
  if (smart) return '';
  const groups = groupByQuote(items, conflicts);
  const block = (title, lines) => (lines.length ? ['', title, ...lines] : []);
  const rows = (bucket) => groups.filter((g) => g.bucket === bucket).map((g) => `${g.status}: ${g.quote}`);
  return [
    ...block('PAY ATTENTION', [...openConflicts(conflicts).map((c) => `Contradiction: ${c.a.quote} / ${c.b.quote}`),
      ...missing().map((m) => `Missing: ${m.gap}`), ...rows('attention'), ...risks()]),
    ...block('ALREADY COVERED', rows('covered')),
    ...block('OTHER OBSERVATIONS', rows('other')),
  ].join('\n');
}

function onInput() {
  const length = $('message').value.length;
  $('count').textContent = `${length.toLocaleString('en-IN')} / ${MAX_LENGTH.toLocaleString('en-IN')}`;
  $('stale').hidden = !shown || normalise($('message').value) === original;
}

for (const [name, text] of Object.entries(SAMPLES)) {
  $('samples').append(button(name, () => { $('message').value = text; onInput(); }));
}
$('message').addEventListener('input', onInput);
$('message').addEventListener('keydown', (event) => { if (event.key === 'Enter' && (event.ctrlKey || event.metaKey)) analyse(); });
$('analyse').addEventListener('click', analyse);
$('retry').addEventListener('click', analyse);
$('reanalyse').addEventListener('click', analyse);
$('use-draft').addEventListener('click', () => {
  if ((edited || hasTypedEdits()) && !confirm('This replaces your edits. Continue?')) return;
  $('error').hidden = true; show(normalise($('message').value), null);
  jump('questions-section');
});
$('clear').addEventListener('click', () => { $('message').value = ''; $('error').hidden = true; onInput(); $('message').focus(); });

$('brief').addEventListener('input', () => { briefNodes = renderBrief($('brief').value); updateTree(); });
$('copy-all').addEventListener('click', () => copy(questions().slice(0, MAX_QUESTIONS).map((q, i) => `${i + 1}. ${q.text}`).join('\n\n'), 'Questions copied'));
$('copy-questions').addEventListener('click', () => copy($('questions').value, 'Client message copied'));
$('copy-brief').addEventListener('click', () => copy($('brief').value, 'Brief copied'));
$('copy-analysis').addEventListener('click', () => copy(`${$('brief').value}\n${analysisText()}\n\nCLIENT MESSAGE\n${$('questions').value}`, 'Full analysis copied'));
for (const [boxId, name, style] of [['brief', 'brief', 'internal'], ['questions', 'questions', 'client']]) {
  $(`save-${name}`).addEventListener('click', () => download(`briefready-${name}.txt`, $(boxId).value));
  $(`print-${name}`).addEventListener('click', () => {
    fillPrintArea($('print-area'), $(boxId).value, style);
    window.print();
  });
}
startTree();
