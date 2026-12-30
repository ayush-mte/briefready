// Twelve requests and what a good analysis of each must and must not do.
// The patterns check meaning roughly; read the printed output as well.
import { readFileSync } from 'node:fs';

const healthcare = readFileSync(new URL('./healthcare.txt', import.meta.url), 'utf8');
const bakery = `We need a 5-page website for our bakery. Users can order through a booking form. We will provide all photos and text. No login needed. Deliver by 20 January. Budget ₹25,000. Two rounds of revisions. Priya approves the final design. Work is complete when the form is tested on phones.`;

// ask: topics the output should raise. never: must not be asked or listed as a requirement.
export const SCENARIOS = [
  { id: 'bakery', message: bakery,
    confirmed: [/5-page|five.page/i, /form/i, /photos/i, /20 January/, /25,000/, /two rounds|2 rounds/i, /Priya/, /phones/i],
    ask: [/pages?\b/i, /quantity|product|item|cake/i, /pick.?up|collect|deliver/i, /confirm|enquir|acknowledg|notif/i],
    never: [/payment gateway|checkout|shopping cart|customer account|dashboard/i], maxQuestions: 6, conflicts: 0, noRisk: /budget (may|might|is) (not|too)/i },
  { id: 'restaurant platform', message: 'We want an app where many restaurants list their menus and customers order food for home delivery. Our own riders deliver. Customers pay online or cash. We earn a commission from restaurants.',
    ask: [/cancel|refund/i, /zone|area|radius|delivery (fee|charge)/i, /assign|rider/i, /commission|payout|settle/i], maxQuestions: 7 },
  { id: 'healthcare marketplace', message: healthcare,
    confirmed: [/must not access private patient medical records/i], ask: [/medical|report|document|record/i, /payment|collect/i, /mobile|app/i, /video/i], maxQuestions: 7, notReady: true, unapproved: /4 lakh/ },
  { id: 'education platform', message: 'We run a coaching institute. Students should watch recorded lessons and take tests online. Teachers upload videos. Parents want to see results. Some courses are paid.',
    ask: [/subscri|one.time|access|price|fee/i, /video|host|download|piracy/i, /teacher|permission|review/i, /parent/i], maxQuestions: 7 },
  { id: 'e-commerce', message: 'We want an online store to sell our handmade jewellery across India. Customers add items to a cart and pay online. We have about 200 products.',
    ask: [/shipping|courier/i, /return|refund|exchange/i, /stock|inventory|one of a kind/i], maxQuestions: 7 },
  { id: 'portfolio', message: 'I am a wedding photographer and need a portfolio website showing my work, with a way for couples to contact me.',
    ask: [/galler|categor|album/i, /contact|enquir|date/i], never: [/payment gateway|cart|admin dashboard|login/i], maxQuestions: 4 },
  { id: 'service booking', message: 'We want customers to book home cleaning visits online. We have 8 cleaners and serve one city.',
    ask: [/slot|time|schedul|clash|availab/i, /cancel|reschedul/i, /assign|cleaner/i, /pay/i], maxQuestions: 7 },
  { id: 'conflicting stakeholders', message: 'We need a booking site for our salon. It must launch in 60 days. The owner promised customers it will be live in 90 days. The manager wants online payment, but the owner says payment only at the salon.',
    conflicts: 2, notReady: true, maxQuestions: 7 },
  { id: 'approximate figures', message: 'We need a gym website with class booking and member accounts. Our budget is around ₹90,000 and we would like it in roughly two months.',
    approximate: [/90,000/, /two months/], never: [/exact (budget|date)/i], maxQuestions: 7 },
  { id: 'well defined', message: 'Build a one page website for our dental clinic with our name, services, address, map and a WhatsApp button. We will supply all text and photos by 5 March. No forms, no login. Budget ₹12,000, live by 20 March. One revision round. Dr Rao approves. Done when it loads correctly on phones.',
    never: [/booking form|payment|account/i], maxQuestions: 2, conflicts: 0, ready: true },
  { id: 'exclusions', message: 'We need an internal leave tracker for 30 staff. No mobile app. We do not want payroll or biometric integration. Managers approve leave. Email is not needed.',
    never: [/payroll integration\b(?! is excluded)|native app|email notification/i], excluded: [/mobile app/i, /payroll/i, /email/i], maxQuestions: 5 },
  { id: 'contradictory technical', message: 'The system must work fully offline and show live stock from all branches at every moment. Use WordPress, but no PHP. Some kind of reports.',
    conflicts: 1, notReady: true, ask: [/offline|sync|internet/i, /report/i], maxQuestions: 7 },
];
