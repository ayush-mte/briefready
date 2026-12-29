// Turns model proposals, or the rules alone, into the items shown on screen.
import { analyse } from './rules.js';
import { checkProposals, checkProposal } from './check.js';
import { readSentences } from './rules.js';
import { responsibility } from './who.js';

import { RULES_ONLY, isPickedUp } from './words.js';
export { RULES_ONLY, isPickedUp };

export function rulesOnly(original) {
  return analyse(original).map((item) => (item.status === 'confirmed'
    ? { ...item, status: 'review', reasons: [RULES_ONLY] }
    : item));
}

// The model proposes; check.js decides. Sentences the model skipped are still
// shown, from the rules, and are never confirmed.
export function fromModel(original, proposals) {
  const checked = checkProposals(original, proposals);
  // A supply date is added by code if the model left it out, and faces the same checks.
  for (const { start, text } of readSentences(original)) {
    const duty = responsibility(text);
    if (!duty?.supplies) continue;
    for (const category of duty.due ? ['content', 'timeline'] : ['content']) {
      const listed = checked.some((i) => i.category === category && i.start >= start && i.start < start + text.length);
      // Reuse the model's quote from the same sentence, so it is not listed twice in two forms.
      const sibling = checked.find((i) => i.start >= start && i.start < start + text.length
        && (!duty.due || i.quote.includes(duty.due)));
      const quote = sibling?.quote ?? text;
      if (!listed) checked.push(checkProposal(original, { category, quote, value: quote }));
    }
  }
  const skipped = rulesOnly(original)
    .filter((rule) => !checked.some((item) => item.start < rule.end && item.end > rule.start))
    .map((rule) => (rule.locked ? rule
      : { ...rule, reasons: [...rule.reasons.filter((r) => r !== RULES_ONLY), 'The model did not list this'] }));
  return [...checked, ...skipped].map((item, id) => ({ ...item, id }));
}

export async function requestProposals(message, fetcher = fetch) {
  const response = await fetcher('/api/analyse', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ message }),
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok || !Array.isArray(data.items)) throw new Error(data.error || 'The model could not be reached.');
  return data;
}
