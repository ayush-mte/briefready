// Client questions: contradictions first, then unclear wording, then one per open topic.
import { HINGLISH, VAGUE, vagueQuestion, settled } from './words.js';
import { topicQuestions } from './topics.js';

export const MAX_QUESTIONS = 10;
const RANK = { Critical: 0, Important: 1, Optional: 2 };

// All vague sentences share one question, so wording never crowds out decisions.
function wording(items, conflicts) {
  const inConflict = (quote) => conflicts.some((c) => c.a.quote.includes(quote) || c.b.quote.includes(quote));
  const quotes = [...new Set(items.filter((i) => i.status === 'unclear' && i.start !== -1 && !i.locked && !i.labels?.includes('Undecided')
    && i.reasons.some((r) => /Vague|Hinglish|Hindi|no" or "not|question/.test(r))).map((i) => i.quote))]
    .filter((quote) => !inConflict(quote));
  if (!quotes.length) return [];
  const hints = [...new Set([
    ...HINGLISH.filter(([pattern]) => quotes.some((q) => pattern.test(q))).map(([, q]) => q),
    ...quotes.flatMap((q) => [...settled(q).matchAll(new RegExp(VAGUE.source, 'gi'))]).map((m) => vagueQuestion(m[0])),
  ])].slice(0, 3);
  return [{ priority: 'Critical', choices: [], text: `You wrote: ${quotes.slice(0, 3).join('\n')}\n${hints.join(' ') || 'Could you explain what you mean?'}` }];
}

export function buildQuestions(items, conflicts = []) {
  const clashes = conflicts.map((c) => ({ priority: 'Critical', choices: [],
    text: c.a.start === c.b.start
      ? `You wrote: ${c.a.quote}\nThis gives two answers about ${c.label}. Which one is right?`
      : `You told me two different things:\n${c.a.quote}\n${c.b.quote}\nWhich one is right?` }));
  return [...clashes, ...wording(items, conflicts),
    ...topicQuestions(items, conflicts).sort((a, b) => RANK[a.priority] - RANK[b.priority])];
}
