import { splitSentences } from './split.js';
import { quoteIsExact } from './verify.js';
import * as W from './words.js';
import { responsibility } from './who.js';
import { labelsFor } from './labels.js';

// heading is the category of the list the sentence sits in, 'unknown', or null.
function classify(raw, heading) {
  const sentence = W.settled(raw);
  let categories = Object.keys(W.CUES).filter((key) => W.CUES[key].test(sentence));
  // "Priya will approve the design" is about approval, not a request for a design.
  if ((categories.includes('ownership') || categories.includes('done')) && !W.BUILD_VERB.test(sentence)) {
    categories = categories.filter((key) => key !== 'deliverables' && key !== 'features');
  }
  if (heading && heading !== 'unknown') categories = [heading];
  // "I'll send the logo by Friday" is something the client supplies, with a date.
  const duty = responsibility(sentence);
  if (duty?.supplies) {
    categories = ['content', ...(duty.due ? ['timeline'] : []),
      ...categories.filter((key) => !['deliverables', 'features', 'content', 'timeline'].includes(key))];
  }
  // A compliance sentence is not a thing to build, unless it also asks for one.
  if (W.EXTRA_CUES.security.test(sentence) && !W.BUILD_VERB.test(sentence)) {
    categories = ['security', ...categories.filter((key) => !['deliverables', 'security'].includes(key))];
  }
  // Images a user uploads are a feature, not material the client must supply.
  if (categories.includes('features') && !duty?.supplies) categories = categories.filter((key) => key !== 'content');
  for (const key of ['scale', 'communication', 'support']) {
    if (W.EXTRA_CUES[key].test(sentence)) {
      categories = [...categories.filter((c) => !['timeline', 'deliverables'].includes(c)), key];
    }
  }
  if (!categories.length && W.EXTRA_CUES.security.test(sentence)) categories = ['security'];
  if (!categories.length && /\bcoordinat/i.test(sentence)) categories = ['responsibility'];
  if (!categories.length && W.EXTRA_CUES.infrastructure.test(sentence)) categories = ['infrastructure'];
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
  for (const match of sentence.matchAll(new RegExp(W.VAGUE.source, 'gi'))) reasons.push(`Vague word: "${match[0]}"`);
  found(W.PAST, 'May describe something old');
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
  if (W.DOUBTFUL_HEADING.test(text)) return 'unknown';
  return match ? match[0] : null;
}

// Asking for a proposal or a reply is not a project requirement.
const CLOSING = /^(?:please |kindly )?(?:share|send) (?:us |me )?(?:your |a )?(?:proposal|quote|quotation|estimate)\b|^(?:please )?let (?:us|me) know\b|^looking forward\b/i;

const PLEASANTRY = /^(?:(?:hi|hello|hey|dear|namaste)(?:\s+(?!hope\b|how\b)[a-z]+)?\s*[,!-]\s*)?(?:(?:i\s+)?hope (?:you(?:['’]re| are)?(?: all)?(?: doing)?(?: good| well| great| fine)|(?:you|this (?:email|message)) (?:is |finds you )?(?:doing )?(?:good|well|great|fine)|all is well)|how are you(?: doing)?)\s*(?:[,.!?]+\s*|$)/i;
const SIGN_OFF = /^(?:thanks(?: and regards| & regards)?|thank you|regards|best regards|kind regards|warm regards|best|cheers|sincerely)\b\s*/i;
// One to four capitalised words, a phone number or an email address.
const SIGNATURE = /^(?:(?:[A-Z][\w.'’-]*)(?: [A-Z][\w.'’-]*){0,3}|\+?[\d ()-]{7,}|\S+@\S+)$/;

// Where the sign-off at the end of the message starts, so names are ignored.
function signOffStart(original) {
  const lines = [];
  let offset = 0;
  for (const line of original.split('\n')) {
    if (line.trim()) lines.push({ text: line.trim(), offset });
    offset += line.length + 1;
  }
  const last = lines.at(-1);
  for (let i = lines.length - 1; i >= Math.max(0, lines.length - 5); i--) {
    const { text, offset: at } = lines[i];
    const match = text.match(SIGN_OFF);
    if (!match) continue;
    const name = text.slice(match[0].length).replace(/^[,!.–—-]+\s*/, '');
    const separated = /^[,!.–—-]/.test(text.slice(match[0].length));
    const sameLineOk = !name || (separated && SIGNATURE.test(name));
    if (sameLineOk && lines.slice(i + 1).every((l) => SIGNATURE.test(l.text))) return at;
  }
  return last && /^(?:—|–|--)\s*[A-Z]/.test(last.text) ? last.offset : original.length;
}

// Sentences with the list heading they sit under. Headings, greetings and sign-offs are left out.
export function readSentences(original) {
  const result = [];
  let heading = null;
  const signOff = signOffStart(original);
  for (const sentence of splitSentences(original)) {
    let { start, text } = sentence;
    const { end } = sentence;
    if (start >= signOff) continue;
    const hello = text.match(PLEASANTRY);
    if (hello) {
      start += hello[0].length;
      text = text.slice(hello[0].length);
    }
    if (!text || W.GREETING.test(text) || CLOSING.test(text)) continue;
    // "Thanks, Rahul" at the end of a line.
    const thanks = text.match(SIGN_OFF);
    if (thanks && /^[,–—-]\s*(?:[A-Z][\w.'’-]*\s*){1,3}$/.test(text.slice(thanks[0].length))) continue;
    // "Features:" or a markdown "## Features" line.
    if ((text.endsWith(':') || text.startsWith('#')) && text.length <= 60) {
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
        status: result.status, labels: labelsFor(text), reasons: [...result.reasons], locked: Boolean(result.locked), ...responsibility(text) };
      if (!quoteIsExact(original, item)) {
        item.status = 'review';
        item.reasons = ['Quote does not match the original'];
      }
      items.push(item);
    }
  }
  return items;
}
