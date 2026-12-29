import { HINGLISH, VAGUE, vagueQuestion, isPickedUp } from './words.js';
import { isConfirmed, isSupplyDate } from './brief.js';

export const MAX_QUESTIONS = 7;

// category, priority, question if nothing was said, question if unclear, answer choices
const PLAN = [
  ['deliverables', 'Critical', 'What exactly should I deliver, and in what format?', 'Which exact deliverables do you mean?'],
  ['features', 'Critical', 'What should people be able to do with it?', 'What exactly should it do?'],
  [null, 'Important', null, 'Could you explain what you mean?'],
  ['timeline', 'Critical', 'What date do you need this by, and are there any milestones?', 'What exact date or timeline do you need?'],
  ['budget', 'Critical', 'What is your budget, and how would you like to split the payments?', 'What amount or range do you have in mind?'],
  ['content', 'Important', 'Who will provide the text, images and other material, and by when?', 'Who will provide which material, and by when?',
    ['I will provide it', 'Please create it', 'A mix of both']],
  ['done', 'Important', 'How will we both know the work is complete?', 'What exactly should be true for the work to count as complete?'],
  ['revisions', 'Important', 'How many rounds of changes should be included, and how should extra changes be handled?', 'How many rounds of changes do you expect?',
    ['1 round', '2 rounds', '3 rounds']],
  ['ownership', 'Important', 'Who gives final approval, and who will own the finished files?', 'Who decides this, and who owns the result?'],
  ['outOfScope', 'Optional', 'Is there anything that should not be included?', 'Should this be included or left out?'],
  ['context', 'Optional', 'Who is this for, and what should it achieve?', 'Who is this for, and what should it achieve?'],
];
const RANK = { Critical: 0, Important: 1, Optional: 2 };

// Conflicts first, then at most one question per category. Unclear wording is quoted.
export function buildQuestions(items, conflicts = []) {
  const asked = new Set(); // sentences already quoted, so none is asked twice
  const questions = conflicts.map((c) => {
    return { priority: 'Critical', choices: [],
      text: c.a.start === c.b.start
        ? `You wrote "${c.a.quote}", which gives two answers about ${c.label}. Which should we follow?`
        : `You wrote "${c.a.quote}" and also "${c.b.quote}". Which should we follow?` };
  });
  // A payment feature with no provider named leaves a real decision open.
  const quotes = items.filter(isConfirmed).map((item) => item.quote).join(' ');
  if (/\bpayment (?:gateway|integration|option)|\bonline payments?\b/i.test(quotes)
      && !items.some((item) => /razorpay|stripe|paypal|paytm|\bupi\b/i.test(item.quote) && item.start !== -1)) {
    questions.push({ priority: 'Important', choices: [], text: 'Which payment provider should be used?' });
  }
  // Words already shown in a conflict question are not asked about again.
  const inConflict = (quote) => conflicts.some((c) => c.a.quote.includes(quote) || c.b.quote.includes(quote));
  for (const [category, priority, missing, clarify, choices = []] of PLAN) {
    // A date for the client to send something is not the project deadline.
    const list = items.filter((item) => item.category === category && !isSupplyDate(item));
    const unclear = list.filter((item) => item.status === 'unclear');
    const quotes = unclear.map((item) => item.quote).filter((quote) => !asked.has(quote) && !inConflict(quote));
    if (quotes.length) {
      quotes.forEach((quote) => asked.add(quote));
      const vague = quotes.flatMap((q) => [...q.matchAll(new RegExp(VAGUE.source, 'gi'))]).map((m) => vagueQuestion(m[0]));
      const hints = [...new Set([...HINGLISH.filter(([pattern]) => quotes.some((q) => pattern.test(q))).map(([, q]) => q),
        ...vague])];
      const quoted = quotes.map((q) => `"${q}"`).join(' and ');
      questions.push({ priority, choices: [], text: `You wrote ${quoted}. ${hints.join(' ') || clarify}` });
    } else if (missing && !list.some(isConfirmed) && !list.some(isPickedUp)
      && !conflicts.some((c) => c.category === category)) {
      // Picked-up points are listed for the client to check, not asked one by one.
      // Something was said but not accepted: ask about those exact words.
      const said = list.find((item) => item.status === 'review' && !item.locked && item.start !== -1
        && !asked.has(item.quote) && !inConflict(item.quote));
      if (said) asked.add(said.quote);
      questions.push({ priority, choices,
        text: said ? `You wrote "${said.quote}". Can you confirm what you need here?` : missing });
    }
  }
  return questions.sort((a, b) => RANK[a.priority] - RANK[b.priority]);
}
