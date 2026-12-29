import { CATEGORIES } from './words.js';

export const isConfirmed = (item) => item.status === 'confirmed' || item.status === 'user';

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
  return lines.join('\n');
}
