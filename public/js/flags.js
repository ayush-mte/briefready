// Words the client should explain, with where they are and a polite question.
import { readSentences } from './rules.js';
import { HINGLISH, VAGUE, vagueQuestion } from './words.js';

const LISTS = [['Vague word', [[VAGUE, null]]], ['Hinglish (experimental)', HINGLISH]];

export function findFlags(original) {
  const flags = [];
  for (const sentence of readSentences(original)) {
    for (const [kind, list] of LISTS) {
      for (const [pattern, question] of list) {
        for (const match of sentence.text.matchAll(new RegExp(pattern.source, 'gi'))) {
          const start = sentence.start + match.index;
          flags.push({ kind, word: match[0], start, end: start + match[0].length,
            question: question || vagueQuestion(match[0]) });
        }
      }
    }
  }
  return flags.sort((a, b) => a.start - b.start);
}
