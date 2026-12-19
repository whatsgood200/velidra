# Threat model: Velidra

Reviewed: 8 Dec 2026, for deployment v1 (Forge app, development environment, mock adapter). Reviewer: agent. Shown to Right: 8 Dec 2026 (in chat, before deploying).

Scope of v1: the Forge app only (issue panel, project settings page, resolvers, Forge KVS). No remote service, no replay over the network yet: verdicts come from recorded engine runs. The service, the runner and the demo app get their own review before they deploy.

## 1. Actors
| Actor | What they control | What they want |
|---|---|---|
| Project admin | Velidra settings page, target, samples | a working triage setup |
| Jira user who can view a work item | the panel's frontend, its devtools | normally: see evidence. Abusive: change settings, approve risky replays, spam |
| Reporter (outside) | the report text in a work item | to get a false "Reproduced", to inject instructions, to make us attack a host |
| Judge | their own Jira site with the app installed | to verify claims quickly |
| Atlassian platform | Forge context (module key, account, site), KVS isolation per installation | |

## 2. Entry points
| Entry point | Who can trigger it | Cost to them | Cost to us | What they could gain or break |
|---|---|---|---|---|
| `getRun` | anyone who can open the work item | none | one KVS read | read evidence they can already see on the item |
| `reproduce` (approved=false) | anyone who can open the work item | none | Forge invocation, KVS writes | in v1 nothing beyond a re-run of recorded data |
| `reproduce` (approved=true) | as above | none | as above | in production: a state-changing request to staging |
| `postReply` | anyone who can open the work item | none | one Jira comment as that user | a comment under their own name, which they can already write |
| `getTarget`, `useDemoTarget`, `verifyTarget`, `setFixDeployed` | intended: project admins on the settings page | none | KVS writes | change the project's target or demo state |
| `loadSamples` | intended: project admins | none | 9 Jira issues per call, as the user | spam the project with work items |

## 3. Questions answered
- Theft of funds: no funds or keys in v1.
- Making us pay: Forge usage is free at this volume; nothing calls a paid API in v1.
- Demo scaffolding: the fix switch and sample loader are settings-only (finding 1). The demo credentials shown are masked and only work against our fictional demo app.
- Prompt injection: no model runs in v1; the panel renders report-derived text as plain text and code blocks, never as markup.
- Multi-tenant leaks: Forge KVS is per installation; keys use the work item and project key from the platform context, never from the payload.
- Stopping abuse: uninstall, or redeploy; resolvers fail closed.

## 4. Findings
| # | Finding | Severity (demo / production) | Decision | Fix, or why accepted | Attack test |
|---|---|---|---|---|---|
| 1 | All resolvers share one function, so a non-admin on the issue panel could call settings actions (load samples, change target, flip the fix) from devtools, because the panel context also carries a project key | Medium / High | Fix | Every resolver checks `context.moduleKey`, set by the platform: settings actions only from the settings page, panel actions only from the panel (`src/lib/guard.ts`) | `apps/forge/test/guard.test.ts` "refuses a settings action called from the work item panel" |
| 2 | Any viewer could approve a replay that changes data | Low (mock) / High | Fix | Approval requires EDIT_ISSUES on the work item, checked through Jira as the user | Manual check on the demo site; automated test lands with the service |
| 3 | Repeated "Load sample reports" calls create 9 issues each | Low / Low | Fix | Idempotent per project: the created list is stored and returned on later calls | Manual check on the demo site |
| 4 | Reply text is user-supplied | Low | Accept | Posted as the clicking user, through Jira, with their permissions, capped at 10,000 characters; it is what they could already type in a comment | n/a |
| 5 | Report text could try to steer a future model step | n/a in v1 / High | Deferred to the service review | Typed plan, verdict computed from responses, human sends every reply (docs/plan.md) | to be written with the service |

## Redeploy review: v1.1 (8 Dec 2026)
Changes: new `getSamples` resolver (read-only, settings page only, same module check); panel shows a proof line and fix state; duplicates split into earlier and later; data-changing replays say "changed". No new scopes, egress or entry points beyond `getSamples`. No new findings. Regression test added for the duplicate-order bug (`apps/forge/test/duplicates.test.ts`).

## Redeploy review: v1.2 (8 Dec 2026)
Changes: new `jira:projectPage` module (triage queue) and `getQueue` resolver, read-only, callable only from the queue page (module check, test in `apps/forge/test/guard.test.ts`). It lists runs stored for the caller's project only (KVS prefix `run:<projectKey>-` from the platform context). Jira shows project pages to users who can browse the project, who can already open each work item and its panel. Panel gains the decision checklist (display only). No new scopes or egress. No new findings.

## Ledgerly demo app (Cloudflare Worker), first deploy review: 13 Dec 2026
Ledgerly is deliberately vulnerable and public. Its data is fictional; its job is to be attacked by Velidra and by judges. What must not happen is a stranger breaking or changing someone else's demo, or making the demo fail for everyone.

| Entry point | Who can trigger it | Cost to us | What they could gain or break |
|---|---|---|---|
| `GET /t/<tenant>/api/*`, `/search`, `/logout` | anyone (tokens are public in the samples) | 1 KV read for the fix state per invoice request | read fictional data; that is the point |
| `POST /t/<tenant>/api/invoices/:id/void` | anyone with a demo token | none after fix 2 | mark a fictional invoice void |
| `POST /t/<tenant>/_demo/fix` | intended: Velidra only | 1 KV write | flip another tenant's demo between bug and fix |
| `/.well-known/velidra-<token>.txt` | anyone | none | learn the public verification token (harmless) |

| # | Finding | Severity | Decision | Fix, or why accepted | Attack test |
|---|---|---|---|---|---|
| L1 | Fix switch was unauthenticated: anyone knowing a tenant id could flip a judge's demo | Medium | Fix | Requires `x-ledgerly-demo-key = HMAC-SHA256(FIX_KEY_SECRET, tenant)`; only the Velidra service holds the secret; constant-time compare; disabled when the secret is missing | `apps/demo-invoices/test/app.test.ts` "a stranger cannot flip a tenant's fix switch", "fix switch is off entirely when no secret is configured" |
| L2 | Void wrote to KV on every call with public tokens: spam exhausts the free plan's 1,000 writes a day and breaks the fix switch for everyone | Medium | Fix | Voids live in isolate memory only (capped at 10,000 entries); KV is written only by the keyed fix switch | Covered by L1 tests (only keyed writes reach KV); manual check after deploy |
| L3 | Read spam can exhaust 100,000 KV reads a day | Low | Accept | Cloudflare's network-level DDoS protection applies; outage is the demo only, no cost (free plan has no overage billing); a judge can still see recorded evidence | n/a |
| L4 | Reflected XSS on `/search` is real | n/a | Accept, by design | The app serves only fictional data on its own workers.dev host with no cookies or sessions to steal | n/a |

## Velidra agent service (Cloudflare Worker `velidra-service`), connection-spike review: 13 Dec 2026
This first deploy only proves Jira can assign a work item to Velidra: it acknowledges the item and completes. It makes no outbound requests yet. The replay runner gets its own review before it is wired in.

| Entry point | Who can trigger it | Cost to us | What they could gain or break |
|---|---|---|---|
| `POST /a2a/json-rpc` | intended: Jira via Forge, with a Forge Invocation Token | 1 KV write per task state change, a few per assignment | read or forge another site's or user's tasks; burn KV writes |
| `GET /healthz` | anyone | none | nothing |
| everything else | anyone | none | 404 |

| # | Finding | Severity | Decision | Fix, or why accepted | Attack test |
|---|---|---|---|---|---|
| S1 | Anyone on the internet can POST to the A2A endpoint | High | Fix | Every call needs a FIT: RS256 only, key id required, signature checked against Atlassian's JWKS, issuer `forge/invocation-token`, audience our app ARI, not expired, and carrying a site and installation. Rejected before the body is read | `apps/service/test/a2a.test.ts` "attacks": no token, garbage, alg none, foreign key, other app, wrong issuer, expired, no site |
| S2 | A user could read another user's or another site's task by id | High | Fix | Task keys are `task:<cloudId>:<accountId>:<id>`, both taken from the verified token, never from the body | "another user on the same site cannot read my task", "another site cannot read my task" |
| S3 | Huge bodies cost CPU and memory | Low | Fix | 256 KiB cap, checked on the header and the read body | "oversized body is refused" |
| S4 | Strangers cannot write KV (S1), but a real site could assign many items and exhaust the 1,000 daily KV writes | Low | Accept for now | Cost is an outage of the free plan for the day, never a bill (free plan has no overage). A per-site daily cap goes in with the runner review | n/a |
| S5 | Task state could hold the user's forwarded Jira token | n/a | Avoided by design | Forwarded tokens stay in request memory and are never written to KV or logs; logs record method, site id and work item key only | code review of `src/fit.ts`, `src/executor.ts` |

### Redeploy review, 14 Dec 2026 (service logging, panel stale-run fix)
- Service now logs the field names of Jira's data parts, never their values, so report text, descriptions and tokens stay out of Cloudflare logs. No new entry point. No new findings.
- Panel treats runs saved without account roles as not run. Read-only change to how stored runs are shown. No new findings.

## Velidra service with live replay, review before deploy: 14 Dec 2026
The service now replays reports. New actors and entry points:

| Entry point | Who can trigger it | Cost to us | What they could gain or break |
|---|---|---|---|
| `POST /forge/run` (panel Run again) and the agent's SendMessage | Any Jira user who can view the work item on a site with the app installed | Up to 4 outbound requests to the target, 2 to 4 D1 writes | Use Velidra to send requests to a host they choose; replay a data-changing request; read another site's results |
| `POST /forge/target/demo`, `/target/verify`, `/target/fix` | Project admins via the settings page (the resolver gates the module) | 1 request to Ledgerly, 1 D1 write | Point replays at a host they do not own; flip another site's demo |
| `POST /forge/run/get`, `/runs`, `/target/get` | Panel, queue, settings | D1 reads | Read another site's runs or targets |

| # | Finding | Severity | Decision | Fix, or why accepted | Attack test |
|---|---|---|---|---|---|
| R1 | Velidra as a request proxy: a report could name any host | High | Fix | Replays go only to the verified host; private and local names refused; redirects not followed (core egress rules, unchanged). Ownership proof is the token file at `/.well-known/velidra-<token>.txt`. This build connects only the hosted demo target, so no customer host is reachable yet | `apps/service/test/triage.test.ts` "a report pointing at another host is refused, not fetched", "no verified target means no replay"; core runner egress tests |
| R2 | A viewer could trigger a data-changing replay | High | Fix | Data-changing methods return "Needs approval". Panel: the resolver checks EDIT_ISSUES before sending `approved`. Agent: pauses with input-required, and resumes only on "approve" from someone with EDIT_ISSUES (checked with the user's own token) | `apps/service/test/approval.test.ts` (four cases, including "someone without edit rights cannot approve") |
| R3 | One site reading or changing another site's runs, targets or demo | High | Fix | The site id comes only from the verified Forge token; every table is keyed by it; each site gets its own demo tenant (hash of its site id), and its fix switch is keyed by an HMAC only the service holds | "another site cannot read this site's run or target", "another site's fix switch does not change this site's demo" |
| R4 | Forged calls to `/forge/*` | High | Fix | Same token check as the A2A endpoint (RS256, Atlassian JWKS, our app audience, issuer, expiry, site present), then a 256 KiB cap | "Forge routes refuse calls without a valid token"; A2A attack tests |
| R5 | Injection through keys or project names in the body | Medium | Fix | Keys must match Jira's format, the work item must belong to the project, all SQL is parameterised | "rejects malformed keys and a work item outside the project" |
| R6 | A site replaying in a loop to burn our free plan or hammer a target | Medium | Fix | 300 replays per site per day (D1 counter), counted only when a replay is actually sent | "the daily cap stops replays for that site only" |
| R7 | The user's forwarded Jira token sent somewhere else | High | Fix | Used only for Atlassian API hosts (https, atlassian.com, atlassian.net or atlassian-dev.net), never stored or logged | code review of `jiraUrl` in `src/executor.ts` |
| R8 | Prompt injection in report text | n/a | Not reachable | No model in this build: plans come from the deterministic parser, the verdict from responses | `packages/core` parser and runner tests |
| R9 | Report text in logs | Low | Fix | Logs hold method, site id, work item key, verdict-free event names and error messages capped at 200 characters | code review |
| R10 | Credentials in stored evidence | Medium | Fix | Authorization, cookie and API-key headers are redacted before a run is stored (core runner, unchanged) | core runner tests |
| R11 | Demo tenants share one host, so a report can name another site's tenant path | Low | Accept | The data is fictional; the fix switch and verification are keyed per site, so a stranger can read demo invoices (by design) but cannot change another site's demo state; voids live in memory only | n/a |

Redeploy, 14 Dec 2026: added the `global_fetch_strictly_public` compatibility flag so the service's outbound requests to the Ledgerly Worker go over the public internet (without it, a same-account workers.dev fetch returned 404). No new entry point. This tightens egress: every outbound fetch now resolves the way any outside client would, so no request can reach a Worker by an internal path. Tests unchanged.

Redeploy, 14 Dec 2026 (approval check): live, the user-token permission lookup failed silently, so a site admin was refused. The agent now falls back to Jira's own permission check for the same account (the Forge-signed principal), on the exact work item, using the app's system token. Jira still decides; the account comes only from the signed token, never from message text. A failure on both paths still refuses. Attack tests: "fallback path still refuses someone without edit rights", plus the earlier four. Both lookups log only the path and HTTP status.

Redeploy, 14 Dec 2026 (agent approval hand-off): live logs showed Jira forwards no user or system token to the agent endpoint, so the agent cannot ask Jira who may approve. A chat reply alone is not proof of edit rights, so with no token the agent no longer offers in-chat approval: it reports "Needs approval", sends nothing, and points to the panel's Approve and replay, which checks EDIT_ISSUES through Forge. The in-chat path stays for when tokens are present. Attack test: "with no Jira token forwarded, the agent hands approval to the panel and sends nothing". The execute log now records only whether each token was present (true or false), never its value.

Redeploy, 15 Dec 2026 (parser reads requests written in prose): new input shapes (URL in a sentence, markdown table, "POST /path" with "host x" in words, lowercase raw requests). Same egress rule applies: replays go only to the verified host, so a URL to another host in prose is refused, never fetched (attack test "a URL in prose pointing at another host is never fetched" in `packages/core/test/prose.test.ts`). Prose parsing runs only when no exact request was pasted, so a pasted request is never overridden by text around it. Wider class wording cannot produce a verdict by itself: the verdict still comes only from replayed responses; the curl slop rerun is unchanged (0 of 49 reproduced). Settings copy: custom targets are described as not in this build.

Redeploy, 15 Dec 2026 (off-target reports): found while checking JUDGES.md against real behaviour. A report whose request named only another host was never sent there (egress held), but its path was replayed on the verified target and answered "Did not reproduce", a verdict about a question the reporter did not ask. Now the planner answers "Needs input", names the host and sends nothing. Regression tests: `packages/core/test/prose.test.ts` "reports aimed at a host that is not the verified target", and the tightened service attack test "a report pointing at another host is refused, not fetched", which now also asserts nothing is replayed on the verified target.

## Production deploy and public install link, review: 16 Dec 2026
New actor: anyone with the install link, on any number of Jira sites (free sites cost nothing to create).

| # | Finding | Severity | Decision | Fix, or why accepted | Attack test |
|---|---|---|---|---|---|
| P1 | Many sites together could use up the free D1 write quota (100k a day) and take the demo down during judging; the per-site cap alone did not bound the total, and checks that sent no request still wrote a run | Medium | Fix | Every check (replay or not) now counts against 100 per site and 3,000 across all sites per day, checked before anything is read, sent or stored; past a cap nothing is stored. Worst case about 4 writes per check, so about 12,000 writes a day | `apps/service/test/triage.test.ts` "many sites together cannot exceed the global daily cap", "a check that sends no request still counts" |
| P2 | Many sites could load panels and queues to use up the free Workers request quota (100k a day) | Low | Accept | Reads need a valid Forge token from a real installation; the cost is an outage, not data or money. Watched through Workers observability during judging; a paid plan is the fallback | n/a |
| P3 | Development and production installs on one site share data | Low | Accept | Both are our app; data is keyed by the Jira site, which is the right owner either way | n/a |
| P4 | New public GET routes `/privacy` and `/terms` (needed for the install page) | Low | Accept | Static HTML built at deploy time, no input read, nothing stored; other methods return 404. Request floods hit Cloudflare's free-plan limits as in P2 | `apps/service/test/legal.test.ts` |
| P5 | New `jira:issueContext` module showing the panel on every work item | Low | Accept | Same resource and resolver as the issue panel: no new scope, route or data. The module guard now allows exactly the two work item modules for panel actions and still refuses them for settings and queue actions; visibility follows Jira's browse permission, and approvals keep the edit-permission check | `apps/forge/test/guard.test.ts` (both work item modules allowed, settings refused, manifest keys match) |
| P6 | Panel layout change: verdict header wraps, zero-width break points in displayed paths | None | n/a | Display only: no new route, data, permission or input. Copied text may carry invisible break characters; replays never read panel text, they use the stored plan | `apps/forge/test/wrap.test.ts` |
| P7 | Panel no longer says "Ran with the fix ..." when no request was sent | None | n/a | Display only | `apps/forge/test/run-view.test.ts` |
| P8 | Triage and settings pages drop the heading Jira already shows; settings account columns wrap | None | n/a | Display only, no new resolver action or data | Typecheck and existing Forge suite (31) |
