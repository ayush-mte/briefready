import { splitSentences } from './split.js';
import { quoteIsExact } from './verify.js';
import * as W from './words.js';

// heading is the category of the list the sentence sits in, 'unknown', or null.
function classify(sentence, heading) {
  let categories = Object.keys(W.CUES).filter((key) => W.CUES[key].test(sentence));
  // "Priya will approve the design" is about approval, not a request for a design.
  if ((categories.includes('ownership') || categories.includes('done')) && !W.BUILD_VERB.test(sentence)) {
    categories = categories.filter((key) => key !== 'deliverables' && key !== 'features');
  }
  if (heading && heading !== 'unknown') categories = [heading];
  if (!categories.length && W.CONTEXT_CUE.test(sentence)) categories = ['context'];

  if (W.INJECTION.test(sentence)) {
    return { status: 'review', categories: [], locked: true,
      reasons: ['Looks like an instruction to a tool, not a requirement'] };
  }

  const reasons = [];
  const found = (pattern, label) => {
    const match = sentence.match(pattern);
    if (match) reasons.push(`${label}: "${match[0].trim()}"`);
  };
  for (const [pattern] of W.HINGLISH) found(pattern, 'Unclear Hinglish word');
  found(W.NOT_ENGLISH, 'Hindi or Hinglish wording, please read it yourself');
  found(W.VAGUE, 'Vague word');
  found(W.HEDGE, 'Not definite');
  found(W.MAY, 'Not definite');
  found(W.CONDITION, 'Has a condition');
  found(W.ALREADY, 'May already exist, check if it is your work');
  found(W.OTHERS, 'About someone else, check what you are asked to build');
  found(W.DISLIKE, 'A dislike, check what should be left out');
  if (heading === 'unknown') reasons.push('Check the meaning of the heading above this list');
  if (sentence.endsWith('?')) reasons.push('It is a question');

  const text = sentence.replace(W.LIMITS, '');
  if (heading !== 'outOfScope' && W.NEGATION.test(text)) {
    if (W.CLEAR_EXCLUSION.test(text) && !/\bbut\b/i.test(text)) {
      return { status: reasons.length ? 'unclear' : 'confirmed', categories: ['outOfScope'], reasons };
    }
    reasons.push('Contains "no" or "not": check what is included');
  }

  if (reasons.length) return { status: 'unclear', categories, reasons };
  if (!categories.length) return { status: 'review', categories, reasons: ['The rules could not place this in a category'] };
  return { status: 'confirmed', categories, reasons };
}

function headingCategory(text) {
  const match = W.HEADINGS.find(([, pattern]) => pattern.test(text));
  return match ? match[0] : 'unknown';
}

// Sentences with the list heading they sit under. Heading lines and greetings are left out.
export function readSentences(original) {
  const result = [];
  let heading = null;
  for (const { start, end, text } of splitSentences(original)) {
    if (W.GREETING.test(text)) continue;
    if (text.endsWith(':') && text.length <= 60) {
      heading = headingCategory(text);
      continue;
    }
    const lineStart = original.lastIndexOf('\n', start) + 1;
    const inList = /^\s*(?:[-*•]|\d{1,2}[.)])\s+/.test(original.slice(lineStart));
    if (!inList) heading = null;
    result.push({ start, end, text, heading });
  }
  return result;
}

// Returns one item for each sentence and category.
export function analyse(original) {
  const items = [];
  for (const { start, end, text, heading } of readSentences(original)) {
    const result = classify(text, heading);
    for (const category of result.categories.length ? result.categories : [null]) {
      const item = { id: items.length, start, end, quote: text, category,
        status: result.status, reasons: [...result.reasons], locked: Boolean(result.locked) };
      if (!quoteIsExact(original, item)) {
        item.status = 'review';
        item.reasons = ['Quote does not match the original'];
      }
      items.push(item);
    }
  }
  return items;
}
