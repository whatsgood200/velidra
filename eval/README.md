# Evaluations

## Real AI slop: curl's public list (run 14 Dec 2026)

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
| Sent to the model to ask for a concrete request (vague claims with no request) | 5 |
| Slowest decision | about 5 ms, no model call |

What this shows and what it does not:
- It is a **safety** check: on known slop, Velidra never claims a reproduction and always says why it stopped.
- It is **not** an accuracy figure. These reports target a C library, not a web app, so Velidra could not have
  replayed them in any case. Accuracy is measured on the labelled web-app set against Ledgerly.
- It found a real gap. The first run sent 27 of 49 to the model, because memory-safety claims were not
  recognised as out of scope. The classifier now names them (regression test in `packages/core/test/plan.test.ts`),
  which saves a model call per report and gives the triager the reason.
