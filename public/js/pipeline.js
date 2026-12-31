// Turns model proposals, or the rules alone, into the items shown on screen.
import { analyse } from './rules.js';
import { checkProposals, checkProposal } from './check.js';
import { readSentences } from './rules.js';
import { responsibility } from './who.js';


// Without the model, a sentence that passes the same checks in rules.js is Confirmed.
export function rulesOnly(original) {
  return analyse(original);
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
  // A rejected proposal must not hide a clear statement the rules found.
  const skipped = rulesOnly(original)
    .filter((rule) => !checked.some((item) => item.status !== 'review' && item.start < rule.end && item.end > rule.start
      // Hide a rule finding only if the model covered the same area, or the whole sentence.
      && (item.category === rule.category || (!rule.category && item.start <= rule.start && item.end >= rule.end - 1))))
    .map((rule) => (rule.locked ? rule
      : { ...rule, reasons: [...rule.reasons, 'Check this one yourself'] }));
  // The model may lower trust, never raise it. An actor counts only if the client wrote it.
  for (const item of checked) {
    const p = proposals.find((x) => x.quote === item.quote && x.category === item.category)
      ?? proposals.find((x) => x.quote === item.quote);
    if (!p || item.start < 0 || item.locked) continue;
    if (p.actor && item.quote.includes(p.actor)) item.who = /^(i|we)$/i.test(p.actor) ? 'Client' : p.actor;
    if (p.certainty && !['stated', 'excluded'].includes(p.certainty)) {
      item.certainty = p.certainty;
      // A qualifier is a label. History and "maybe one day" are not current requests.
      const label = { approximate: 'Approximate', preferred: 'Preferred', conditional: 'Conditional', undecided: 'Undecided' }[p.certainty];
      if (label) item.labels = [...new Set([...(item.labels || []), label])];
      else {
        if (item.status === 'confirmed') item.status = 'unclear';
        item.reasons = [...item.reasons, `Client wording is ${p.certainty.replace('_', ' ')}`];
      }
    }
  }
  return [...checked, ...skipped].map((item, id) => ({ ...item, id }));
}

export async function requestProposals(message, fetcher = fetch) {
  const response = await fetcher('/api/analyse', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ message }),
  });
  const data = await response.json().catch(() => ({}));
  const fail = (reason, code) => { throw Object.assign(new Error(`${reason} (code: ${code})`), { status: response.status }); };
  if (!response.ok) fail(data.error || 'The model could not be reached.', data.code || `http_${response.status}`);
  // Only a complete analysis may be shown as AI output.
  const complete = data.schema === 2 && data.findings?.length > 0 && Array.isArray(data.decisions) && Array.isArray(data.summary);
  if (!complete) fail('The server reply was not a complete analysis.', 'SCHEMA_VALIDATION_ERROR');
  return data;
}
