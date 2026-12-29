// How definite a statement is. This is separate from whether it was said:
// "around 80,000" is still a stated budget, labelled Approximate.
export const UNDECIDED = /\b(?:(?:have not|haven['’]t|not yet)\b[^.]*?\b(?:finali[sz]ed|decided|chosen|selected|purchased|picked)|not (?:sure|finali[sz]ed|decided)|don['’]t know|do not know|undecided|to be decided)\b/i;

// Order matters: the first label that fits is the main one.
export const LABELS = [
  ['Undecided', UNDECIDED],
  ['Future phase', /\b(?:phase (?:2|two|ii)|later (?:phase|release|version)|(?:can|could|will|may) (?:come|wait)|eventually|next year|in (?:the )?future|down the (?:line|road)|in a later)\b|\blater\b/i],
  ['Conditional', /\b(?:if|unless|depending on|depends on|subject to|provided that)\b/i],
  ['Optional', /\b(?:maybe|perhaps|possibly|might|could|optional(?:ly)?|nice to have|would be nice)\b|\bmay\b(?!\s+\d)/i],
  ['Preferred', /\b(?:prefer(?:red|ably|ence)?|ideally)\b/i],
  ['Approximate', /\b(?:around|roughly|approx(?:imately)?)\b|\babout (?=\d|₹|\$|rs|a (?:week|month))/i],
];

// Wording that looks like a qualifier but is not one.
const NOT_QUALIFIERS = /\b(?:let (?:us|me) know if|if (?:anything|there is anything|you have (?:any )?questions))\b[^.]*|\bafter (?:the )?launch\b|\bif there is (?:a )?better (?:option|alternative|one)\b/gi;

export function labelsFor(sentence) {
  const text = sentence.replace(NOT_QUALIFIERS, ' ');
  return LABELS.filter(([, pattern]) => pattern.test(text)).map(([name]) => name);
}
