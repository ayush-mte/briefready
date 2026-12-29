// Contradiction alerts. Read from the original sentences, so a statement the model
// skipped is still compared. It only checks numbers with the same unit, dates,
// budgets, and a short list of opposites.
import { readSentences } from './rules.js';
import * as W from './words.js';

const NUMBERS = { single: 1, one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10 };
const toNumber = (word) => NUMBERS[word.toLowerCase()] ?? Number(word.replace(/,/g, ''));
const NUM = '(\\d+|single|one|two|three|four|five|six|seven|eight|nine|ten)';
const MONTH = '(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*';
const DATE = new RegExp(`\\b(?:\\d{1,2}(?:st|nd|rd|th)? ${MONTH}|${MONTH} \\d{1,2}(?:st|nd|rd|th)?|\\d{1,2}[/-]\\d{1,2}|(?:mon|tues|wednes|thurs|fri|satur|sun)day)\\b`, 'i');
const UNITS = { page: 'deliverables', screen: 'deliverables', logo: 'deliverables', video: 'deliverables',
  article: 'deliverables', post: 'deliverables', concept: 'deliverables', product: 'content',
  language: 'features', round: 'revisions', revision: 'revisions' };
const COUNT = new RegExp(`\\b${NUM}[- ]?(?:(?!more|extra|additional)[a-z]+ )?(${Object.keys(UNITS).join('|')})s?\\b`, 'gi');
const CORRECTION = /\b(actually|instead|sorry|make (?:it|that)|no wait|change (?:it|that) to)\b/i;
const TOPICS = {
  'login or accounts': /\b(log ?in|sign ?up|accounts?)\b/i,
  'online payment': /\b(payments?|razorpay|stripe|checkout)\b/i,
  'online ordering': /\border(?:s|ing)?\b/i,
  chat: /\bchat\b/i, blog: /\bblog\b/i, booking: /\bbooking\b/i,
  search: /\bsearch\b/i, gallery: /\bgallery\b/i, map: /\bmaps?\b/i,
};

// Facts in one sentence: { label: { values, category } }.
function facts(text) {
  const result = {};
  const add = (label, value, category) => {
    result[label] ??= { values: [], category };
    if (!result[label].values.includes(value)) result[label].values.push(value);
  };
  for (const match of text.matchAll(COUNT)) {
    const unit = match[2].toLowerCase() === 'revision' ? 'round' : match[2].toLowerCase();
    add(`number of ${unit}s`, toNumber(match[1]), UNITS[unit]);
  }
  const list = text.match(/(?:pages (?:should be|are|include)|contain|includes?|with)\s+((?:[A-Z][A-Za-z]*(?: [A-Z][a-z]+)?, )+[A-Z][A-Za-z]*(?: [A-Z][a-z]+)?,? and [A-Z][A-Za-z]*(?: [A-Z][a-z]+)?)/);
  if (list && /\bpages?\b/i.test(text)) add('number of pages', list[1].split(/,\s*(?:and )?| and /).length, 'deliverables');
  if (/\b(deadline|deliver(?:y|ed)?|launch|finish|ready|live|need(?:ed)? (?:it|this) (?:in|within))\b/i.test(text)) {
    const duration = text.match(new RegExp(`\\b${NUM} (day|week|month)s?\\b`, 'i'));
    if (duration) add(`time in ${duration[2].toLowerCase()}s`, toNumber(duration[1]), 'timeline');
  }
  const keyword = text.match(/\b(deadline|deliver|due|finish|ready|launch|live)/i);
  const date = text.match(DATE);
  if (keyword && date) {
    const value = date[0].toLowerCase().replace(/(\d)(st|nd|rd|th)\b/, '$1')
      .replace(new RegExp(MONTH), '$1').replace(/^([a-z]{3}) (\d+)$/, '$2 $1');
    add(/launch|live/i.test(keyword[1]) ? 'launch date' : 'deadline', value, 'timeline');
  }
  const amount = !/\badvance\b/i.test(text) && text.match(/\b(?:budget|can pay|will pay|price)\b[^\d]{0,25}(\d[\d,]*(?:\.\d+)?)\s*(k|lakh)?/i);
  if (amount) {
    const scale = { k: 1000, lakh: 100000 }[(amount[2] || '').toLowerCase()] || 1;
    add('budget', toNumber(amount[1]) * scale, 'budget');
  }
  if (/\b(no rush|no hurry)\b/i.test(text)) add('urgency', 'no', 'timeline');
  else if (/\b(urgent|urgently|asap|as soon as possible)\b/i.test(text)) add('urgency', 'yes', 'timeline');
  if (/\bmobile[- ]only\b/i.test(text)) add('screen type', 'mobile', 'deliverables');
  if (/\bdesktop[- ]only\b/i.test(text)) add('screen type', 'desktop', 'deliverables');
  return result;
}

export function findConflicts(original) {
  let lastUnit = null;
  const sentences = readSentences(original)
    .filter((s) => !W.INJECTION.test(s.text))
    .map((s) => {
      const found = facts(s.text);
      const unit = Object.keys(found).find((label) => label.startsWith('number of'));
      // "Actually make it 3." has no unit, so it takes the last one mentioned.
      const bare = s.text.match(new RegExp(`\\b(?:make (?:it|that)|change (?:it|that) to) ${NUM}\\b(?! \\w)`, 'i'));
      if (!unit && bare && lastUnit) found[lastUnit.label] = { values: [toNumber(bare[1])], category: lastUnit.category };
      if (unit) lastUnit = { label: unit, category: found[unit].category };
      return { ...s, found, excluded: s.heading === 'outOfScope' || W.CLEAR_EXCLUSION.test(s.text) };
    });

  const conflicts = [];
  const add = (label, category, a, b) => conflicts.push({ label, category, resolved: false,
    a: { start: a.start, end: a.end, quote: a.text }, b: { start: b.start, end: b.end, quote: b.text } });

  sentences.forEach((a, x) => {
    const twice = Object.entries(a.found).find(([, fact]) => fact.values.length > 1);
    if (twice && CORRECTION.test(a.text)) add(twice[0], twice[1].category, a, a);
    for (const b of sentences.slice(x + 1)) {
      const label = Object.keys(a.found).find((key) => key in b.found
        && !a.found[key].values.some((value) => b.found[key].values.includes(value)));
      if (label) add(label, a.found[label].category, a, b);
      else if (a.excluded !== b.excluded) {
        const topic = Object.keys(TOPICS).find((key) => TOPICS[key].test(a.text) && TOPICS[key].test(b.text));
        if (topic) add(topic, 'features', a, b);
      }
    }
  });
  // A window of days and "next month" may be two different deadlines.
  const short = sentences.find((s) => /\bwithin \d+ days?\b/i.test(s.text));
  const later = sentences.find((s) => /\b(launch|deadline|deliver|ready|live)\b[^.]*\bnext month\b/i.test(s.text));
  if (short && later) add('the deadline', 'timeline', short, later);
  return conflicts;
}

export const touches = (item, side) => item.start >= 0 && item.start < side.end && item.end > side.start;
export const openConflicts = (conflicts) => conflicts.filter((c) => !c.resolved);
export const inOpenConflict = (item, conflicts) =>
  openConflicts(conflicts).some((c) => touches(item, c.a) || touches(item, c.b));

// Neither side of a conflict may stay Confirmed.
export function applyConflicts(items, conflicts) {
  for (const conflict of conflicts) {
    for (const item of items) {
      if (!touches(item, conflict.a) && !touches(item, conflict.b)) continue;
      if (item.status === 'confirmed') item.status = 'unclear';
      item.reasons.push(`Possible conflict about ${conflict.label}`);
    }
  }
  return items;
}

// The user picks 'a' or 'b'. Returns the new list of items.
export function chooseSide(items, conflicts, index, side) {
  const conflict = conflicts[index];
  conflict.resolved = true;
  const chosen = conflict[side];
  const other = conflict[side === 'a' ? 'b' : 'a'];
  // Which areas the choice is about. Other items in those sentences are left alone.
  const areas = conflict.category === 'features' ? ['features', 'deliverables', 'outOfScope'] : [conflict.category];
  const about = (item) => areas.includes(item.category);
  const result = items.map((item) => {
    if (!about(item)) return item;
    if (other !== chosen && touches(item, other)) return { ...item, status: 'superseded' };
    if (other !== chosen && touches(item, chosen) && !inOpenConflict(item, conflicts)) return { ...item, status: 'user' };
    return item;
  });
  if (other !== chosen && !result.some((item) => about(item) && touches(item, chosen))) {
    result.push({ id: Math.max(-1, ...items.map((i) => i.id)) + 1, start: chosen.start, end: chosen.end,
      quote: chosen.quote, category: conflict.category, reasons: [], locked: false,
      status: inOpenConflict(chosen, conflicts) ? 'unclear' : 'user' });
  }
  return result;
}
