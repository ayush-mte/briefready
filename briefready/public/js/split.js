// Cuts the message into sentences and remembers where each one starts and ends.
const ABBREVIATIONS = /(?:\b(?:e\.g|i\.e|vs|rs|approx|mr|mrs|ms|dr)|\betc(?=\.\s+[a-z]))\.$/i;
const LIST_MARKER = /^\s*(?:[-*•]|\d{1,2}[.)])\s+/;

export function splitSentences(text) {
  const result = [];

  function add(start, end) {
    const marker = text.slice(start, end).match(LIST_MARKER);
    if (marker) start += marker[0].length;
    while (start < end && /\s/.test(text[start])) start++;
    while (end > start && /\s/.test(text[end - 1])) end--;
    if (end > start) result.push({ start, end, text: text.slice(start, end) });
  }

  let start = 0;
  for (let i = 0; i < text.length; i++) {
    const char = text[i];
    if (char === '\n' || char === ';') {
      add(start, i);
      start = i + 1;
    } else if ('.!?'.includes(char)) {
      // A decimal such as 2.5 has no space after the dot, so it is not split.
      const next = text[i + 1];
      if (next !== undefined && !/\s/.test(next)) continue;
      const soFar = text.slice(start, i + 1);
      if (char === '.' && ABBREVIATIONS.test(soFar)) continue;
      if (char === '.' && /^\s*\d{1,2}\.$/.test(soFar)) continue; // "1." in a list
      add(start, i + 1);
      start = i + 1;
    }
  }
  add(start, text.length);
  return result;
}
