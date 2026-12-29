// Turns model proposals, or the rules alone, into the items shown on screen.
import { analyse } from './rules.js';

export const RULES_ONLY = 'Rules-only mode: nothing is confirmed automatically';

export function rulesOnly(original) {
  return analyse(original).map((item) => (item.status === 'confirmed'
    ? { ...item, status: 'review', reasons: [RULES_ONLY] }
    : item));
}

// Step 1: proposals are shown but none is trusted until the support check runs.
export function fromModel(original, proposals) {
  return proposals.map(({ category, quote, value }, id) => {
    const start = original.indexOf(quote);
    return { id, category, quote, value, start, end: start < 0 ? -1 : start + quote.length,
      status: 'review', reasons: ['Not checked yet'], locked: false };
  });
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
