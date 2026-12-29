import { HINGLISH, VAGUE, vagueQuestion, settled } from './words.js';
import { detailQuestions } from './gaps.js';
import { isConfirmed, isSupplyDate } from './brief.js';
import { UNDECIDED, DATA, JURISDICTION } from './advice.js';

// Without the model, ask only where the client's own words leave a decision open.
const DECISIONS = [
  [(i) => i.category === 'budget' && /\bincrease\b/i.test(i.quote), 'Critical', 'What is the highest total amount you can approve?'],
  [(i) => i.category === 'budget' && /\b(around|about|approximately|roughly)\b/i.test(i.quote), 'Critical',
    'Is this your maximum, and should it cover running costs such as hosting and service fees?'],
  [(i) => UNDECIDED.test(i.quote), 'Critical', 'Should we recommend an answer for you to approve, or will you decide this?'],
  [(i) => /\bopen to (?:alternatives|other)/i.test(i.quote), 'Important', 'Should we keep your preference, or compare alternatives before you choose?'],
  [(i) => /\bif (?:it is |at all )?possible\b/i.test(i.quote), 'Important', 'Is this essential for the first release, or can it come later?'],
];

// Approximately or preferably is already an answer, so it is not asked back.
const answered = (item) => item.reasons?.length
  && item.reasons.every((r) => r.startsWith('May describe something old') || /^Not definite: "(?:approximately|approx|around|roughly|about|preferably|prefer(?:red)?|ideally)"$/i.test(r));

export const MAX_QUESTIONS = 7;

// category, priority, question if nothing was said, question if unclear, answer choices
const PLAN = [
  ['deliverables', 'Critical', 'What would you like me to make? For example: a website, an app or a logo.', 'What exactly would you like me to make?'],
  ['features', 'Critical', 'What should visitors be able to do? For example: contact you, book or buy.', 'What exactly should it do?'],
  [null, 'Important', null, 'Could you explain what you mean?'],
  ['timeline', 'Critical', 'When do you need it? Please give a date.', 'Which date do you need it by?'],
  ['budget', 'Critical', 'How much would you like to spend?', 'How much would you like to spend? A rough range is fine.'],
  ['content', 'Important', 'Who will give the text and photos?', 'Who will give the text and photos, and when?',
    ['I will give them', 'Please make them', 'Some of both']],
  ['done', 'Important', 'What must work before you say the job is finished?', 'What must work before the job is finished?'],
  ['revisions', 'Important', 'How many times would you like to ask for changes?', 'How many times would you like to ask for changes?',
    ['1', '2', '3']],
  ['ownership', 'Important', null, 'Who decides this, and who owns the result?'],
  ['outOfScope', 'Optional', null, 'Should this be included or left out?'],
  ['context', 'Optional', null, 'Who is this for, and what should it achieve?'],
];
const RANK = { Critical: 0, Important: 1, Optional: 2 };

// Conflicts first, then at most one question per category. Unclear wording is quoted.
export function buildQuestions(items, conflicts = []) {
  const asked = new Set(); // sentences already quoted, so none is asked twice
  const questions = conflicts.map((c) => {
    return { priority: 'Critical', choices: [],
      text: c.a.start === c.b.start
        ? `You wrote: ${c.a.quote}\nThis gives two answers about ${c.label}. Which one is right?`
        : `You told me two different things:\n${c.a.quote}\n${c.b.quote}\nWhich one is right?` };
  });
  const detailed = new Set(items.filter(isConfirmed).map((i) => i.quote)).size >= 8;
  for (const [matches, priority, question] of DECISIONS) {
    for (const item of items.filter((i) => i.start !== -1 && !i.locked && matches(i) && !asked.has(i.quote))) {
      asked.add(item.quote);
      questions.push({ priority, choices: [], text: `You wrote: ${item.quote}\n${question}` });
    }
  }
  // A payment feature with no provider named leaves a real decision open.
  const quotes = items.filter((item) => isConfirmed(item) && item.category !== 'outOfScope').map((item) => item.quote).join(' ');
  if (/\bpayment (?:gateway|integration|option)|\bonline payments?\b/i.test(quotes)
      && !items.some((item) => /razorpay|stripe|paypal|paytm|\bupi\b/i.test(item.quote) && item.start !== -1)) {
    questions.push({ priority: 'Important', choices: [], text: 'Which payment service do you want to use? For example: Razorpay or UPI.' });
  }
  // Words already shown in a conflict question are not asked about again.
  const inConflict = (quote) => conflicts.some((c) => c.a.quote.includes(quote) || c.b.quote.includes(quote));
  for (const [category, priority, missing, clarify, choices = []] of PLAN) {
    // A date for the client to send something is not the project deadline.
    const list = items.filter((item) => item.category === category && !isSupplyDate(item));
    const unclear = list.filter((item) => item.status === 'unclear' && !answered(item) && !UNDECIDED.test(item.quote));
    const quotes = unclear.map((item) => item.quote).filter((quote) => !asked.has(quote) && !inConflict(quote));
    if (quotes.length && detailed && category !== 'timeline') {
      // A detailed brief is not asked about every descriptive word.
    } else if (quotes.length) {
      quotes.forEach((quote) => asked.add(quote));
      const vague = quotes.flatMap((q) => [...settled(q).matchAll(new RegExp(VAGUE.source, 'gi'))]).map((m) => vagueQuestion(m[0]));
      const hints = [...new Set([...HINGLISH.filter(([pattern]) => quotes.some((q) => pattern.test(q))).map(([, q]) => q),
        ...vague])];
      if (quotes.some((q) => /\d\s*(?:-|–|to|or)\s*\d+\s*pages/i.test(q))) hints.unshift('How many pages exactly, and what should each one be?');
      const quoted = quotes.join('\n');
      questions.push({ priority, choices: [], text: `You wrote: ${quoted}\n${hints.join(' ') || clarify}` });
    } else if (missing && !list.some((item) => item.start !== -1 && !item.locked)
      && !conflicts.some((c) => c.category === category)) {
      // Only a subject the message never mentions is asked about.
      questions.push({ priority, choices, text: missing });
    }
  }
  questions.push(...detailQuestions(items, conflicts));
  const said = [...new Set(items.filter((i) => i.start !== -1 && !i.locked).map((i) => i.quote))];
  const law = said.join(' ');
  if (DATA.test(law)) questions.push({ priority: 'Critical', choices: [], text: JURISDICTION.test(law)
    ? 'Which customer and payment details will be stored, and who is responsible for meeting the data protection rules?'
    : 'Which country are your users in, and which data protection rules must this follow?' });
  return questions.sort((a, b) => RANK[a.priority] - RANK[b.priority]);
}
