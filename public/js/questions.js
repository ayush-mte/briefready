import { PRIORITY, QUESTIONS } from './words.js';
import { isConfirmed } from './brief.js';

export const MAX_QUESTIONS = 7;

// One question per category at most: unclear wording is quoted, gaps get a fixed question.
export function buildQuestions(items) {
  const asked = new Set(); // sentences already quoted, so none is asked twice
  const questions = [];
  for (const category of PRIORITY) {
    const list = items.filter((item) => item.category === category);
    const unclear = list.filter((item) => item.status === 'unclear');
    const [missing, clarify] = QUESTIONS[category || 'general'];
    if (unclear.length) {
      const quotes = unclear.map((item) => item.quote).filter((quote) => !asked.has(quote));
      quotes.forEach((quote) => asked.add(quote));
      if (quotes.length) questions.push(`You wrote ${quotes.map((q) => `"${q}"`).join(' and ')}. ${clarify}`);
      else if (missing) questions.push(missing); // sentence already quoted above
    } else if (category && !list.some(isConfirmed)) {
      questions.push(missing);
    }
  }
  return questions;
}

export function questionText(items) {
  return buildQuestions(items).slice(0, MAX_QUESTIONS).map((q, i) => `${i + 1}. ${q}`).join('\n');
}
