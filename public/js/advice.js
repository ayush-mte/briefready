// Questions, risks and ideas. They are advice only and are never Confirmed.
const RANK = { Critical: 0, Important: 1, Optional: 2 };
export const clean = (text) => String(text).replace(/["“”*`]/g, '').replace(/^\s*[-#•]+\s*/, '')
  .replace(/\s+/g, ' ').trim().slice(0, 300);
const words = (text) => new Set(text.toLowerCase().match(/[a-z]{3,}/g) || []);
function same(a, b) {
  const [x, y] = [words(a), words(b)];
  const shared = [...x].filter((w) => y.has(w)).length;
  return shared / (x.size + y.size - shared || 1) >= 0.6;
}
// A number the client never wrote is treated as invented.
const invented = (text, original) => (text.match(/\d[\d,]+/g) || []).some((n) => !original.includes(n));

export function acceptAdvice(original, data) {
  const keep = (list, textOf) => list.reduce((kept, entry) => {
    const text = textOf(entry);
    if (text && !invented(text, original) && !kept.some((k) => same(textOf(k), text))) kept.push(entry);
    return kept;
  }, []);
  // Questions about something the message already states are dropped.
  const known = [[/how much.*(budget|spend)|what is your budget/i, /[$₹]\s?\d/],
    [/(what|which) (date|deadline)|when do you need/i, /\bwithin \w+ (days?|weeks?|months?)\b/i],
    [/which country/i, JURISDICTION], [/how many exactly|what would that look like/i, /./]];
  const fresh = (data.questions || []).filter((q) => !known.some(([asks, said]) => asks.test(q.text) && said.test(original)));
  const questions = keep(fresh.map((q) => ({ text: clean(q.text), why: clean(q.why), priority: q.priority, choices: [] })), (q) => q.text)
    .sort((a, b) => RANK[a.priority] - RANK[b.priority]);
  return { questions, risks: keep((data.risks || []).map(clean), String), ideas: keep((data.ideas || []).map(clean), String).slice(0, 3) };
}

export const UNDECIDED = /\b(?:(?:have not|haven['’]t|not yet)\b[^.]*?\b(?:finali[sz]ed|decided|chosen|selected|purchased)|not (?:sure|finali[sz]ed|decided)|don['’]t know|undecided|to be decided)\b/i;
export const DATA = /\b(health\w*|patients?|medical|hipaa|gdpr|data protection|personal data|payment information|phone numbers)\b/i;
export const JURISDICTION = /\b(indian?|gdpr|hipaa|dpdp|european|EU)\b/i;

// Inferred by code in both modes. Each one shows the client's sentence behind it.
export function codeRisks(original) {
  const sentences = original.split(/(?<=[.!?])\s+|\n+/);
  const risks = [];
  const add = (title, severity, pattern, why) => {
    const found = sentences.find((s) => pattern.test(s));
    if (found) risks.push(`${title}: inferred risk, ${severity}. Client wrote: ${found.trim()} ${why}`);
  };
  add('Data protection', 'high', DATA, 'Personal or payment data may bring legal duties. Agree what is stored and who is responsible before you quote.');
  add('Budget', 'check', /\bbudget\b|[$₹]\s?\d/i, 'It may not cover the whole list, testing, hosting and paid services. Estimate first, then agree a smaller first version if needed.');
  add('Timeline', 'check', /\bwithin \w+ (?:days?|weeks?|months?)\b|\bdeadline\b/i, 'The full list may not fit. Agree what can wait for a later version.');
  add('Open choices', 'medium', UNDECIDED, 'This can change cost and time. Agree who decides and by when.');
  return risks;
}
