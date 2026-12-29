// The support check. Code, not the model, decides what may be Confirmed.
// 1 evidence exists, 2 evidence supports the claim, 3 specific enough, 4 eligible.
import { readSentences } from './rules.js';
import * as W from './words.js';
import { responsibility } from './who.js';
import { labelsFor } from './labels.js';

const all = (pattern) => new RegExp(pattern.source, `${pattern.flags.replace('g', '')}g`);

// Check 3, run on the whole sentence. Each problem has a short tag and a detail.
export function sentenceProblems(raw, category, heading) {
  const sentence = W.settled(raw);
  const problems = [];
  for (const match of sentence.matchAll(all(W.VAGUE))) problems.push({ tag: 'vague', detail: `Vague word: "${match[0]}"` });
  const find = (pattern, tag, label) => {
    const match = sentence.match(pattern);
    if (match) problems.push({ tag, detail: `${label}: "${match[0].trim()}"` });
  };
  for (const [pattern] of W.HINGLISH) find(pattern, 'vague', 'Unclear Hinglish word');
  find(W.NOT_ENGLISH, 'not English', 'Hindi or Hinglish wording, please read it yourself');
  find(W.PAST, 'about the past', 'May describe something old');
  find(W.ALREADY, 'may already exist', 'Check if it is your work');
  find(W.OTHERS, 'about someone else', 'Check what you are asked to build');
  find(W.DISLIKE, 'a dislike', 'Check what should be left out');
  if (heading === 'unknown') problems.push({ tag: 'unclear heading', detail: 'Check the heading above this list' });
  if (sentence.includes('?')) problems.push({ tag: 'question', detail: 'It is a question' });

  // "must not access" is a definite restriction, not an open point.
  const text = sentence.replace(W.LIMITS, '').replace(/\b(?:must|should) (?:not|never) (?=access|view|see|share|edit|delete)/gi, '');
  const expected = category === 'outOfScope' && !/\bbut\b/i.test(text)
    && (heading === 'outOfScope' || W.CLEAR_EXCLUSION.test(text));
  if (W.NEGATION.test(text) && !expected) {
    problems.push({ tag: 'negated', detail: 'Contains "no" or "not": check what is included' });
  }
  return problems;
}

// Only ", and <new subject>" starts an independent clause. "but" and "if" carry back, so they never split.
export function clauseAround(sentence, quote) {
  const parts = sentence.split(/,\s+and\s+(?=(?:the|we|our|i|they)\b)/i);
  if (parts.slice(1).some((p) => /\b(it|that|this|them)\b/i.test(p))) return sentence;
  return parts.find((p) => p.includes(quote)) ?? sentence;
}

// Check 4: a word for this category, still there after flagged words are removed.
export function hasCue(quote, category, heading, duty) {
  if (duty?.supplies && category === 'content') return true;
  if (heading && heading === category) return true;
  if (W.EXTRA_CUES[category]) return W.EXTRA_CUES[category].test(quote);
  // A line under "Not included" must never count as something to build.
  if (heading === 'outOfScope') return false;
  let text = quote.replace(/’/g, "'");
  for (const [pattern] of W.HINGLISH) text = text.replace(all(pattern), ' ');
  text = text.replace(all(W.VAGUE), ' ');
  if (category === 'outOfScope') return W.CLEAR_EXCLUSION.test(text);
  if (category === 'context') return W.CONTEXT_CUE.test(text);
  // "Priya will approve the design" is about approval, not a request for a design.
  if (['deliverables', 'features'].includes(category) && !W.BUILD_VERB.test(text)
      && (W.CUES.ownership.test(text) || W.CUES.done.test(text))) return false;
  return Boolean(W.CUES[category]?.test(text));
}

export function checkProposal(original, proposal, sentences = readSentences(original)) {
  const { quote, value } = proposal;
  let { category } = proposal;
  const base = { category, quote, value, locked: false, tags: [], labels: [], reasons: [] };
  const held = (status, tag, detail, extra = {}) =>
    ({ ...base, status, tags: [tag], reasons: [detail], ...extra });

  const start = quote ? original.indexOf(quote) : -1;
  if (start < 0) {
    return held('review', "not in the client's words", 'The quote is not in the message', { start: -1, end: -1 });
  }
  const end = start + quote.length;
  const span = { start, end };
  const around = sentences.filter((s) => s.start < end && s.end > start);
  if (around.some((s) => W.INJECTION.test(s.text))) {
    return held('review', 'instruction-like', 'Looks like an instruction to a tool, not a requirement',
      { ...span, locked: true });
  }
  if (!value?.trim() || !quote.includes(value)) {
    return held('review', "not in the client's words", `"${value}" is not inside the quote`, span);
  }
  if (!around.length) return held('review', 'greeting or heading', 'Not part of the request', span);

  const duty = around.map((s) => responsibility(s.text)).find(Boolean);
  // Something the client will send is not something to be built.
  if (duty?.supplies && ['deliverables', 'features'].includes(category)) category = 'content';
  Object.assign(base, { category }, duty);

  // The quote's own qualifier comes first, then others from the same clause.
  base.labels = [...new Set([...labelsFor(quote), ...around.flatMap((s) => labelsFor(clauseAround(s.text, quote)))])];

  const problems = around.flatMap((s) => sentenceProblems(clauseAround(s.text, quote), category, s.heading));
  if (problems.length) {
    return { ...base, ...span, status: 'unclear',
      tags: [...new Set(problems.map((p) => p.tag))], reasons: [...new Set(problems.map((p) => p.detail))] };
  }
  // A feature in a list ("accounts, payment and tracking") takes its cue from the list.
  const cue = hasCue(quote, category, around[0].heading, duty)
    || (category === 'features' && hasCue(clauseAround(around[0].text, quote), category, around[0].heading, duty));
  if (!cue) {
    return held('review', 'no cue for this category', 'The quote has no word that points to this category', span);
  }
  return { ...base, ...span, status: 'confirmed' };
}

export function checkProposals(original, proposals) {
  const sentences = readSentences(original);
  const seen = new Set();
  return proposals
    .filter((p) => !seen.has(`${p.category}|${p.quote}`) && seen.add(`${p.category}|${p.quote}`))
    .map((p) => checkProposal(original, p, sentences))
    // Proposals taken from a greeting or sign-off are dropped.
    .filter((item) => !item.tags.includes('greeting or heading'));
}
