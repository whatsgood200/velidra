# Phase 0 research notes (Codegeist 2026)

Read on 4 Dec 2026. Sources are the official Atlassian docs and Devpost pages; links inline.

## Rovo agent (`rovo:agent`)
https://developer.atlassian.com/platform/forge/manifest-reference/modules/rovo-agent/
- Manifest: key, name (≤30 chars), description, icon, prompt (string or `resource:` path, CLI ≥10.6), conversationStarters, actions[], skills[] (rovo:skill keys, Preview), followUpPrompt.
- The LLM is Rovo's, so our app pays nothing for agent reasoning. Our code runs only in actions (Forge functions).
- Surfaces: Rovo chat side panel (Jira, Confluence), `/ai` in the Confluence and Jira editors, Automation rules (agent runs async on events or schedules, output goes to smart values), and the Forge bridge `rovo` API to open chat with our agent from our own UI.
- Data access: only the site the app is installed on, and only the products it is installed in, unless the app is set up for multiple Atlassian apps (App compatibility).
- Atlassian safety-screens agents and can block deploys.
- Prompt guide: role, jobs list, per-job steps naming actions, output format. Use `rovo:skill` for task playbooks reused across agents; actions are the executable calls.

## Rovo MCP (`rovo:mcp`, Preview)
https://developer.atlassian.com/platform/forge/manifest-reference/modules/rovo-mcp/
- Exposes `action` modules as MCP tools. key, name (≤30), tools[] = action keys (each key <64 chars, max 50). One rovo:mcp module per app.
- Tools show up for custom agents in Rovo Studio, and (Preview) for any external MCP client at `https://mcp.atlassian.com/forge/<appId>` with OAuth 2.1 consent. External exposure is **off by default**: a site or org admin turns it on per app and per tool in Atlassian Administration > Apps > Sites > Connected apps.
- Tools run with the invoking user's own permissions.
- **Gotcha:** from 5 Jan 2027 (the day judging starts) apps with rovo:mcp must define `app.rovo` metadata or future deploys are blocked. Add it from day one.
- Tutorials: hello-world Rovo MCP, read Jira issues with a Rovo MCP tool.

## Rovo Agent Connector (`rovo:agentConnector`, the "Assignable Agents" in the brief)
https://developer.atlassian.com/platform/forge/manifest-reference/modules/rovo-agent-connector/
- Registers an externally hosted agent in **Jira only**. Users assign it work items, @mention it in comments, and chat with it in Rovo Chat.
- Our remote service must be an **A2A 1.0** server over JSON-RPC 2.0 (sync or SSE streaming). Manifest: productContexts [jira], protocols.agent2Agent {version '1.0', jsonRpcTransport {endpoint, streaming}}, plus an `endpoint` module pointing to a `remotes` baseUrl. Scope `read:jira-work` required.
- Timeouts: sync 55 s, stream 900 s with auto reconnect; chat interaction 30 min, work item 60 min.
- Long output: GitHub `<details>` blocks render collapsed (no `<details open>`).
- Side effect: the app's system user stops being mentionable; the connector user is mentionable instead.
- **Gotcha for judging:** non-production apps can fail when the invoking user is not an app contributor. The judges' install link must point at the **production** environment.
- Since the reasoning runs on our server, we pay for the model (cost caps per AGENTS.md 7).
- Sample: `explore-jira-agent-assignment` on GitHub; guide "Integrate remote agents with Jira".

## Teamwork Graph
### Write: connector (`graph:connector`)
https://developer.atlassian.com/platform/forge/manifest-reference/modules/teamwork-graph-connector/
- Ingests external data into the graph; it then shows up in Search, Rovo Chat, Rovo agents and Atlassian Analytics. SDK `@forge/teamwork-graph`. Scopes write/read/delete:object:jira.
- Manifest: key, name, icons {light, dark}, objectTypes[], capabilities {replicatesPermissions, syncFidelity append|upsert|mirror, supportsIncrementalSync}, optional auth.provider (end-user OAuth), datasource {formConfiguration + validateConnection, onConnectionChange (CREATED/UPDATED/DELETED)}.
- Admin enables it per site in Atlassian Administration > Apps > Sites > Connected apps > Connections.
- **Banned data:** emails, calendar entries, meeting recordings, HRIS data, regulated financial or health data, GDPR special categories. Rules out several "obvious" ideas (meeting notes, calendar context, HR, health).
- Naming rule: connector name and logo = the official external service name, nothing added.
- Without end-user OAuth, object permissions must be ATLASSIAN_WORKSPACE (visible to everyone on the site).
- Example app: Google Drive connector.

### Read: Teamwork Graph API (Preview)
- Call from backend with `api.asUser().requestTeamworkGraph(query, variables, operationName)` or from frontend via bridge `requestTeamworkGraph`. **No asApp**: results are permission-filtered to the current user. So it works in chat and UI, not in a background job with no user.
- Per-object read scopes `read:graph:<object>:<product>` (e.g. `read:graph:issue:jira`, `read:graph:page:confluence`, `read:graph:team:atlassian`); one for every object type a query starts from or returns. A missing scope silently drops rows. Broad `read:graph:jira` is being retired. Many scopes mean only an org admin can install (fine for judges, note it in instructions).
- **Apps cannot send raw Cypher.** Use curated queries (e.g. `atlassianUserAssignedJiraWorkItems`, `atlassianTeamMembers`, `atlassianTeamsBySpace`) or persisted Cypher queries registered via TWG Labs Query Builder (reported to work only from a logged-in browser session).
- Failure modes reported by a builder (community post, 2 Nov 2026, https://community.developer.atlassian.com/t/reading-the-teamwork-graph-api-from-a-forge-rovo-agent-the-failures-that-return-http-200-or-an-empty-list/103629):
  - operation name must be `[company]_[operation]` (≥3 and ≥4 chars) or you get HTTP 200 with a DataFetchingException and no data.
  - rate limit after about 128 calls in 20 s, then about 4/s; a rate-limited query can return zero rows. Treat "no data or any error" as failure, retry with backoff, and tell the agent when results may be incomplete.
  - curated pages max 25 rows; a short page can still have hasNextPage true.
  - some curated queries have bugs (confluencePageOwners null user; atlassianUserInTeams 403 per node).
  - in Rovo chat about 1 MB action output works, 1.1 MB fails; Rovo gives up after about 20 s (docs say 55 s). Design for well under 1 MB and 20 s.
  - agents run from Automation rules will not call CREATE/UPDATE/DELETE/TRIGGER actions; non-GET verbs unreliable in chat too.
  - from the Atlassian home chat an action ran against a different installation with empty storage; keep actions stateless or key storage carefully.
  - basic auth with an API token cannot read graph data.

## Test site: use a Forge demo site, not the free developer site
https://developer.atlassian.com/platform/forge/provision-a-demo-development-site/
- Free developer sites show no Rovo Chat or agents (several Codegeist 2026 threads; Rovo is for Standard/Premium/Enterprise).
- `forge site provision` gives each developer one demo site: enterprise Jira, Confluence, JSM **and Rovo**, with realistic seeded data, active 90 days (covers judging to 3 Feb 2027 only if provisioned after about 5 Nov; provisioned today it runs to about 4 Mar 2027). Install with `forge install --demo-site`. Pool can be full; retry later.
- Judges install into their own test site, so our app must not depend on our demo site's seeded data. Ship our own seed step or work on any site's data.

## Past winners
### Codegeist 2025 (same 3 categories, same prize ladder)
https://www.atlassian.com/blog/developers/meet-the-winners-of-codegeist-2025-atlassian-williams-racing-edition · gallery https://codegeistxawr.devpost.com/project-gallery
- 1st: **Secure Notes for Jira** (software; zero-knowledge AES-256-GCM, burn after reading), **Frank** (business; people/HR inside Jira + Confluence + Rovo, permission-aware), **FleetOps** (industries; AI reads photos sent to Jira, finds the vehicle in Assets, files the ticket).
- 2nd: Sherlock Sync (code changes keep docs current), Sidekick4All (Jira and calendars), YardMaster (yard logistics). 3rd: AI Backlog for Jira, File Field Cloud (Forge Object Store EAP), Compliant Workflows for Jira.
- Bonus winners: Graph Goose (Teamwork Graph shown on 3D models), Immutable Ledger for Jira (hash-chained audit), Rovo Autonomous Team Orchestrator, DevOps Commander, EpicStory, Smart Data Generator.
- Frank's page (1st business, plus Best Rovo): a team of 8 from a Marketplace partner (product lead, designer, marketer). Story opens with how the idea started, then talks to HR people and partners ("even with just a few conversations"). Key design: employees get no new UI, they ask Rovo; everything permission-aware; built from Atlassian-native objects (employee = Jira work item). **Its judge instructions generate sample content on install** so the app is not empty, plus a Loom walkthrough.
### Codegeist 2024
https://www.atlassian.com/blog/developers/codegeist-2024-winners
- Many podium apps are Marketplace-grade products from vendors (Capable Images, Apwide). Rovo winners: Runbook Rabbit (runbooks in JSM, suggests next steps), Budgety, Campaign Analyser.
### What the Atlassian developer advocate said about strong entries (Dec 2025)
https://www.atlassian.com/blog/developers/codegeist-2025-forge-app-examples
- Real daily pain; use the platform (UI Kit, Functions, Storage, security) instead of rebuilding; "a well-executed simple idea beats a poorly executed complex one".
- Praised AI that **shows its work**: Monkey SQL turns prompts into explicit SQL so every answer is traceable and reproducible. Praised zero-knowledge design that uses browser crypto.

### Patterns to use
1. Feels native: Atlassian design tokens and components, lives where people already work, no new destination when Rovo can answer in place.
2. Trust is the recurring winning theme: permissions, encryption, audit, compliance, traceable AI.
3. Judges get a working app on an empty site: seed sample data on install, short walkthrough, exact setup steps.
4. Industry winners pick one concrete operational workflow (fleet incidents, yard moves, regulated workflows), not "AI for X".
5. Competition includes vendor teams of 5 to 8 with a designer and marketer. We win on rigour and one sharp workflow, not breadth.

## Remote agents in Jira (full guide)
https://developer.atlassian.com/platform/forge/remote-agents-in-jira/ · sample https://github.com/ibuchanan/explore-jira-agent-assignment
- Forge app is middleware: `rovo:agentConnector` + remote + endpoints + an **installation trigger** (our service gets an install webhook, must verify with **JWKS**) + optional config UI + `preUninstall` cleanup (55 s).
- Invocation types in the data part: ISSUE_ASSIGNMENT, ISSUE_COMMENT_MENTION, **ISSUE_WORKFLOW_ASSIGNMENT** (agent bound to a transition; Atlassian's own example is a security agent firing on "Security Review"), ISSUE_MANUAL_TRIGGER, AUTOMATION; Rovo chat has no data part.
- Payload: text part (instructions, optional admin **Space Instructions**, "Relevant Context for This Task" links) + data part (invoking and agent account IDs, work item id/key/summary/description as plain text). Not included: other fields, attachments, comment history, linked items; fetch them via Jira REST **as the invoking user** with the `appUserToken` from the `x-forge-oauth-user` header.
- A2A task states: SUBMITTED, WORKING, INPUT_REQUIRED ("Refine in Chat"), AUTH_REQUIRED, then terminal REJECTED/COMPLETED/CANCELED/FAILED. Terminal tasks never restart; retries create a new task in the same context. One active task per context; each assignment or @mention without contextId → we create a new context.
- Jira polls GetTask for active tasks (must exist even with streaming); streaming via SendStreamingMessage SSE (task, statusUpdate, artifactUpdate, message events). CancelTask must be handled.
- **Task privacy:** the conversation is private to the user; status updates are not copied to the work item. If we want a visible record on the issue we must write it ourselves (comment, field, property) via REST.
- Must be multi-tenant: map Jira installations (recommended jiraInstallations schema in the appendix).

## Field so far (4 Dec 2026)
- 7,420 registered on Devpost. Gallery not published.
- GitHub repos created since 27 Oct that name Codegeist 2026 or the new modules (gh search, 4 Dec). Crowded clusters:
  - **Release readiness / ship gates:** ShipGuard (x3), ShipSignal (x2), ShipProof, ship-confidence, ship-context, ReleasePulse, ContextGuard AI, FlightDeck.
  - **Spec or decision drift / decision memory:** SpecDrift, ScopeGuard, DriftGuard, DecisionPrism, Precedent, DecisionLock, ANTICIPATE.
  - **Regulated compliance gates** (many look machine-generated): TraceGate, BatchShield, AeroCert, MineSafe, MedTrace IQ, RegPulse, ChangeProof (x2), Evidence Pack (SOC 2), DORA incident desk, CiteCheck, ClauseGuard/ClausePulse, ProcureShield.
  - **Triage and summaries:** Triage Coach, Jira Clarity, triagetakeover, backlog-triage-mcp.
  - **Handover / who is away:** Relay (x2).
  - **Jira-to-coding-agent context:** agent-ready-issues, shipguard-context.
- **Empty so far:** no public repo found using `rovo:agentConnector` / A2A remote agents (search for "a2a jira forge", "agentConnector", "assignable agent jira", "remote agent jira forge" returned nothing). Few Teamwork Graph connectors (GoodMem, ship-context, ContextBridge). Repos can be private, so this is a lower bound.

## Decode: where the points are
- Five criteria at 20% each, after a pass/fail gate on theme fit and real use of Atlassian APIs. Ties are broken by Technological Implementation first, so depth judges can test matters most.
- "Tested" means a judge installs from our link into **their** site. Anything that only works on our demo site, our seeded data or our contributor account loses Technological Implementation. Ship a seed step and exact setup notes, and use the production environment.
- Design asks for a complete product, not a proof of concept: native Atlassian look (design tokens, UI Kit), every empty and error state.
- Impact asks for a specific audience and a real problem the demo visibly solves. Presentation is the video alone, under 5:00.
- Bonuses: one per submission. Best Agents fits any agent idea. The Marketplace bonus needs a listing or review ticket, so submit early if we go for it.

## Disqualification risks
- Country eligibility (Right to confirm).
- App must install and work on a judge's site from the install link. A remote agent means our server must stay up through 3 Feb 2027.
- No third-party trademarks or copyrighted music in the video; Teamwork Graph connector data bans (emails, calendars, meetings, HR, regulated finance or health data).
- MCP apps without `app.rovo` metadata cannot deploy after 5 Jan 2027 (judging start).

## Skip
- Release-readiness gates, spec drift, decision memory, compliance-gate checklists, generic triage summaries and handovers: crowded (see field scan).
- Forge LLM usage (costs money, no credits, no scoring benefit over Rovo or our own model).
- Bitbucket-only ideas: a judge's site may have no repositories.

## Candidate directions (for Right to pick; Phase 1 runs the full five-question test on the pick)
**A. Vulnerability-report triage agent for security teams (recommended).** Fact: curl ended its bug bounty in January 2026 because AI-generated "slop" reports buried maintainers (about 20% of submissions by mid-2025; The Register 21 Jan 2026, Stenberg's blog 26 Jan 2026). Security teams that take reports through JSM or Jira need a first reader. An assignable remote agent (`rovo:agentConnector`, A2A) is assigned the incoming report, checks it for verifiable substance (claimed endpoint or file exists, a PoC is present, steps can be followed), finds duplicates among past reports, proposes a CVSS 4.0 vector with reasons, and asks the reporter questions when input is needed (INPUT_REQUIRED). Rovo actions and `rovo:mcp` tools expose the same checks. Bound to an "In triage" transition. Right's bug-bounty experience is the founder credibility. Category: Software Teams. Bonus: Best Agents. Nothing like it in the visible field.
**B. Transition-bound security reviewer for code changes.** Same agent pattern, fired when a work item moves to "Security Review": reads the linked PR diff, runs static checks plus model review, writes verified findings back as sub-tasks. Stronger technical demo, but needs repository access on the judge's site (Bitbucket or GitHub OAuth), and the field already has several ship and security gates.
**C. Advisory exposure in Teamwork Graph.** A `graph:connector` that ingests public security advisories (OSV) so Rovo can answer "which of our teams and work items are hit by this CVE" from the graph, plus a Rovo agent that files the follow-up work. Uses the graph both ways (Teamwork Graph bonus), but DepGuard already covers SBOM blast radius, and graph read needs many scopes and is Preview with known silent failures.

## Field recheck, 14 Dec 2026 (GitHub repo and code search)
- **Nobody else replays vulnerability reports.** No public repo found for report triage, reproduction, bug bounty or HackerOne-style intake on Forge. Closest security entries: SecureFlow (PR scanner telemetry surfaced through `rovo:agent` and actions, no reproduction) and Gatekeeper (JSM incident triage, "model proposes, code decides").
- **The agent connector is no longer empty.** Public repos now using or planning `rovo:agentConnector` / A2A 1.0 include ModelAudit (`divyani-22/codegeist`, ML incident agent: working, input-required with quantified findings and three options, completed after human approval; JUDGES.md and CLAIMS.md; pushed 14 Dec), Quorum (incident investigator), Locksmith (Postgres migration auditor, A2A 1.0), FieldSignal, gridproof. Best Agents (six prizes) is contested by teams running the same judge-pack playbook we use.
- **What this changes for us:** our edge is the checkable verdict (exploit plus control against a verified target), not the use of the connector itself. Use the A2A lifecycle fully: pause with `input-required` before any data-changing replay (the approval the panel already asks for), so the agent flow shows the human gate, not only the panel.
