# BriefReady

BriefReady turns one client message into an editable draft brief. It separates what was said from what is unclear or missing, and drafts questions for the client.

**Core rule: the LLM proposes; deterministic code decides what may be Confirmed.**

Live link: https://briefready-nine-pi.vercel.app/ (see "Deploy" for how to check which version it shows)

Repository: https://github.com/ayush-mte/briefready

Solo entry: Ayush Yadav. CodeOfDuty Hackathon, Round 2.

## Setup

Needs Node.js 20 or newer.

```
npm install
GEMINI_API_KEY=your-key npm start    # http://localhost:3000
npm test                                # no key needed, the model is faked
```

Without a key the app runs in rules-only mode: sentences that pass the word-rule checks are Confirmed, and everything else is held.

| Environment variable | Use |
|---|---|
| `GEMINI_API_KEY` | Required for the model. Server only; never sent to the browser. |
| `GEMINI_MODEL` | Model ID. Set it to `gemini-3.8-flash` (also the default). |
| `GEMINI_THINKING` | Optional thinking level, default `medium`. |

## Deploy (Vercel)

1. Project Settings, General: **Root Directory** must be empty (the repository root), Framework Preset "Other".
2. Settings, Environment Variables: add `GEMINI_API_KEY`, `GEMINI_MODEL=gemini-3.8-flash`.
3. Push to `main`, or redeploy. Environment variable changes need a new deployment.
4. Review your Google AI Studio usage and quotas. The app's rate limit is not a spend limit.

The latest version has a "Words to clarify" section after a review and a privacy note that mentions Google Gemini.

## Architecture

```
Browser                                   Vercel function api/analyse.js
message ─────────── POST /api/analyse ──► limits ► Google Gemini Interactions API (structured output) ► Zod
        ◄────────── items, questions, risks, ideas
check.js      four checks decide Confirmed / Unclear / Needs review
conflicts.js  contradictions        flags.js  vague and Hinglish words
app.js        page flow             views.js, tree.js           result sections and requirement tree
who.js        who is responsible    documents.js, summary.js    the two documents
labels.js     how definite          topics.js, questions.js     one question per topic
```

The four checks:

| Check | Question | If it fails |
|---|---|---|
| 1 | Is the quote an exact span of the message? | Needs review: "not in the client's words" |
| 2 | Is the value copied from inside the quote? | Needs review: "not in the client's words" |
| 3 | Is the whole sentence free of vague words, questions, history and unexpected negation? | Unclear, for example "vague" or "negated" |
| 4 | Does the quote have a cue for its category, outside flagged words? | Needs review |

A qualifier does not hold a statement back. It is shown as a label (Approximate, Preferred, Conditional, Optional, Future phase, Undecided), and labelled statements are listed apart from plain confirmed ones.

Client questions are built one per topic (`topics.js`), so a subject is asked about once. Some carry a suggested default for the client to approve or reject. Ordering, marketplace and booking requests also get operational questions. These are word rules: they will miss topics worded in unexpected ways.

Instruction-like sentences are never confirmed. Code, not the model, works out Missing areas.

## Main technical decisions

- **The model only proposes.** It returns requirements (category, quote, value, certainty), questions with reasons, risks and ideas. It returns no status, and extra fields are rejected. Questions, risks and ideas are never Confirmed; `advice.js` removes duplicates, markdown and unwritten numbers. Code also raises its own data protection, budget and timeline risks.
- **No second "already answered" call.** It was not added because no real-model test can yet show that it helps.
- **Limit of the checks.** Code cannot tell whether a model question is already answered, or whether a risk is true. Read them before sending.
- **Checks run in the browser** as plain functions, so they are unit tested without a model. The server only returns proposals.
- **Structured outputs** (`response_format`) plus Zod, which also enforces the length limits the API does not. A cut-off or refused reply is an error.
- **No temperature, no tools.** Thinking level is `medium` by default, `max_output_tokens` is 32,000.
- **Errors.** Failures are classified (for example `AUTHENTICATION_ERROR`, `QUOTA_ERROR`, `TIMEOUT`) with the stage they happened in. Server errors and dropped connections are retried once.
- **Untrusted input.** The message sits between tags with a random name, so it cannot close them itself.
- **Limits.** 10,000 characters; 5 requests per minute per address and 30 per server instance.
- **Failure.** If the model call fails, the page shows the reason and offers Try again. The keyword draft appears only when the user asks for it, and both documents are marked incomplete.
- **Nothing is silently dropped.** Sentences the model did not list are still shown, unconfirmed.
- **Code adds one thing itself:** a "client will send this" item and date, if the model left it out. It faces the same four checks.
- Pasted text is inserted with `textContent`, under a Content Security Policy.

## Three improvements

1. **Support check:** the four checks, with the reason shown on each held item.
2. **Contradiction alerts:** numbers with the same unit, dates, budgets, urgency, mobile or desktop only, and features both asked for and excluded. Both quotes are shown side by side; neither counts as confirmed until you choose.
3. **Hinglish flags (experimental):** a short phrase list, highlighted, each with a polite question.

## AI, libraries and services

- **In the app:** Google Gemini Interactions API, model `gemini-3.8-flash`, called with plain `fetch`. One library: Zod 3.25.76. Gemini is called through the Interactions REST API with `store: false`. No datasets; word lists and sample messages were written for this project.
- **Tools:** Node's built-in test runner; headless Chrome with Playwright for browser checks.
- **Services:** GitHub and Vercel.
- **Cost:** about $0.001 per review at 3,000 input and 1,500 output tokens at $0.10 and $0.50 per million. Token use has not been measured.

## Testing

What was checked:

- `npm test`: 98 tests pass, including one for each reported bug and the twelve request types in `tests/handover.test.js`. The model is faked in every test.
- Headless Chrome at 375 px: no sideways scrolling; every enabled button, text box and menu could be reached with Tab and showed a focus outline; pasted HTML stayed as text; no sideways scrolling after the audit fixes.
- `node eval/run.js` (rules only, 10 development messages): 0 wrong among unlabelled confirmed items, 22 of 22 stated requirements found, 2 of 2 planted contradictions, 2 of 2 vague words. The messages and labels were written by the same AI that wrote the code, so these figures are not independent evidence.

**Not done:** no call to the real model, so there are no model accuracy, latency or cost results; no real phone, Safari or screen reader; the 10 unseen messages; user testing.

For live model checks see "Analysis engine" below. `node eval/run.js` scores the keyword draft only.

## User testing and feedback

None recorded yet. The empty template is `USER_FEEDBACK.md`.

## Known limitations

- An exact quote does not prove the meaning was understood. A wrong category or unfamiliar wording can pass.
- Words lists are English and short. Sarcasm, earlier conversations and Devanagari text are not handled.
- Holding back is preferred: words such as "was", "had" or "remove" hold a sentence even when it is a real request.
- Contradictions across different units or date styles ("5 March" and "next week") are missed. Page counts for two different things can raise a false alert.
- Greeting, sign-off and responsibility detection are pattern based and will miss some forms.
- The rate limit is kept in memory, so each server instance counts separately.
- Instruction-like text written in new ways may not be recognised as such.
- Work is lost on refresh.

## Changes from the Round 1 plan

| Planned | Built | Reason |
|---|---|---|
| Next.js, TypeScript, Tailwind | Vanilla JS front end and one Vercel serverless function | The vanilla front end already worked; rewriting it in the build window added risk and no user benefit |
| Anthropic SDK style integration | Plain `fetch` | One request type; one less dependency |
| Delimiters escaped | Randomly named delimiters | Escaping would change the text and break exact quotes |
| Temperature not set | Same | |
| 20 test messages, 10 unseen | 10 development messages; 10 unseen still to be written | Must be written by someone who did not write the code |
| 8-10 interviews | Not run | No findings are claimed |
| User trials | Not run | Template added |
| Rules-only mode confirms nothing | Rules-only confirms sentences that pass the checks | Clear requests were otherwise shown as unconfirmed when the model failed |
| Four checks | Also hold history ("our old site had") | Found while testing |

## Roadmap

Run the unseen test set and user trials, add client answers back into a review, compare more date forms, and widen Hinglish phrases using real examples collected with consent.

## Contribution and AI disclosure

**Ayush Yadav (solo):** problem research and Round 1 plan, scope and priority decisions including the Round 2 specification and bug list, repository and deployment.

**Claude (Anthropic),** an AI assistant, also added the model questions, risks and ideas, the rules-mode fixes and their tests. It wrote the application code, tests, development test messages and draft documentation at the participant's direction, and ran the checks above. AI tools were also used for Round 1 research and drafting. No code was taken from other BriefReady projects.

## Analysis engine (schema 2)

This section replaces earlier descriptions of rules deciding what the model may confirm.

- Gemini classifies each statement, finds conflicts, applies a sufficiency gate, recommends and asks.
- `public/js/engine.js` checks quotes against the message, drops invented amounts and duplicate questions, lists unclassified sentences and computes readiness from what each open decision blocks. It does not reclassify meaning.
- The keyword draft is shown only on request and is marked incomplete.
- `npm test` uses mocked replies. Conflicts and client questions come from one `decisions` list. Live quality over 13 scenarios: `GEMINI_API_KEY=... node eval/benchmarks/run.js --show`. It has no mocked mode.

### Mocked tests and live tests

| Command | Calls Gemini? | What it shows |
|---|---|---|
| `npm test` | No, all replies are faked | Our request, validation, errors and engine behaviour |
| `GEMINI_API_KEY=... npm run smoke:live` | Yes, one small request | The key, model and request format work |
| `GEMINI_API_KEY=... npm run eval:live` | Yes, every scenario | Real output, saved to `eval/results/` for human scoring |

Optional variables for both live commands: `GEMINI_MODEL`, `GEMINI_THINKING`.

If the API rejects a request, `npm run isolate` sends synthetic requests that change one thing at a time and prints which one fails.
`GET /api/analyse` checks configuration only; `liveVerified` is always `false` there.

## How the two engines combine

Gemini and the word rules read the same text at the same time. `public/js/hybrid.js` merges them into one set of questions and one brief. The rules add figures and denials the model did not quote (never as confirmed), flag readings they disagree with, and add contradictions and unapproved amounts. Their template questions appear only in the internal brief. If Gemini fails you get a labelled word-rule draft; if the rules or the merge fail you get a labelled AI-only result.

`npm run eval:compare` compares rules-only, AI-only and hybrid on the benchmark messages. Without `GEMINI_API_KEY` it reports rules-only.
