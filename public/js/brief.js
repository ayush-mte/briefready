import { CATEGORIES } from './words.js';

export const isConfirmed = (item) => item.status === 'confirmed' || item.status === 'user';

// One row per category, so nothing is silently left out.
export function buildChecklist(items) {
  return CATEGORIES.map(([key, name]) => {
    const list = items.filter((item) => item.category === key);
    const state = list.some((item) => item.status === 'unclear') ? 'Unclear'
      : list.some(isConfirmed) ? 'Confirmed'
      : list.length ? 'Needs review' : 'Missing';
    return { name, state };
  });
}

// Builds the brief from confirmed items only, using the client's own words.
export function buildBrief(items) {
  const lines = ['PROJECT BRIEF (draft)', 'Lines in quotes are the client\'s words.'];
  for (const [key, name] of CATEGORIES) {
    lines.push('', name.toUpperCase());
    const confirmed = items.filter((item) => item.category === key && isConfirmed(item));
    if (!confirmed.length) lines.push('- To be confirmed');
    for (const item of confirmed) {
      const note = item.status === 'user' ? ' (marked confirmed by me)' : '';
      lines.push(`- "${item.quote}"${note}`);
    }
  }
  lines.push('', 'DELIVERABLES CHECKLIST');
  const work = items.filter((item) => ['deliverables', 'features'].includes(item.category) && isConfirmed(item));
  const quotes = [...new Set(work.map((item) => item.quote))];
  if (!quotes.length) lines.push('[ ] To be confirmed');
  for (const quote of quotes) lines.push(`[ ] "${quote}"`);
  return lines.join('\n');
}
