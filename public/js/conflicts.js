// Basic contradiction check. It only compares page counts, deadlines, budgets,
// urgency, and things that are both asked for and excluded.
const NUMBERS = { one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10 };
const toNumber = (word) => NUMBERS[word.toLowerCase()] ?? Number(word.replace(/,/g, ''));
const NUM = '(\\d+|one|two|three|four|five|six|seven|eight|nine|ten)';
const MONTH = '(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*';
const DATE = new RegExp(`\\b(?:\\d{1,2}(?:st|nd|rd|th)? ${MONTH}|${MONTH} \\d{1,2}|${NUM} (?:days?|weeks?|months?)|\\d{1,2}[/-]\\d{1,2})\\b`, 'i');
const TOPICS = {
  'login or accounts': /\b(log ?in|sign ?up|accounts?)\b/i,
  'online payment': /\b(payments?|razorpay|stripe|checkout)\b/i,
  chat: /\bchat\b/i, blog: /\bblog\b/i, booking: /\bbooking\b/i,
  search: /\bsearch\b/i, gallery: /\bgallery\b/i, map: /\bmaps?\b/i,
};

// Facts in one sentence that can be compared with another sentence.
function facts(quote) {
  const result = {};
  const pages = [...quote.matchAll(new RegExp(`\\b${NUM}[- ]?pages?\\b`, 'gi'))];
  if (pages.length === 1) result['number of pages'] = toNumber(pages[0][1]);
  const keyword = quote.match(/\b(deadline|deliver|launch)/i);
  const date = quote.match(DATE);
  if (keyword && date) {
    result[`${keyword[1].toLowerCase()} date`] = date[0].toLowerCase()
      .replace(/(\d)(st|nd|rd|th)\b/, '$1').replace(new RegExp(MONTH), '$1');
  }
  const amount = quote.match(/\bbudget\b[^\d]{0,25}(\d[\d,]*(?:\.\d+)?)\s*(k|lakh)?/i);
  if (amount) {
    const unit = { k: 1000, lakh: 100000 }[(amount[2] || '').toLowerCase()] || 1;
    result.budget = toNumber(amount[1]) * unit;
  }
  if (/\b(no rush|no hurry)\b/i.test(quote)) result.urgency = 'no';
  else if (/\b(urgent|urgently|asap|as soon as possible)\b/i.test(quote)) result.urgency = 'yes';
  return result;
}

export function findConflicts(items) {
  const sentences = [...new Map(items.filter((i) => !i.locked).map((i) => [i.start, i])).values()]
    .map((i) => ({ start: i.start, quote: i.quote, excluded: i.category === 'outOfScope', facts: facts(i.quote) }));
  const conflicts = [];
  for (let x = 0; x < sentences.length; x++) {
    for (let y = x + 1; y < sentences.length; y++) {
      const a = sentences[x];
      const b = sentences[y];
      let label = Object.keys(a.facts).find((key) => key in b.facts && a.facts[key] !== b.facts[key]);
      if (!label && a.excluded !== b.excluded) {
        label = Object.keys(TOPICS).find((key) => TOPICS[key].test(a.quote) && TOPICS[key].test(b.quote));
      }
      if (label) conflicts.push({ label, a: a.start, b: b.start, quoteA: a.quote, quoteB: b.quote });
    }
  }
  return conflicts;
}

// Conflicting sentences must not stay Confirmed.
export function applyConflicts(items, conflicts) {
  for (const conflict of conflicts) {
    for (const item of items) {
      if (item.start !== conflict.a && item.start !== conflict.b) continue;
      if (item.status === 'confirmed') item.status = 'unclear';
      item.reasons.push(`Possible conflict about ${conflict.label}`);
    }
  }
  return items;
}

// A conflict is settled when the user deletes one side or confirms one.
export function openConflicts(items, conflicts) {
  return conflicts.filter((c) => {
    const sides = [c.a, c.b].map((start) => items.filter((item) => item.start === start));
    return sides.every((side) => side.length && side.every((item) => item.status !== 'user'));
  });
}
