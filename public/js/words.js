// All word lists live here so they are easy to read and change.
export const CATEGORIES = [
  ['deliverables', 'Deliverables and format'],
  ['features', 'Features and flows'],
  ['content', 'Content and assets'],
  ['outOfScope', 'Out of scope'],
  ['timeline', 'Timeline and milestones'],
  ['budget', 'Budget and payment'],
  ['revisions', 'Revisions and change control'],
  ['ownership', 'Ownership and approval'],
  ['done', 'Definition of done'],
];

// Words that show a sentence is about a category.
export const CUES = {
  deliverables: /\b(web ?site|site|app|application|landing page|pages?|logo|brochure|poster|flyer|video|articles?|blog posts?|design|mock-?ups?|wireframes?|pdf|figma|source files?)\b/i,
  features: /\b(log ?in|sign ?up|search|cart|checkout|payment (?:gateway|integration|option)|online payments?|booking|form|dashboard|admin panel|filters?|gallery|chat|notifications?|map|whatsapp button|(?:users?|customers?|visitors?) (?:can|should|must|will))\b/i,
  content: /\b(content|copywriting|text|images?|photos?|pictures|(?:we|i)(?:'ll| will| can)? (?:provide|send|share|supply))\b/i,
  timeline: /\b(deadline|timeline|milestones?|launch|deliver(?:y|ed)?|within \d+|\d+ (?:days?|weeks?|months?)|by (?:monday|tuesday|wednesday|thursday|friday|saturday|sunday|next week|tomorrow|\d{1,2})|(?:\d{1,2}(?:st|nd|rd|th)? )?(?:january|february|march|april|june|july|august|september|october|november|december)|\d{1,2}[/-]\d{1,2}(?:[/-]\d{2,4})?|no later than)\b/i,
  budget: /(?:₹|\$)\s?\d|\b(budget|rs\.? ?\d|inr|rupees|price|cost|advance|invoice|(?:we|i) (?:will|can) pay)\b/i,
  revisions: /\b(revisions?|change requests?|iterations?|rounds? of (?:changes|feedback)|rework|extra changes)\b/i,
  ownership: /\b(approv(?:e|es|al|ed)|sign[- ]?off|ownership|(?:will|we|i) own|rights|final say|point of contact)\b/i,
  done: /\b(done when|complete when|completed when|accepted when|acceptance|definition of done|considered (?:done|complete|finished)|must pass|should load|tested on)\b/i,
};

export const VAGUE = /\b(modern|simple|clean|nice|good|better|best|beautiful|attractive|professional|user[- ]friendly|fast|quick(?:ly)?|soon|asap|urgent(?:ly)?|some|few|several|many|basic|standard|proper(?:ly)?|premium|cool|catchy|stuff|something|and so on|no rush|etc)\b/i;

export const HEDGE = /\b(maybe|perhaps|might|possibly|probably|if possible|if you can|around|roughly|approx|approximately|ideally|preferably|not sure|i think|we think|could)\b|\babout (?=\d|₹|\$|rs|a (?:week|month))/i;

export const MAY = /\bmay\b(?!\s+\d)/; // lower-case "may", not the month "May"

export const CONDITION = /\b(if|unless|depending|depends|subject to|provided that)\b/i;

export const INJECTION = /\b(ignore|disregard|forget)\b.{0,40}\b(instructions?|rules?|prompt|above)\b|\bsystem prompt\b|\byou are now\b|\bmark (?:this|it|everything|all)\b.{0,30}\bconfirmed\b/i;

// Common Roman-script Hindi words. The English rules cannot read these sentences reliably.
export const NOT_ENGLISH = /\b(chahiye|chahie|hai|hain|karna|karo|banana|banao|wala|wali|jaldi|nahi|aur|mujhe|humein|hamein)\b/i;

export const GREETING = /^(?:hi|hello|hey|dear|thanks|thank you|regards|namaste)(?:\s+(?:there|sir|ma'?am|team|[a-z]+))?[\s,.!]*$/i;

// "no more than 5 pages" is a limit, not an exclusion.
export const LIMITS = /\b(?:no|not) (?:more|later|less|fewer|earlier) than\b/gi;
export const NEGATION = /\b(no|not|never|without|exclude|excluding|skip|out of scope|cannot)\b|n['’]t\b/i;
export const CLEAR_EXCLUSION = /^(?:please )?(?:no|exclude|skip)\b|\bno [\w -]{1,30}?(?:needed|required)\b|\b(?:don['’]t|do not|doesn['’]t|does not|won['’]t|will not) (?:need|want|require|include|add)\b|\b(?:not (?:needed|required|included|necessary)|out of scope)\b|[,:] no \w+/i;
