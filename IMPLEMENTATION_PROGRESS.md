# Progress ledger (31 Dec 2026)

## Confirmed
- The "INCOMPLETE AUTOMATIC DRAFT" header dates from commit a8e7502. From then on the draft renders only after a failed analysis and a click on "Show a basic draft instead".
- response_format as an array is valid (Google's May 2026 migration guide, updated 27 Oct 2026). Not the bug.
- gemini-3.8-flash is used in Google's own examples.
- Bad API key was likely to be reported as a request/model problem (Google returns 400). Fixed; not yet seen live.

## Not established
- WHY the production request failed. Needs the on-screen code or the Vercel "analyse failed" log line.
- Whether Gemini accepts this schema (4619 bytes, 60 properties, depth 3). Google says very large or deep schemas may be rejected.
- Which commit production is running.

## Changed
- api/analyse.js: error classes and stages, one retry for 500/502/503/504 and dropped connections, config checks, safe success/failure logs, Vertex fallback keeps the first error.
- public/js/pipeline.js, app.js, index.html: only a complete, traceable schema 2 reply is shown as AI; "AI analysis completed" note.
- public/js/engine.js: an open decision with the same topic as a conflict is not asked twice.
- eval/diagnose.js, eval/benchmarks/run.js, package.json, .gitignore, README.md: live smoke and eval commands, saved results, human scoring sheet.
- tests/reliability.test.js (9 new), tests/api.test.js (updated for new diagnostic fields and codes).

## Results
- Mocked: 124/124 pass (baseline 115/115). No build or lint step is configured.
- Browser (faked API, 375 px): success, provider failure, untraceable and incomplete replies behave correctly.
- Live: NOT VERIFIED. No key; sandbox cannot resolve Google or Vercel hosts. No scores for any scenario.

## Open
- Live smoke test, then healthcare, food delivery and EdTech runs with human scoring.
- Prompt and analysis quality work (Parts 4 to 6, 8): not started, waits for real output.
- Automated 100-point grader: not built; run.js records a human rubric instead.
- Readiness shows "Testing and sign off" ready while scope decisions are open (pinned by tests/bakery.test.js). Owner decision.
- npm audit: zod 3.25.76 has a high severity advisory (memory use on oversized constrained collections); fix is a major upgrade.
- The mission's healthcare description mixes eval/benchmarks/healthcare.txt and the home healthcare case in scenarios.js. Neither was changed.
