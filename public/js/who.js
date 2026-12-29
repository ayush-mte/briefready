// Who the message says will do something, and by when.
const SUPPLY = /\b(?:i|we)(?:['’]ll| will| can| shall| am going to| are going to)?\s+(?:also )?(?:send|share|provide|supply|give|upload|email|write|hand over|arrange)\b/i;
const BUILDER = /^(?:please )?(?:can|could|will) you\b|\byou(?:['’]ll| will| need to| should| must| have to)\b/i;
const NAMED = /^([A-Z][a-z]+) (?:will|is going to) (?:send|share|provide|approve|sign off|write|review|give|handle)\b/;
const NOT_NAMES = /^(?:The|It|This|That|They|We|You|He|She|Users|Customers|Visitors|People|Site|Website|App|Someone|Nobody)$/;
const DUE = /\bby (?:(?:next )?(?:monday|tuesday|wednesday|thursday|friday|saturday|sunday|week|month)|tomorrow|\d{1,2}(?:st|nd|rd|th)? [a-z]{3,9}|[a-z]{3,9} \d{1,2})\b/i;

export function responsibility(sentence) {
  const due = sentence.match(DUE)?.[0] || null;
  if (SUPPLY.test(sentence)) return { who: 'Client', supplies: true, due };
  const name = sentence.match(NAMED)?.[1];
  if (name && !NOT_NAMES.test(name)) return { who: name, supplies: false, due };
  const coordinator = sentence.match(/\b([A-Z][a-z]+), will coordinat/)?.[1];
  if (coordinator) return { who: coordinator, supplies: false, due };
  if (BUILDER.test(sentence)) return { who: 'You', supplies: false, due };
  return null;
}
