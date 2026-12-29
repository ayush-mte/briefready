// Follow-ups for something that was asked for but is missing a detail needed to build it.
import { isConfirmed } from './brief.js';

const NAMED_PAGES = /\b(home|about|contact|menu|gallery|services|products|blog|faq)\b[^.]*,/i;

export function detailQuestions(items, conflicts = []) {
  const all = items.filter((item) => item.start !== -1).map((item) => item.quote).join(' ');
  const sure = items.filter(isConfirmed).map((item) => item.quote).join(' ');
  const result = [];
  const ask = (priority, text) => result.push({ priority, choices: [], text });
  const pages = sure.match(/\b(\d+|two|three|four|five|six|seven|eight|nine|ten)[- ]pages?\b/i);
  if (pages && !NAMED_PAGES.test(all) && !conflicts.some((c) => /pages/.test(c.label))) {
    ask('Important', `What should the ${pages[1]} pages be?`);
  }
  if (/\b(form|booking|book a)\b/i.test(sure) && !/\bform (?:with|asking|collecting)\b|\bfields?\b/i.test(all)) {
    ask('Important', 'Which details should the form or booking collect?');
  }
  if (/\b(form|booking|book a)\b/i.test(sure) && !/\bconfirmation\b|\breach(?:es)? (?:our|my)\b|\bnotif/i.test(all)) {
    ask('Important', 'What should happen after someone submits it, for you and for them?');
  }
  if (/\b(cart|checkout)\b/i.test(sure)) {
    if (!/\b(shipping|delivery charges?|pick ?up)\b/i.test(all)) ask('Critical', 'How should shipping be handled and charged?');
    if (!/\b(gst|tax(?:es)?)\b/i.test(all)) ask('Important', 'Should tax such as GST be calculated at checkout?');
    if (!/\b(manage orders|order management|admin)\b/i.test(all)) ask('Important', 'How do you want to see and manage orders?');
  }
  return result;
}
