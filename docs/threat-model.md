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
