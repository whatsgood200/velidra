# Claims a judge can check in two minutes

Line numbers are at commit 68a24f6 plus the docs commit that adds this file; they are rechecked at freeze. Run `pnpm -r test` to see the tests that pin these. The live tour is [JUDGES.md](../JUDGES.md).

## The verdict

| Claim | File | Line | Test or note |
|---|---|---|---|
| "Reproduced" only when the exploit response carries account B's marker and the control does not | `packages/core/src/runner.ts` | 81 | `packages/core/test/runner.test.ts` |
| Each class gets an exploit, a control and one assertion, built without a model | `packages/core/src/plan.ts` | 85 | `packages/core/test/plan.test.ts` |
| Bug classes that replaying cannot settle are named and sent to a person | `packages/core/src/plan.ts` | 17 to 39 | `plan.test.ts`, `prose.test.ts` |
| No false "Reproduced" on the labelled set, asserted on every run | `apps/demo-invoices/test/eval.test.ts` | 78 | writes `eval/results/labelled.json` |
| Reports of the same bug share a fingerprint, so duplicates are found without a model | `packages/core/src/fingerprint.ts` | 36 | `eval.test.ts` duplicate groups |

## Where requests may go

| Claim | File | Line | Test or note |
|---|---|---|---|
| Replays go only to the verified host | `packages/core/src/runner.ts` | 155 | `runner.test.ts`, `prose.test.ts` "never fetched" |
| Local names and private addresses are refused | `packages/core/src/runner.ts` | 159 to 160 | `runner.test.ts` |
| Redirects are not followed | `packages/core/src/runner.ts` | 147, 187 | `runner.test.ts` |
| A target is verified by a token file it serves | `apps/service/src/targets.ts` | 53 to 57 | `apps/service/test/triage.test.ts` "verification fails" |
| Credentials are redacted before evidence is stored | `packages/core/src/runner.ts` | 17, 169, 189 | `runner.test.ts` |

## Who may do what

| Claim | File | Line | Test or note |
|---|---|---|---|
| A data-changing request needs approval | `packages/core/src/runner.ts` | 25 | `apps/service/test/approval.test.ts` |
| Approval in the panel needs edit rights on the work item | `apps/forge/src/index.ts` | 73, 151 | checked live 14 Dec |
| The agent never runs a data-changing request without a verified approver; with no forwarded Jira token it hands approval to the panel | `apps/service/src/executor.ts` | 195 | `approval.test.ts` (6 cases) |
| Every service call carries a Forge Invocation Token, RS256 only, our app's audience | `apps/service/src/fit.ts` | 31, 45 | `apps/service/test/a2a.test.ts` (11 attacks) |
| The Jira site comes from the token, and every table is keyed by it | `apps/service/src/db.ts` | 31, 47 | `triage.test.ts` "another site cannot read" |
| Each site gets its own demo tenant | `apps/service/src/demo.ts` | 22 | `triage.test.ts` "another site's fix switch" |
| A reply reaches the reporter only when a person clicks **Post reply as comment** | `apps/forge/src/index.ts` | 80 | panel only, no agent path posts comments |

## What refuses, and where

| Bad input or action | Refused by | File | Line |
|---|---|---|---|
| A report pointing at another host | planner (answers Needs input, sends nothing) and runner egress check | `packages/core/src/report.ts`, `packages/core/src/runner.ts` | 29, 155 |
| A call without a valid Forge token | service | `apps/service/src/fit.ts` | 31 |
| A body over 256 KiB | service | `apps/service/src/app.ts` | 19, 77 |
| More than 300 replays a day from one site | service | `apps/service/src/db.ts` | 25, 72 |
| Approval from someone without edit rights | Forge resolver, agent | `apps/forge/src/index.ts`, `apps/service/src/executor.ts` | 73, 195 |
