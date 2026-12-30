// One entry per topic, so each subject is asked about at most once. A topic looks
// at everything the client wrote, not at one sentence. Suggestions are offered for
// approval and are never treated as requirements.
import { isConfirmed } from './brief.js';
import { UNDECIDED } from './labels.js';
import { DATA, JURISDICTION } from './advice.js';

const AMOUNT = /(?:₹|\$|\brs\.?|\binr)\s?\d[\d,.]*(?:\s?(?:k|lakhs?|crores?))?|\b\d[\d,.]*\s?(?:k|lakhs?|crores?|rupees)\b|\bbudget\b[^.\d]{0,30}\d[\d,.]*(?:\s?(?:k|lakhs?|crores?))?/i;
const DATE = /\b(?:within|in)(?: about| around)? (?:\d+|a|an|one|two|three|four|five|six|a few) (?:days?|weeks?|months?)\b|\bdeadline\b[^.\d]{0,20}\d|\b\d{1,2}(?:st|nd|rd|th)? (?:jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*|\b(?:january|february|march|april|june|july|august|september|october|november|december) \d{1,2}\b|\b\d{1,2}[/-]\d{1,2}[/-]\d{2,4}\b|\bby (?:next )?(?:monday|tuesday|wednesday|thursday|friday|saturday|sunday|week|month)\b|\b(?:end of|next) (?:week|month)\b/i;
const NAMED_PAGES = /\b(home|about|contact|menu|gallery|services|products|blog|faq)\b[^.]*,/i;
const PROVIDER = /\b(razorpay|stripe|paypal|paytm|upi|phonepe|cashfree)\b/i;

const clip = (text) => text.replace(/[.;,\s]+$/, '');

// Each topic returns nothing, or { gap, priority, text }. "gap" names what is still open.
export function topicQuestions(items, conflicts = []) {
  const live = items.filter((i) => i.start !== -1 && !i.locked && i.status !== 'superseded');
  const quotes = [...new Set(live.map((i) => i.quote))];
  // Excluded and later-phase work must not raise questions about building it now.
  const current = [...new Set(live.filter((i) => i.category !== 'outOfScope' && !i.labels?.includes('Future phase')).map((i) => i.quote))];
  const all = current.join(' ');
  const everything = quotes.join(' ');
  // The date a client will send material by is not the project deadline.
  const supplyOnly = new Set(live.filter((i) => i.supplies).map((i) => i.quote));
  const has = (category) => live.some((i) => i.category === category && !(category === 'timeline' && i.supplies));
  const clash = (category) => conflicts.some((c) => c.category === category);
  const find = (pattern) => quotes.find((q) => pattern.test(q));
  const result = [];
  const add = (gap, priority, text, choices = []) => result.push({ gap, priority, text, choices });
  const building = has('deliverables') || has('features');

  if (!building) add('What to build', 'Critical', 'What would you like me to make? For example: a website, an app or a logo.');
  if (!has('features') && !/\b(logo|poster|brochure|flyer|video|article|blog post)\b/i.test(all)) {
    add('Main features', 'Critical', 'What should visitors be able to do? For example: contact you, book or buy.');
  }

  if (!clash('budget')) {
    const money = find(AMOUNT);
    if (!money) add('Budget', 'Critical', 'How much would you like to spend? A rough range is fine.');
    else if (quotes.some((q) => /\b(around|about|approximately|roughly)\b/i.test(q) && AMOUNT.test(q))
      || /\b(increase|flexible|stretch)\b[^.]*\bbudget\b|\bbudget\b[^.]*\b(increase|flexible|stretch)\b/i.test(everything)) {
      add('Budget limit and running costs', 'Critical', `You mentioned ${money.match(AMOUNT)[0].replace(/^budget\D*/i, '').replace(/[.,]+$/, '')}. What is the highest total amount you can approve, and should it include running costs such as hosting and service fees? We suggest planning the first release within the amount you mentioned and listing running costs separately.`);
    }
  }
  if (!clash('timeline') && !quotes.some((q) => !supplyOnly.has(q) && DATE.test(q))) {
    add('Deadline', 'Critical', 'When do you need it? Please give a date.');
  }

  const apps = find(/\b(android|ios|mobile apps?|an app|need an app)\b/i);
  if (apps && live.some((i) => i.quote === apps && i.labels?.some((l) => ['Undecided', 'Future phase', 'Optional'].includes(l)))) {
    add('Mobile apps in the first release', 'Critical', 'Would you agree to start with a website that works well on phones for the first release, and plan mobile apps for a later phase?');
  }
  const infra = find(/\b(hosting|database|server|infrastructure)\b/i);
  const load = find(/\bconcurrent|at the same time\b/i);
  if ((infra && (UNDECIDED.test(infra) || /\brecommend|suggest/i.test(everything))) || (load && UNDECIDED.test(load))) {
    add('Hosting, database and expected load', 'Critical', `We suggest a setup sized for a modest first launch that can grow later. We would send you ${infra ? 'the hosting and database choice' : 'the plan'} with its expected monthly cost to approve. Do you agree${load ? ', and do you expect sharp peaks such as festivals or sales' : ''}?`);
  }

  const paying = /\b(online payments?|payment (?:gateway|integration|option)|pay (?:fees )?online|razorpay|stripe|upi)\b/i;
  if (paying.test(all)) {
    const named = everything.match(PROVIDER)?.[0];
    if (!named) add('Payment service', 'Important', 'Which payment service do you want to use? For example: Razorpay or UPI.');
    else if (/\b(prefer\w*|open to (?:alternatives|other))\b/i.test(find(PROVIDER))) {
      add('Final payment service', 'Important', `We suggest going ahead with ${named}, as you prefer. Do you agree, or would you like us to compare alternatives first?`);
    }
  }

  // Ordering and marketplace work needs these decided before it can be priced.
  const ordering = /\b(cart|checkout|place orders?|online order\w*|food order\w*|order(?:ing)? online|cash on delivery)\b/i.test(all);
  const delivers = /\b(deliver(?:y|ies)? (?:partners?|agents?|boys?|drivers?)|cash on delivery|home delivery|shipping)\b/i.test(all);
  const sellers = /\b(vendors?|sellers?|restaurant owners?|service providers?|marketplace|commission)\b/i.test(all);
  if (ordering && (delivers || /\b(cart|checkout)\b/i.test(all))) {
    const agents = /\bdeliver(?:y|ies)? (?:partners?|agents?|boys?|drivers?)\b/i.test(all);
    if (!/\b(delivery (?:charges?|fees?|zones?|areas?)|shipping (?:charges?|cost))\b/i.test(all)) {
      add('Delivery areas, charges and assignment', 'Critical', `Delivery: which delivery areas should the first release cover, and how should delivery charges be worked out?${agents ? ' How should orders be assigned to delivery people? We suggest offering each order to nearby available ones, first to accept takes it.' : ''}`);
    }
  }
  if (ordering) {
    if (!/\b(refunds?|cancel\w*)\b/i.test(all)) {
      add('Cancellation and refund rules', 'Critical', 'When can an order be cancelled, and who pays for refunds? We suggest free cancellation until the order is accepted. Do you agree?');
    }
    if (!/\b(gst|tax(?:es)?)\b/i.test(all) && !sellers) add('Tax on orders', 'Important', 'Should GST be added to the price when customers pay?');
    if (!delivers && !/\b(manage orders|order management|admin|dashboard)\b/i.test(all)) {
      add('Where orders are received', 'Important', 'Where would you like to see new orders? For example: email or an admin page.');
    }
  }
  if (sellers && ordering && !/\b(settlements?|payouts?|\d+\s?% commission)\b/i.test(all)) {
    add('Commission and seller payouts', 'Critical', 'How should commission be calculated, and how often should sellers be paid their share?');
  }
  if (/\bnotifications?\b/i.test(all) && !/\b(sms|whatsapp|email|push)\b/i.test(all)) {
    add('Notification channels', 'Important', 'Which notifications should go by SMS, email, WhatsApp or in the browser? Some of these have a cost per message. We suggest starting with email and in-browser alerts.');
  }

  // Features the client marked as "if possible" or similar: one question for all.
  const maybe = [...new Set(live.filter((i) => ['features', 'deliverables'].includes(i.category) && i.quote !== apps
    && i.labels?.some((l) => l === 'Conditional' || l === 'Optional') && !PROVIDER.test(i.quote)).map((i) => clip(i.quote)))];
  if (maybe.length) {
    add('Which optional features are in the first release', 'Important', `You wrote: ${maybe.join('. ')}.\nIs this essential for the first release? We suggest keeping it for a later phase unless it is essential.`);
  }

  const pages = all.match(/\b(\d+|two|three|four|five|six|seven|eight|nine|ten)[- ]pages?\b/i);
  if (pages && !NAMED_PAGES.test(everything) && !conflicts.some((c) => /pages/.test(c.label))) {
    add('Names of the pages', 'Important', `What should the ${pages[1]} pages be?`);
  }
  if (/\b(form|booking|book (?:a|sessions?|appointments?))\b/i.test(all)) {
    if (!/\bform (?:with|asking|collecting)\b|\bfields?\b/i.test(all)) add('Booking or form details', 'Important', 'What should the form ask for? For example: name, phone and date.');
    if (!/\bconfirmation\b|\breach(?:es)? (?:our|my)\b|\bnotif/i.test(all)) add('Confirmation messages', 'Important', 'After someone sends the form, should you and the customer get a message?');
  }

  if (!has('content') && building) add('Text and photos', 'Important', 'Who will give the text and photos?', ['I will give them', 'Please make them', 'Some of both']);
  if (!has('done') && !clash('done')) add('Definition of done', 'Important', 'What must work before you say the job is finished?');
  if (!has('revisions') && !clash('revisions')) add('Rounds of changes', 'Important', 'How many times would you like to ask for changes?', ['1', '2', '3']);

  if (DATA.test(everything)) {
    add('Data protection duties', 'Critical', JURISDICTION.test(everything)
      ? 'Which customer details must be stored? We suggest storing only what orders and accounts need, and leaving card details with the payment service. Do you agree?'
      : 'Which country are your users in, and which data protection rules must this follow?');
  }
  return result;
}
