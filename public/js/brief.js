import { CATEGORIES } from './words.js';

export const isConfirmed = (item) => item.status === 'confirmed' || item.status === 'user';

export const isSupplyDate = (item) => item.category === 'timeline' && Boolean(item.supplies);

// One row per category, so nothing is silently left out.
export function buildChecklist(items) {
  return CATEGORIES.map(([key, name]) => {
    const list = items.filter((item) => item.category === key && item.start !== -1
      && item.status !== 'superseded' && !isSupplyDate(item));
    const state = list.some((item) => item.status === 'unclear') ? 'Unclear'
      : list.some(isConfirmed) ? 'Confirmed'
      : list.length ? 'Needs review' : 'Missing';
    return { key, name, state };
  });
}

export function readiness(items) {
  const rows = buildChecklist(items);
  const count = (state) => rows.filter((row) => row.state === state).length;
  return `${count('Confirmed')} of ${rows.length} areas confirmed, ${count('Unclear')} unclear, ${count('Missing')} missing`
    + (count('Needs review') ? `, ${count('Needs review')} need review` : '');
}
