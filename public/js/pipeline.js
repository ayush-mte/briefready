// Turns model proposals, or the rules alone, into the items shown on screen.
import { analyse } from './rules.js';
import { checkProposals } from './check.js';

export const RULES_ONLY = 'Rules-only mode: nothing is confirmed automatically';

export function rulesOnly(original) {
  return analyse(original).map((item) => (item.status === 'confirmed'
    ? { ...item, status: 'review', reasons: [RULES_ONLY] }
    : item));
}

// The model proposes; check.js decides. Sentences the model skipped are still
// shown, from the rules, and are never confirmed.
export function fromModel(original, proposals) {
  const checked = checkProposals(original, proposals);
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
