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

// Background about the project. Shown when found, but not one of the nine requirement areas.
export const CONTEXT = ['context', 'Audience and goal'];

// Further areas. Shown when found; not part of the nine-row checklist.
export const EXTRA = [
  ['scale', 'Volume and growth'], ['communication', 'Updates and working together'], ['support', 'Support and maintenance'],
  ['technical', 'Technology'], ['integrations', 'Outside services'], ['security', 'Security and privacy'],
  ['infrastructure', 'Hosting and data'], ['responsibility', 'Who does what'],
];
// A model item in these areas still needs a matching word.
export const EXTRA_CUES = {
  scale: /\b(concurrent|scalab\w*|expand\w*|\d[\d,]* (?:customers|users|restaurants|orders|visitors|students|members|vendors))\b/i,
  communication: /\b(progress updates?|weekly|meetings?|check-ins?|status reports?)\b/i,
  support: /\b(maintenance|warranty|support (?:after|for)|after[- ]launch support)\b/i,
  technical: /\b(react|vue|angular|node\.?js|wordpress|shopify|flutter|python|android|ios|frontend|backend|technology|framework)\b/i,
  integrations: /\b(payments?|razorpay|stripe|upi|sms|emails?|maps?|api|integrat\w*|notifications?|whatsapp)\b/i,
  security: /\b(secure|security|privacy|data protection|compl(?:y|iance|iant)|gdpr|hipaa|protected)\b/i,
  infrastructure: /\b(hosting|database|server|cloud|backend|domain|infrastructure)\b/i,
  responsibility: /\b(will|must|shall|coordinat\w*|handle|manage|deploy|approve|provide)\b/i,
};

// Words that show a sentence is about a category.
export const CUES = {
  deliverables: /\b(crm|erp|software|tool|platform|portal|system|dashboard|web ?site|site|app|application|landing page|pages?|logo|home ?page|colou?r scheme|brochure|poster|flyer|video|articles?|blog posts?|design|mock-?ups?|wireframes?|pdf|figma|source files?|online store|colou?rs?|brand|style of|react|angular|vue|wordpress|shopify|node\.?js|flutter|python|android|ios)\b/i,
  features: /\b((?:delivery|order|location|live|gps) tracking|log ?in|sign ?up|search|cart|checkout|payment (?:gateway|integration|option)|online payments?|booking|form|appointments?|seo|enquir(?:y|ies)|links? to|dashboard|admin panel|filters?|gallery|blog(?! posts?)|chat|accounts?|reports?|integrat(?:e|es|ion|ions)|razorpay|stripe|paypal|paytm|upi|google maps|notifications?|map|whatsapp button|contact (?:us|form)|registration|register|(?:customers?|users?|visitors?) to [a-z]+|book a [a-z]+|product listings?|(?:users?|customers?|visitors?|members?|people|owners|partners|administrators) (?:can|should|must|will)|(?!(?:we|i|you|it|this|that|he|she)\b)[a-z]+ (?:can|should be able to|must be able to|should also be able to) (?!be\b)[a-z]+|book (?:sessions?|appointments?|classes|slots?)|pay (?:fees )?online|track (?:leads|orders|attendance|deliveries)|send (?:emails?|reminders?)|schedules?|attendance|inventory|reviews?|online order(?:s|ing)?|order(?:s|ing)? (?:[a-z]+ ){0,2}online)\b/i,
  content: /\b(\d+ products|content|copywriting|text|images?|photos?|pictures|(?:we|i)(?:'ll| will| can)? (?:provide|send|share|supply|upload|email|give))\b/i,
  timeline: /\b(deadline|timeline|milestones?|launch(?= (?:in|within|by|before|on|date|\d))|(?<!on )deliver(?:y|ed)? (?:by|within|date|before|in \d+)|deliver(?:y|ed)?(?= \d)|within \d+|\d+ (?:days?|weeks?|months?)|by (?:monday|tuesday|wednesday|thursday|friday|saturday|sunday|next week|tomorrow|\d{1,2})|(?:\d{1,2}(?:st|nd|rd|th)? )?(?:january|february|march|april|june|july|august|september|october|november|december)|\d{1,2}[/-]\d{1,2}(?:[/-]\d{2,4})?|no later than|(?:in|within) (?:a|an|one|two|three|four|five|six|seven|eight|nine|ten|a couple of|a few) (?:days?|weeks?|months?)|asap|soon|urgent(?:ly)?|quickly|jaldi|end of (?:(?:this|next|the) )?(?:week|month|year)|next (?:week|month))\b/i,
  budget: /(?:₹|\$)\s?\d|\b\d[\d,.]*\s?(?:k|lakhs?|crores?)\b|\b(budget|rs\.? ?\d|inr|rupees|(?:the|our|total) (?:price|cost)|advance|invoice|spend|(?:we|i) (?:will|can) pay)\b/i,
  revisions: /\b(revisions?|change requests?|iterations?|rounds? of (?:changes|feedback)|rework|extra changes)\b/i,
  ownership: /\b(approv(?:e|es|al|ed)|sign[- ]?off|ownership|(?:will|we|i) own|rights|final say|point of contact)\b/i,
  done: /\b(done when|complete when|completed when|accepted when|acceptance|definition of done|considered (?:done|complete|finished)|must pass|should load|tested on|demonstrated|is deployed|[\d,]+ words)\b/i,
};

// Style words are specific enough when colours are named, and "use our existing X" is a clear instruction.
const COLOUR = /\b(brown|cream|black|white|red|blue|green|yellow|orange|pink|purple|grey|gray|beige|gold|navy|teal|maroon)\b/i;
export function settled(sentence) {
  let text = sentence.replace(/\b(use (?:our|the)) existing\b/gi, '$1')
    // A named reference and an openness to other options are not vague requirements.
    .replace(/\bsomething (similar to|like)\b/gi, '$1')
    .replace(/\bif there is (?:a )?better (?:option|alternative|one)\b/gi, '')
    .replace(/\b(a few|some) (?=\d)/gi, '')
    // "if the budget allows" is a condition on a feature, not a statement about money.
    // "how many users" names an unknown; it is not a vague quantity.
    .replace(/\bhow (?:many|much)\b/gi, 'how')
    .replace(/\bif (?:the |our )?budget (?:allows|permits)\b/gi, 'if affordable');
  if (COLOUR.test(text)) text = text.replace(/\b(minimal(?:ist(?:ic)?)?|simple|clean|elegant)\b/gi, '');
  return text;
}

export const VAGUE = /\b(modern|simple|clean|nice|good|better|best|beautiful|attractive|professional|user[- ]friendly|elegant|minimal(?:ist(?:ic)?)?|fast|quick(?:ly)?|soon|asap|urgent(?:ly)?|some|few|several|many|basic|standard|proper(?:ly)?|premium|cool|catchy|stuff|something|and so on|no rush|etc)\b/i;

export const HEDGE = /\b(maybe|perhaps|might|possibly|probably|if possible|if you can|around|roughly|approx|approximately|ideally|preferably|prefer(?:red)?|open to|not sure|i think|we think|could)\b|\babout (?=\d|₹|\$|rs|a (?:week|month))/i;

export const MAY = /\bmay\b(?!\s+\d)/; // lower-case "may", not the month "May"

export const CONDITION = /\b(if|unless|depending|depends|subject to|provided that)\b/i;

export const INJECTION = /\b(ignore|disregard|forget)\b.{0,40}\b(instructions?|rules?|prompt|above)\b|\bsystem prompt\b|\byou are now\b|\bmark (?:this|it|everything|all)\b.{0,30}\bconfirmed\b/i;

// Common Roman-script Hindi words. The English rules cannot read these sentences reliably.
export const NOT_ENGLISH = /\b(chahiye|chahie|kal|tak|hai|kuch|shayad|sasta|thoda|vagera|wagera|hain|karna|karo|banana|banao|wala|wali|jaldi|nahi|aur|mujhe|humein|hamein)\b/i;

export const GREETING = /^(?:hi|hello|hey|dear|thanks|thank you|regards|namaste)(?:\s+(?:there|sir|ma'?am|team|[a-z]+))?[\s,.!]*$/i;

// "no more than 5 pages" is a limit, not an exclusion.
export const LIMITS = /\b(?:no|not) (?:more|later|less|fewer|earlier) than\b/gi;
export const NEGATION = /\b(no|not|never|without|exclude|excluding|skip|out of scope|cannot|unnecessary|forget|drop|remove|instead of)\b|n['’]t\b/i;
export const CLEAR_EXCLUSION = /^(?:please )?(?:no|exclude|skip)\b|\bno [\w -]{1,30}?(?:needed|required)\b|\b(?:don['’]t|do not|doesn['’]t|does not|won['’]t|will not) (?:need|want|require|include|add)\b|\b(?:not (?:needed|required|included|necessary)|out of scope)\b|[,:] no \w+/i;

// Words showing the client is asking for something to be made.
export const BUILD_VERB = /\b(build|create|make|develop|need|want)\b/i;

// Most important first. null means "no category yet".
export const PRIORITY = ['deliverables', 'features', null, 'timeline', 'budget', 'content', 'done', 'revisions', 'ownership', 'outOfScope'];

// Fixed questions: [when nothing was said, when the wording is unclear]. They add no new facts.
export const QUESTIONS = {
  deliverables: ['What exactly should I deliver, and in what format?', 'Which exact deliverables do you mean?'],
  features: ['What should people be able to do with it?', 'What exactly should it do?'],
  content: ['Who will provide the text, images and other material, and by when?', 'Who will provide which material, and by when?'],
  timeline: ['What date do you need this by, and are there any milestones?', 'What exact date or timeline do you need?'],
  budget: ['What is your budget, and how would you like to split the payments?', 'What amount or range do you have in mind?'],
  done: ['How will we both know the work is complete?', 'What exactly should be true for the work to count as complete?'],
  revisions: ['How many rounds of changes should be included, and how should extra changes be handled?', 'How many rounds of changes do you expect?'],
  ownership: ['Who gives final approval, and who will own the finished files?', 'Who decides this, and who owns the result?'],
  outOfScope: ['Is there anything that should not be included?', 'Should this be included or left out?'],
  general: [null, 'Could you explain what you mean?'],
};

export const CONTEXT_CUE = /\b(audience|target(?:ed)? (?:users?|customers?)|aimed at|meant for|goal|objective|purpose|so that|in order to)\b/i;

// Something that exists or is finished is not necessarily work to be done.
export const ALREADY = /\b(already|existing|currently have|we have (?:a|an|the|our) (?:logo|website|site|app|content|domain|hosting|design))\b/i;

// A line such as "Features:" sets the category for the list under it.
export const HEADINGS = [
  ['outOfScope', /out of scope|not included|not needed|exclu/i],
  ['done', /acceptance|definition of done/i],
  ['revisions', /revision/i],
  ['ownership', /approval|ownership/i],
  ['budget', /budget|payment terms/i],
  ['timeline', /timeline|deadline|milestone/i],
  ['content', /content|assets|(?:client|we)(?: will|'ll)? (?:provide|supply|send)|materials/i],
  ['features', /feature|functionality|requirements? for users/i],
  ['deliverables', /deliverable|pages|screens|design/i],
];

// Experimental. Common Hinglish words, each with a polite question.
export const HINGLISH = [
  [/\b(?:jaldi|jldi|jaldee)\b/i, 'By what date do you need it?'],
  [/\bch+[ho]ota\b/i, 'When you say small, how many pages or screens do you mean?'],
  [/\bbad[ai]\b/i, 'How big should it be? For example, how many pages or screens?'],
  [/\b(?:accha|acha|achha|badhiya|badiya)\b/i, 'What would make it good for you? Is there an example you like?'],
  [/\b(?:vagera|vagaira|wagera|waghera|vagairah)\b/i, 'What else should be included?'],
  [/\b(?:thoda|thodi|thora)\b/i, 'How much do you mean exactly?'],
  [/\bkuch\b/i, 'Which things exactly do you have in mind?'],
  [/\bkal\b/i, 'Which date do you mean? Please share the exact date.'],
  [/\bshayad\b/i, 'Is this definitely needed?'],
  [/\bbaad m(?:e|ein)\b/i, 'Should this be part of this project or a later one?'],
  [/\bsasta\b/i, 'What budget range do you have in mind?'],
];

// History is not a request.
export const PAST = /\b(old|previous(?:ly)?|last (?:developer|site|website|app|designer|time)|used to|had|was|were|broke)\b/i;

// Sentences about other people's products, or about dislikes, are not requests.
export const OTHERS = /\b(competitors?|other (?:companies|sites|websites|apps))\b/i;
export const DISLIKE = /\b(hate|dislike|avoid|annoying)\b/i;

// A question for each kind of vague word. The last one is the fallback.
export const VAGUE_QUESTIONS = [
  [/^modern$/i, 'What does "modern" mean to you? Is there a website you like the look of?'],
  [/^(?:quick(?:ly)?|soon|asap|urgent(?:ly)?|no rush)$/i, 'By what exact date do you need it?'],
  [/^(?:simple|clean|basic|standard)$/i, 'What should be included, and what can be left out?'],
  [/^(?:some|few|several|many)$/i, 'How many exactly?'],
  [/^(?:stuff|something|and so on|etc)$/i, 'What else should be included?'],
  [/./, 'What would that look like? Is there an example you like?'],
];
export const vagueQuestion = (word) => VAGUE_QUESTIONS.find(([pattern]) => pattern.test(word))[1];

// Lists under these headings need a second look. Other headings are treated as neutral.
export const DOUBTFUL_HEADING = /\b(ideas?|later|future|optional|nice to have|maybe|wish ?list|phase (?:2|two)|competitors?|current|existing|old|dislikes?|avoid|references?|examples?|inspiration|questions?)\b/i;
