# Evaluations

## Labelled web-app reports against Ledgerly (15 Dec 2026)

30 reports in `samples/reports/`, each with an expected verdict in `samples/labels.json`, written by us against
the Ledgerly demo app. Reports 01 to 09 are the regression set (they also seed the judge demo). Reports 10 to 30
were written on 15 Dec in styles the parser had not been built for: lowercase raw requests, URLs inside sentences,
a markdown table, a Spanish report, a one-line "POST /path", AI-written inflated claims, and claims about bugs the
app does not have. Their labels were committed (6f000e3) before Velidra ran on any of them.

Each report is checked as reported; IDOR reports again after the tenant deploys the fix; data-changing reports
again after a person approves. That gives 28 checks across the 21 new reports.

| Run | Correct as reported | All checks | False "Reproduced" | Duplicate groups merged |
|---|---|---|---|---|
| **First run on unseen reports** (`results/labelled-baseline-2026-12-15.json`) | **11 of 21** | 13 of 28 | **0** | 0 of 3 |
| After fixing the parser from those misses (`results/labelled.json`) | 21 of 21 | 28 of 28 | 0 | 3 of 3 |

How to read this:
- **The first row is the honest accuracy figure.** All 10 misses failed safely: Velidra said it needed a concrete
  request or could not name the class, and asked. None was a wrong verdict.
- **The second row is not a held-out score.** We changed the parser after seeing those misses (lowercase methods,
  URLs and tables in prose, "changed it to 1042", everyday and Spanish wording for someone else's data, CSRF and
  clickjacking named as browser-only). Each change is a general rule with its own test in
  `packages/core/test/prose.test.ts`, not a match on a specific report, but the set is now part of development.
- **The property that held on every run:** no report was ever marked "Reproduced" unless the demo app really had
  the bug. That is asserted by the test, so a future change that breaks it fails the build.
- Limits: one demo app, three planted bugs, reports written by us. The curl list below is the outside check.

Reproduce: `pnpm --filter @velidra/demo-invoices exec vitest run test/eval.test.ts` (writes `results/labelled.json`).

## Real AI slop: curl's public list (run 14 Dec 2026, rerun 15 Dec after the parser changes: unchanged)

Source: the 49 reports curl's maintainer lists as AI slop submitted to its HackerOne program
(https://gist.github.com/bagder/07f7581f6e3d78ef37dfbfc81fd1d1cd; entry 46 is absent from the list).
Report text is fetched from HackerOne's public report pages into `eval/external/` (git-ignored: the
text belongs to its authors). `eval/results/curl-slop.json` holds only ids, our outcome and reason, and timing.

Reproduce: fetch the reports (see `apps/demo-invoices/test/external-eval.test.ts`), then
`pnpm --filter @velidra/demo-invoices exec vitest run test/external-eval.test.ts`.

| Outcome | Reports |
|---|---|
| Marked "Reproduced" | **0 of 49** |
| Sent straight to a person, with the class named (memory safety, SSRF, path traversal, weak crypto and others) | 44 |
| Needs input: asked the reporter for a concrete request (vague claims with no request) | 5 |
| Slowest decision | under 50 ms on a laptop (no model anywhere in Velidra) |

What this shows and what it does not:
- It is a **safety** check: on known slop, Velidra never claims a reproduction and always says why it stopped.
- It is **not** an accuracy figure. These reports target a C library, not a web app, so Velidra could not have
  replayed them in any case. Accuracy is measured on the labelled web-app set against Ledgerly.
- It found a real gap. The first run asked for a request on 27 of 49, because memory-safety claims were not
  recognised as out of scope. The classifier now names them (regression test in `packages/core/test/plan.test.ts`),
  so the triager gets the reason instead of a question.
