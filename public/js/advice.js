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
  const questions = keep((data.questions || []).map((q) => ({ text: clean(q.text), why: clean(q.why), priority: q.priority, choices: [] })), (q) => q.text)
    .sort((a, b) => RANK[a.priority] - RANK[b.priority]);
  return { questions, risks: keep((data.risks || []).map(clean), String), ideas: keep((data.ideas || []).map(clean), String).slice(0, 3) };
}

export const UNDECIDED = /\b(?:(?:have not|haven['’]t|not yet) (?:yet )?(?:finali[sz]ed|decided|chosen)|not (?:finali[sz]ed|decided)|undecided|to be decided)\b/i;
export const HEALTH = /\b(health\w*|patients?|medical|clinic|hipaa|gdpr|data protection)\b/i;

// Raised by code in both modes, so they do not depend on the model.
export function codeRisks(original) {
  const risks = [];
  if (HEALTH.test(original)) risks.push('Data protection: this may involve health or personal data. Confirm which law applies and who is responsible for compliance before you quote.');
  if (/\bbudget\b|[$₹]\s?\d/i.test(original)) risks.push('Budget: check that it covers every feature, testing, hosting and paid services. Price a smaller first version if it does not.');
  if (/\b(launch|deadline|within \w+ (?:days?|weeks?|months?))\b/i.test(original)) risks.push('Timeline: check that the full list fits the date. Agree what can wait for a later version.');
  if (UNDECIDED.test(original)) risks.push('Open choices: undecided items can change cost and time. Agree who decides them and by when.');
  return risks;
}
