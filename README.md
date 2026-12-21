# Velidra

**Assign a vulnerability report in Jira. Velidra replays it and shows the proof.**

AI made bug reports free to write, but checking them still takes 30 to 60 senior minutes each. curl ended its bug bounty in January 2026 over AI slop, and Elastic received more reports in the first half of 2026 than in 2024 and 2025 combined. Velidra is a Jira agent that replays the reported request against a staging app (in this build, our Ledgerly demo) with two test accounts and a control request, then works out the verdict from the responses. No model decides it.

> **Maturity, stated up front.**
> - Runs: a Forge app (`rovo:agentConnector` agent, Velidra section on every work item, triage page, space settings page) plus the Velidra service on Cloudflare Workers with D1. Both are live in production; the full judge tour was run on a clean space through the install link on 16 to 19 Dec 2026.
> - Real: every replay is a real HTTPS request to Ledgerly, a small invoicing app we host with three planted bugs. Each Jira site gets its own copy, so one judge's "fix deployed" switch never changes another judge's demo.
> - Not in this build: connecting your own staging target (the settings page says so), and browser-only bug classes (stored or DOM XSS, CSRF, clickjacking), which Velidra names and sends to a person.
> - Limits: [docs/limits.md](docs/limits.md).

## Demo

| | |
|---|---|
| Install link and judge setup | [JUDGES.md](JUDGES.md) |
| Video (3:30) | https://youtu.be/oadsX3t5dfo |
| Claims with file and line | [docs/claims.md](docs/claims.md) |
| Accuracy measurement | [eval/README.md](eval/README.md) |
| Category and bonus | Apps for Software Teams · Best Agents (`rovo:agentConnector`) |

## The problem

Ama is the only product security engineer at a 120-person SaaS company. About 15 reports a week land in a Jira space. Many are AI-written: confident, formatted, "CVSS 9.8", and wrong. The only way to know is to reproduce each one by hand: set up two accounts, send the request, check whose data came back, and make sure the check means something. That is the expensive part, and it is the part Velidra does.

## What it does

1. A report arrives as a Jira work item. Ama picks **Agents > Velidra**, or clicks **Reproduce now** in the Velidra panel.
2. Velidra reads the request from the report (raw HTTP, curl, a URL in a sentence or a table) without a model, and names bug classes it cannot settle by replaying requests, such as SSRF, SQL injection or memory bugs.
3. It signs in as test account A (attacker) and account B (victim) on the verified staging target, sends the reported request as A, then sends a **control** request to check the result is specific. Requests that change data wait for someone with edit rights to approve them.
4. The panel shows the verdict, the exact requests and responses (credentials hidden), earlier reports of the same bug, and a draft reply that is posted only when a person clicks.

Verdicts: **Reproduced**, **Did not reproduce**, **Needs a person** (a named class Velidra cannot replay), **Needs input** (no concrete request), **Needs approval** and **Inconclusive** (the target misbehaved).

## Claims you can check

| Claim | Check it |
|---|---|
| The verdict comes from responses, not a model | `packages/core/src/runner.ts` line 81; there is no model call anywhere in this build |
| On 21 reports written after the parser, before any run: 11 correct, 0 false "Reproduced", every miss asked for a request | `eval/results/labelled-baseline-2026-12-15.json`, labels committed first in 6f000e3 |
| On curl's 49 published AI slop reports: 0 marked Reproduced, 44 sent to a person with the class named | `eval/results/curl-slop.json` |
| Requests go only to the verified host; private and local addresses are refused; redirects are not followed | `packages/core/src/runner.ts` lines 155 to 160, 147 |
| A data-changing request runs only after someone who can edit the work item approves it | `packages/core/src/runner.ts` line 25, `apps/forge/src/index.ts` line 73 |
| One Jira site cannot read or change another site's results or demo | `apps/service/test/triage.test.ts`, "attacks on triage" |

Full table with every refusal: [docs/claims.md](docs/claims.md).

## How it uses Forge and Rovo

| Module | What Velidra does with it |
|---|---|
| `rovo:agentConnector` (A2A 1.0, streaming) | Velidra is an assignable agent. Jira calls the Velidra service; it replays the report and answers in Agent sessions. Data-changing requests pause and are handed to the panel for approval |
| `jira:issueContext` (and `jira:issuePanel`) | The Velidra section on every work item, under **Apps > Velidra**: verdict, evidence tabs, duplicates, draft reply, **Run again** and **Approve and replay** |
| `jira:projectPage` | Triage queue: every checked report in the space, its verdict and which earlier report it duplicates |
| `jira:projectSettingsPage` | Choose the demo target, verify ownership, flip the demo fix switch, load sample reports |
| `endpoint` + `remotes` | Every call to the service carries a Forge Invocation Token. The service checks its signature and takes the Jira site from it, never from the request body |

## Architecture

```mermaid
flowchart LR
  jira[Jira work item] -- Agents > Velidra --> a2a[Velidra service<br/>A2A endpoint]
  panel[Panel, queue, settings<br/>Forge resolvers] -- invokeRemote + FIT --> api[Velidra service<br/>/forge routes]
  a2a --> triage[One triage path<br/>parser, plan, runner]
  api --> triage
  triage -- replay, verified host only --> target[Staging target<br/>Ledgerly demo]
  triage --> d1[(D1: targets, runs,<br/>fingerprints, daily cap)]
```

- `packages/core`: parser, classifier, plan builder, runner and fingerprints. Pure TypeScript, no network of its own.
- `apps/service`: Cloudflare Worker. Forge token check, A2A agent, `/forge` routes, D1 storage.
- `apps/forge`: the Forge app (UI Kit).
- `apps/demo-invoices`: Ledgerly, the demo target, with a keyed per-site fix switch.

The hardest decision: replays run in the service, not in Forge, because Forge egress must list hosts ahead of time and a customer's staging host is not known when the app is built. Both the agent and the panel call the same triage function, so they cannot disagree.

## Verification

| Suite | Result (19 Dec 2026) |
|---|---|
| `packages/core` (parser, classifier, runner, egress, prose parsing) | 37 passed |
| `apps/service` (triage, approval, Forge routes, A2A, daily caps, attacks) | 41 passed |
| `apps/forge` (panel view, module guard, duplicates, replies) | 31 passed |
| `apps/demo-invoices` (Ledgerly, labelled set, curl slop) | 24 passed, 4 live tests run with `LIVE=1` |

Run everything: `pnpm install && pnpm -r test`. Not tested automatically: the Jira UI itself (checked by hand through the production install, 16 to 19 Dec).

## Security and limitations

Threat model with every finding and its attack test: [docs/threat-model.md](docs/threat-model.md). Limits: [docs/limits.md](docs/limits.md).

- Not audited. Each deploy had a written abuse review and attack tests first.
- Velidra sends real requests. That is why it only targets a host whose owner proved control with a token file, only uses the project's test accounts, and waits for approval on anything that changes data.
- Each Jira site gets 100 checks a day and all sites together 3,000, counted before anything is sent or stored, so nobody can make Velidra spend without limit.
- Jira does not forward user credentials to the agent endpoint, so in-chat approval is not possible. The agent stops and hands approval to the panel, which checks edit rights.

## Built during the event, and what existed before

- **Built in the window (4 to 22 Dec 2026):** everything in this repository.
- **Pre-existing:** nothing. Open-source libraries only (`@a2a-js/sdk`, `hono`, `jose`, Forge SDKs).

## Licence

MIT. See [LICENSE](LICENSE).
