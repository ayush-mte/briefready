# BriefReady

BriefReady turns one client message into an editable draft brief. It separates what was said from what is unclear or missing, and drafts questions for the client.

Live app: https://briefready-nine-pi.vercel.app/

Repository: [add your GitHub link]

Solo entry: Ayush Yadav. CodeOfDuty Hackathon, Round 2.

## Completed features

- Paste a request, or try four made-up samples. No login or key.
- Original message with highlighted, labelled quotes.
- Confirmed, Unclear, Missing and Needs review results across nine categories, plus audience and goal when stated.
- Move, confirm or delete items; warning before edits are overwritten.
- Readiness summary and checklist.
- Internal brief and client question document (up to 7 questions in Critical, Important and Optional groups).
- Copy, Markdown download and browser print-to-PDF for both documents.
- Basic versions of the three named improvements: support check, contradiction alerts, Hinglish flags.

## Architecture

A static website. All analysis runs in the browser with plain HTML, CSS and JavaScript. No server code, database or AI model is used by the app.

Message -> split.js -> rules.js (word lists in words.js) -> verify.js -> conflicts.js -> questions.js and documents.js -> screen (app.js) -> copy or export (export.js). brief.js works out the readiness summary.

## Main technical decisions

- Rules instead of a model: repeatable, no key or cost, and the text is not sent to an AI service.
- Quotes are cut from the original by position and checked for an exact match.
- Sentences with vague, uncertain, conditional or conflicting wording are kept out of Confirmed.
- Questions come from fixed templates, with the client's words quoted.
- Pasted text is inserted with textContent, and a Content Security Policy limits the page to its own files.

## APIs, models, data, libraries and services

- APIs and AI models in the app: none.
- Datasets: none. Word lists and sample messages were written for this project.
- Libraries and templates in the app: none. Tests use the Node.js built-in test runner; browser checks used Playwright; this PDF was made with ReportLab.
- Services: GitHub (code) and Vercel (hosting).

## Testing

17 automated tests passed. They cover vague, detailed, contradictory, very short, Hinglish, negated, empty, very long and instruction-like input, exact quotes and the question limit.

A headless Chromium browser at 375 px width checked errors, samples, copy, download, edit warnings and safe display of pasted HTML. No browser errors or sideways scrolling were seen.

Messages outside the first tests exposed wrong results: a competitor's features and a disliked feature were marked Confirmed. Both were fixed and added to the tests.

Not done: testing on a real phone or Safari, a keyboard-only or screen-reader check, and the 20-message hand-labelled evaluation planned in Round 1. No accuracy figure is claimed.

## User testing and feedback

No structured user testing has been recorded yet.

## Known limitations

- An exact quote does not prove the meaning was understood.
- Unfamiliar wording can be missed or put in the wrong category.
- Contradiction alerts cover page counts, some deadlines and budgets, urgency, and a few features both requested and excluded.
- Hinglish support is a short word list.
- Work is lost when the page is refreshed. Client answers cannot yet be loaded back for re-analysis.

## Changes from the Round 1 plan

| Planned | Built | Reason |
|---|---|---|
| Next.js, TypeScript, Tailwind | Plain HTML, CSS, JavaScript | Simpler to build and explain solo |
| Anthropic model proposes items | Browser rules only; optional Gemini mode deferred | Works without a key; accuracy fixes came first |
| Rules-only mode confirms nothing | Rules can confirm, with stated limits | Rules are now the main mode |
| Schema and Zod validation | Not needed yet | There is no model output to validate |
| Brief and question list | Two documents with downloads | The developer and client need different things |
| Contradiction and Hinglish features | Basic versions | Narrow scope, to be extended |
| 8-10 interviews before development | Not run | No findings are claimed |
| 20 labelled test messages | Not done | Automated examples used instead |

## Contribution and AI disclosure

Ayush Yadav (solo): problem research and Round 1 plan, scope and priority decisions, repository and deployment.

Claude (Anthropic), an AI assistant, wrote the application code, tests and draft documentation at the participant's direction, and ran the checks above. AI tools were also used for Round 1 research and drafting. No code was taken from other BriefReady projects.

## Three Round 3 improvements

- Stronger support check for hedges, negation and unsupported claims, measured on hand-labelled messages.
- Wider contradiction alerts, including milestones and conflicting page lists.
- Better Hinglish flags, tested with real anonymised phrases collected with consent.

Later ideas: load client answers and re-analyse, optional AI assist, then PDF and PowerPoint input.

## Run locally

```
npm start   # serves the public folder (downloads the "serve" tool on first use)
npm test    # runs the tests
```
