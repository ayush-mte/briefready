import { splitSentences } from './split.js';
import { quoteIsExact } from './verify.js';
import * as W from './words.js';

function classify(sentence) {
  let categories = Object.keys(W.CUES).filter((key) => W.CUES[key].test(sentence));
  // "Priya will approve the design" is about approval, not a request for a design.
  if ((categories.includes('ownership') || categories.includes('done')) && !W.BUILD_VERB.test(sentence)) {
    categories = categories.filter((key) => key !== 'deliverables' && key !== 'features');
  }

  if (W.INJECTION.test(sentence)) {
    return { status: 'review', categories: [], locked: true,
      reasons: ['Looks like an instruction to a tool, not a requirement'] };
  }

  const reasons = [];
  const found = (pattern, label) => {
    const match = sentence.match(pattern);
    if (match) reasons.push(`${label}: "${match[0].trim()}"`);
  };
  found(W.NOT_ENGLISH, 'Hindi or Hinglish wording, please read it yourself');
  found(W.VAGUE, 'Vague word');
  found(W.HEDGE, 'Not definite');
  found(W.MAY, 'Not definite');
  found(W.CONDITION, 'Has a condition');
  if (sentence.endsWith('?')) reasons.push('It is a question');

  const text = sentence.replace(W.LIMITS, '');
  if (W.NEGATION.test(text)) {
    if (W.CLEAR_EXCLUSION.test(text) && !/\bbut\b/i.test(text)) {
      if (reasons.length === 0) return { status: 'confirmed', categories: ['outOfScope'], reasons };
      return { status: 'unclear', categories: ['outOfScope'], reasons };
    }
    reasons.push('Contains "no" or "not": check what is included');
  }

  if (reasons.length) return { status: 'unclear', categories, reasons };
  if (!categories.length) return { status: 'review', categories, reasons: ['The rules could not place this in a category'] };
  return { status: 'confirmed', categories, reasons };
}

// Returns one item for each sentence and category.
export function analyse(original) {
  const items = [];
  for (const { start, end, text } of splitSentences(original)) {
    if (W.GREETING.test(text)) continue;
    const result = classify(text);
    for (const category of result.categories.length ? result.categories : [null]) {
      const item = { id: items.length, start, end, quote: text, category,
        status: result.status, reasons: result.reasons, locked: Boolean(result.locked) };
      if (!quoteIsExact(original, item)) {
        item.status = 'review';
        item.reasons = ['Quote does not match the original'];
      }
      items.push(item);
    }
  }
  return items;
}
