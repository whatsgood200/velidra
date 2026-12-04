# Phase 1 plan: Velidra (working name)

Status: waiting for Right's approval (gate). Written 4 Dec 2026. Research behind it: `docs/phase0.md`.

## The problem, with evidence
- Elastic's bug bounty received over 1,390 reports in the first half of 2026, more than 2024 and 2025 combined. A senior engineer spends 30 to 60 minutes per report. About 70% are rejected at analysis. Elastic's own conclusion: "reproduction is expensive but decisive". Of the reports that pass analysis, about 40% get reproduced, and reproduction confirms only half of those. (Elastic Security Labs, 4 Aug 2026.)
- curl ended its bug bounty in January 2026 because AI-generated reports buried the maintainers (about 20% slop by mid-2025). (The Register 21 Jan 2026; Stenberg's blog 26 Jan 2026.)
- HackerOne says 60 to 80% of submissions are invalid (vendor claim). Bugcrowd: the defining trait of slop "isn't the involvement of AI, it's the absence of verification".

## Five-question test
1. **Who has it:** the product security engineer at a SaaS company (20 to 500 engineers) whose reports from a disclosure form, security@ email or a HackerOne/Bugcrowd sync land in Jira as work items.
2. **How painful:** 30 to 60 minutes per report, volume more than doubled in 2026, most of it ends up closed. The slow step is reproduction: set up staging, copy the request out of prose, swap in real accounts, retry.
3. **How they cope today:** by hand; managed triage inside the bounty platform (HackerOne Hai, where humans reproduce); or building their own pipeline like Elastic did (two VM types, an orchestrator, calibration on 3,300 past reports). Teams that take reports in Jira have no reproduction tool there.
4. **Our angle:** reproduction as a Jira teammate. Assign the report to Velidra. It replays the reported request against the team's **verified** staging app, using the team's own two test accounts, runs a control request, and writes a verdict with the raw evidence onto the work item. The verdict comes from the replay, not from a model's opinion.
5. **Can we build a convincing version:** yes, for web vulnerability classes that reproduce over HTTP, shown on a demo app we host and on any staging app a judge verifies.

**Remove the model: what is left?** Target verification, the replay engine with two accounts and a control, the deterministic verdict, exact duplicate fingerprints, reporter history and the evidence panel all still work when a report contains a raw request or curl command. The model only turns prose into a typed request plan; its output is schema-checked and can only reach the verified host.

## Specific user, done statement, hero moment
- **User:** Ama is the only product security engineer at a 120-person SaaS company. About 15 reports a week arrive in a Jira project from the disclosure form.
- **Done:** A security engineer can assign an incoming report to Velidra and, within two minutes, see on the work item whether the reported request reproduces against their staging app, with the exact request, response and control that prove it, whether it duplicates an earlier report, and a draft reply they approve before anything reaches the reporter.
- **Hero moment:** two "critical IDOR" reports arrive. The AI-written one: Velidra logs in as account A, requests account B's invoice, gets 403, and the control shows the same 403: **Did not reproduce**, with both responses shown. The real one: A reads B's invoice, gets 200 with B's email in the body, while the control (A reading A's own invoice) proves the assertion is specific: **Reproduced: account A read account B's invoice.**

## How reproduction works
1. **Setup (admin, once):** in the project settings page, add a staging target (base URL), prove ownership by serving a token at `/.well-known/velidra-<token>.txt` (same idea as ACME HTTP-01), add two test accounts (A = attacker, B = victim) as a login recipe or bearer tokens, and set in-scope paths.
2. **Assignment:** Jira sends an A2A message (work item key, summary, description). Velidra creates the task and streams progress.
3. **Read:** fetch the full work item and text attachments through Jira REST **as the invoking user** (`appUserToken`).
4. **Fingerprint:** normalise method, host, path template (ids replaced), parameter names and class into a hash; look for earlier reports in the project with the same fingerprint (stored as an entity property). Deterministic.
5. **Plan:** the model converts the report into a typed `ReproPlan` (requests with role A/B/anonymous, substitutions, one assertion: status, body contains, header, unencoded reflection, or timing). Schema-validated. If something is missing, the task goes to INPUT_REQUIRED with one specific question.
6. **Replay:** the runner sends HTTP only to the verified host. It resolves DNS once and pins the IP, refuses private and link-local addresses, never follows redirects off the host, caps time, body size and requests per task, and rate-limits per target. Sessions come from the configured accounts; the reporter's cookies are never used. We never execute reporter scripts, only HTTP requests, so the risk is SSRF, not code execution.
7. **Control:** a control variant runs (A on A's own resource, or the request without the payload). **Reproduced** requires the assertion true on the exploit and false on the control.
8. **Verdict:** Reproduced / Did not reproduce / Not auto-reproducible (class not supported, said plainly) / Needs input.
9. **Write back:** an evidence panel on the work item (requests and responses, secrets redacted), the verdict and fingerprint as an entity property, an internal comment, and a **draft reply** that a human sends with one click. Velidra never messages the reporter or closes anything by itself (Elastic's main safeguard).
10. **Severity (should):** CVSS 4.0 vector where metrics come from the evidence (attack vector from the target, privileges from which account was needed), scored by a library; metrics the evidence cannot settle are flagged, not guessed.

Supported in v1: broken access control / IDOR (two accounts), missing authentication (anonymous), reflected XSS (unencoded reflection in HTML), open redirect (off-site Location). Should: time-based SQL injection. Explicitly not: SSRF needing out-of-band callbacks, stored or DOM XSS needing a browser, RCE, mobile, multi-step business logic.

## Atlassian surfaces
- `rovo:agentConnector` (A2A 1.0): assign, @mention, Rovo chat, and binding to a "Triage" workflow transition. **Bonus: Best Agents.**
- Forge issue panel (UI Kit, Atlassian tokens): verdict, evidence, duplicates, draft reply with an approve button.
- Project settings page: targets, verification, accounts, scope.
- "Load sample reports" on first open: five reports against our hosted demo app (real IDOR, AI-style fake IDOR, a duplicate of the first, reflected XSS, an out-of-scope SSRF). The demo app is pre-verified, so a judge sees the hero path on an empty site.
- Should or could: `rovo:mcp` tools (`reproduce_report`, `find_duplicates`) so other agents can call the engine; Teamwork Graph to route reproduced reports to the owning team.

## MoSCoW
- **Must:** agent connector flow end to end (assign, task, progress, complete, input required, cancel); target verification; replay engine with two accounts, control and deterministic verdicts for IDOR, missing auth, reflected XSS; evidence panel; duplicate fingerprints; draft reply approved by a human; sample reports plus hosted demo app; threat model with an attack test per finding; prompt-injection containment.
- **Should:** open redirect and time-based SQLi; CVSS 4.0 from evidence; workflow-transition binding; reporter history; JSM project support; streaming.
- **Could:** `rovo:mcp` tools; Teamwork Graph owner routing; Marketplace listing submission.
- **Won't:** auto-close or auto-reply; executing reporter scripts; out-of-band SSRF; browser-based XSS; targets inside private networks; bounty amounts.

## Stack and host
- Forge app: TypeScript, UI Kit, `@forge/api`, entity properties and KVS. Production environment for the judges' install link.
- Remote service: Node and TypeScript (Fastify), Postgres, A2A JSON-RPC with SSE, JWKS verification of Jira requests, Jira REST client. Runner as a separate worker with the egress rules above. Hosted on Render on a paid instance (no sleep, so we answer inside the 55 s sync limit), kept up until 3 Feb 2027.
- Model: Claude, used only for report-to-plan extraction; current model ID taken from the docs at build time; per-install and global daily caps.
- Demo app: a small invoices API we host with planted IDOR and XSS, reset nightly.

## Measurement for the pitch (we take it ourselves)
- A labelled set: real reproducible reports written in varied styles against the demo app, plus AI-style fakes, plus public slop reports curl disclosed on HackerOne (expected verdict: not auto-reproducible, never reproduced). Report verdict accuracy, false "reproduced" count (target 0), median time per report and cost per report. The set and the script go in the repo so judges can rerun it. We state plainly that the set is ours.

## Riskiest unknowns and fallbacks
1. **Agent connector behaviour on a real site** (production environment, A2A details, polling): spike first with the official sample. Fallback: `rovo:agent` with actions calling the same backend through a Forge remote.
2. **JSM projects may not accept agent assignment:** spike. Fallback: a Jira project for security reports (JSM intake creates a linked item by automation).
3. **Plan extraction on messy reports:** measured by the eval set. Fallback: structured intake fields (raw request block) and INPUT_REQUIRED questions.
4. **The runner as an attack tool:** ownership verification, IP pinning, host allowlist, caps, with an attack test for each.
5. **Prompt injection in report text:** the model outputs only a typed plan, which is validated and can only reach the verified host; the verdict is computed, not generated; nothing goes out without a human.
6. **Uptime and cost through judging:** paid instance, health alerts, spending caps.
7. **Judges cannot configure a staging app:** the demo app is pre-verified and sample reports load in one click; exact steps in the submission.
8. **Rovo features need a Rovo-enabled site:** we build on the Forge demo site; judges are assumed to have Rovo (stated in the instructions).

## Questions for Right to ask real triagers (3 to 5 people who run a disclosure program or triage)
1. Walk me through the last report you triaged that turned out invalid: where did it arrive, what did you do, and how long did it take?
2. When you reproduce a web report, what do you need that the report usually doesn't give you (accounts, environment, exact request)?
3. Would you let a tool replay a reporter's request against your staging app with your test accounts? What would it have to show before you trusted a "did not reproduce"?

## Timeline (deadline Tue 22 Dec, 12:00 PT = 20:00 UTC)
- 4 to 5 Dec: plan gate; spikes (agent connector hello on the demo site, A2A skeleton deployed, model extraction on 5 sample reports).
- 6 to 9 Dec: issue panel, settings page and sample loader on mocks (UI gate).
- 9 to 13 Dec: replay engine, verification, extraction, fingerprints, demo app; threat model and attack tests.
- 13 to 15 Dec: connect for real; hero path on a fresh site from the install link.
- 16 to 17 Dec: should-haves, eval measurement; **feature freeze 17 Dec**.
- 18 to 20 Dec: README, judge instructions, video, install test on a second site; submit 20 Dec, keep improving until the cutoff.

## Names (invented; collision checked 4 Dec on GitHub repo names and npm)
- **Velidra** (no repos, no npm package), working name.
- Corvaly (1 repo containing it, no npm package).
- Nolvex (4 repos containing it, no npm package).
