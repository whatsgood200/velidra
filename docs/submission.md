# Codegeist 2026 submission: Velidra

Deadline: Tue 22 Dec 2026, 12:00 PT = 20:00 UTC (21:00 in Lagos, WAT).
Edits after submitting: allowed until the cutoff; nothing can change after it.
Event class: sponsor stack. Judges install the app on their own site and score a working build, so every claim below points at something they can click or run.

Right confirms each field below, then pastes it into Devpost. The long install link is at the end of this file.

## Portal fields

**Project name:** Velidra

**Elevator pitch (Devpost limit 200 characters):**
Assign a vulnerability report in Jira. Velidra replays it against a staging app with two test accounts and a control request, and shows whether the bug is real.

**Category:** Apps for Software Teams

**Bonus prize:** Best Agents (`rovo:agentConnector`)

**Built with:** forge, rovo, jira, typescript, react, cloudflare-workers, cloudflare-d1, hono, a2a

**Try it out links:**
- Install link: see the end of this file
- Code: https://github.com/whatsgood200/velidra
- Ledgerly, the demo target: https://ledgerly-demo.velidra.workers.dev
- Privacy: https://velidra-service.velidra.workers.dev/privacy
- Terms: https://velidra-service.velidra.workers.dev/terms

**Video:** https://youtu.be/oadsX3t5dfo (public, 3:30)

## About the project (Devpost story, markdown)

### Inspiration

AI made bug reports free to write. Checking them did not get cheaper. Elastic received more bug bounty reports in the first half of 2026 than in 2024 and 2025 combined, and its security team spends 30 to 60 senior minutes on each one; they wrote that reproduction is expensive but decisive. curl ended its bug bounty in January 2026 over AI slop.

Picture Ama, the only product security engineer at a 120 person SaaS company. About 15 reports a week land in a Jira space. Many are confident, formatted, "CVSS 9.8", and wrong. The only way to know is to reproduce each one by hand: two accounts, the request, whose data came back, and a control to prove the check means something. That is the part Velidra does.

### What it does

1. A report arrives as a Jira work item. Assign it to Velidra from the **Agents** button, or click **Reproduce now** in the Velidra section on the work item.
2. Velidra reads the request from the report (raw HTTP, curl, a URL in a sentence or a table) with a deterministic parser. No model reads the report and no model decides the verdict.
3. It signs in to the verified staging target (in this build, our Ledgerly demo app) as test account A (attacker) and account B (victim), sends the reported request as A, then sends a **control** request to check the result is specific to the bug.
4. The work item shows the verdict, the exact requests and responses (credentials redacted), earlier reports of the same bug, and a draft reply that is posted only when a person clicks.

Verdicts: **Reproduced**, **Did not reproduce**, **Needs input** (no concrete request, or a host that is not verified), **Needs a person** (a class replay cannot settle, such as SSRF or memory bugs), **Needs approval** (the request changes data) and **Inconclusive** (the target misbehaved).

After a fix ships, run it again: **Did not reproduce** on a report that used to reproduce verifies the fix. The **Velidra triage** page ranks every checked report in the space, real ones first.

**What this build covers:** replays run only against Ledgerly, a small invoicing app we host with three planted bugs. Connecting your own staging app is not available yet; it is the first item under What's next.

### How we built it

- **Forge app:** `rovo:agentConnector` (A2A 1.0, streaming) makes Velidra an assignable agent; `jira:issueContext` puts the Velidra section on every work item; `jira:projectPage` is the triage queue; `jira:projectSettingsPage` sets up the target.
- **Velidra service on Cloudflare Workers** (Hono, D1). Every Forge call carries a Forge Invocation Token, and the service takes the Jira site from the verified token, never from the request body.
- **Hardest decision:** replays run in the service, not in Forge, because Forge egress must list hosts when the app is built and a customer's staging host is not known then. The agent and the panel call the same triage function, so they cannot disagree.
- **Safety by construction:** requests go only to a host whose owner served a token file; private and local addresses are refused; redirects are not followed; anything that changes data waits for someone with edit rights; each site gets 100 checks a day and all sites 3,000, counted before anything is sent.
- **Ledgerly**, a small invoicing app we host with three planted bugs, so judges see every verdict on real HTTPS without pointing Velidra at their own systems. Each Jira site gets its own copy and its own "deploy the fix" switch.

### Challenges we ran into

Jira does not forward the user's identity to an agent endpoint, so a person cannot approve a data-changing replay inside the agent chat. The agent stops, says **Needs approval**, and hands the approval to the work item, where Forge checks the person can edit it. Jira's work item layout also changed during the event; we moved the panel to `jira:issueContext` so Velidra shows on every work item without an extra click.

### Accomplishments that we're proud of

- **0 false "Reproduced"** on every run we measured. On 21 reports written in styles the parser had never seen, with labels committed before the first run: 11 correct, and every miss asked for a request instead of guessing.
- **0 of 49** of curl's published AI slop reports marked Reproduced; 44 were sent to a person with the bug class named, each in under 50 ms.
- 133 automated tests, including an attack test for every finding in the threat model, written before each deploy.

### What we learned

Most of the value is in refusing well. A triage tool that sometimes says "reproduced" when it did not is worse than none, so every path that cannot prove a bug says why and what it needs.

### What's next for Velidra

- Connect your own staging target from settings (ownership by token file is already enforced in the service).
- Open redirect and time-based SQL injection replays.
- Jira Service Management intake, so reports from a public portal arrive ready to replay.

## How Velidra meets the main technology requirement

Velidra is a Forge app (manifest in `apps/forge/manifest.yml`) built during the Submission Period. It integrates with Jira and Rovo through five Forge modules: `rovo:agentConnector`, `jira:issueContext`, `jira:issuePanel`, `jira:projectPage` and `jira:projectSettingsPage`. It reads each work item as the user who opened it, writes sample reports and replies through the Jira REST API, and is assigned work through Rovo's agent framework. Its remote service is declared under `remotes` and called with Forge Invocation Tokens.

## Bonus write-up: Best Agents

| Requirement | What we built | Proof |
|---|---|---|
| A Forge app with `rovo:agent`, `rovo:agentConnector`, or reusable `rovo:skill` / `rovo:action` modules | `rovo:agentConnector` remote agent speaking A2A 1.0 with streaming status updates | `apps/forge/manifest.yml`; `apps/service/src/executor.ts`; video 1:49 to 2:07 |
| The agent does real work when assigned | Assigning a report runs the same replay as the panel and answers in Agent sessions with the verdict and evidence | JUDGES.md section 3, VD-4 |
| Safe agent behaviour | It never runs a data-changing request on its own: it answers **Needs approval** and hands off to a person with edit rights | VD-7; `apps/service/test/` "attacks on triage" |

Velidra is the kind of agent Atlassian's remote agents guide describes: a security agent assigned work in Jira. It acts on real systems, so it was built to prove its verdicts and to stop when it cannot.

## Setup instructions for judges (paste into the setup field)

1. Open the install link and install Velidra on your Jira site.
2. Enable the agent: app switcher > Rovo Home > Agents, find Velidra, and enable it if it says "Ready to enable".
3. Create a team-managed space (for example key VD).
4. Space settings > Apps > Velidra: click **Use the Ledgerly demo app**, then **Verify ownership**, then **Load sample reports** (creates VD-1 to VD-9).
5. Open VD-1, find **Apps > Velidra** in the work item details, click **Reproduce now**: **Reproduced**. VD-2 gives **Did not reproduce**. Full five minute tour, including the agent and the fix switch: JUDGES.md in the repository.

## Before pressing submit (AGENTS.md section 15)

To fill at submission: each line pass or fail.

## Install link

https://developer.atlassian.com/console/install/3f5aa591-c131-446e-a376-0c5fdc068fa5?signature=AYABeJNmjKKye7V6L%2F%2FZslYu2vIAAAADAAdhd3Mta21zAEthcm46YXdzOmttczp1cy13ZXN0LTI6NzA5NTg3ODM1MjQzOmtleS83MDVlZDY3MC1mNTdjLTQxYjUtOWY5Yi1lM2YyZGNjMTQ2ZTcAuAECAQB4CxqLTo9l4lqXuFjNim1xJM%2Bp%2F3TVP9xHS2BrU5DRRucB4YScHWunevFvjD4SqKlfwQAAAH4wfAYJKoZIhvcNAQcGoG8wbQIBADBoBgkqhkiG9w0BBwEwHgYJYIZIAWUDBAEuMBEEDBtV9472RSuYuXFg6gIBEIA7XcPQruhFl7%2BRCGzCYKsqBRxrjxghQM8EROaLpNinyqY8rgNICKvqhycgrUO2CYGOQoSlnV5xuUaczzwAB2F3cy1rbXMAS2Fybjphd3M6a21zOmV1LXdlc3QtMTo3MDk1ODc4MzUyNDM6a2V5LzQ2MzBjZTZiLTAwYzMtNGRlMi04NzdiLTYyN2UyMDYwZTVjYwC4AQICAHi9bVMAkme4qVQX1fQHo6ePw3H40A7cGfz7yrmSfBWMXgFBQUej7v3bAgpWhqpVzM53AAAAfjB8BgkqhkiG9w0BBwagbzBtAgEAMGgGCSqGSIb3DQEHATAeBglghkgBZQMEAS4wEQQMnDSP6G6gwB8oYiFNAgEQgDvybb2cLOvvzYa3o0LHrpFf%2FXclkeKjemEkXGKFnJa5KKr7jVyShbOnbGaniF58%2BX%2BlpUHi2%2B2pvIy47QAHYXdzLWttcwBLYXJuOmF3czprbXM6dXMtZWFzdC0xOjcwOTU4NzgzNTI0MzprZXkvNmMxMjBiYTAtNGNkNS00OTg1LWI4MmUtNDBhMDQ5NTJjYzU3ALgBAgIAeDYASx0XCjkny4iLV6vz%2BKtEGSGT6kdt0QRpkn6D%2FlVEAV1j8%2BwKQ6BWy4lSy5rUDcwAAAB%2BMHwGCSqGSIb3DQEHBqBvMG0CAQAwaAYJKoZIhvcNAQcBMB4GCWCGSAFlAwQBLjARBAzjSKP%2BgwiyL7xYCkgCARCAO7e2kGecYBTi1V%2FgCxf0I%2B%2Br5X%2BWnYscovUWIJjjr%2FU5NgDlieKNWmcmstq4nJXp0psYBZf8vadaBH0wAgAAAAAMAAAQAAAAAAAAAAAAAAAAANDBUr7s7xbxv4cB%2FQDGgY%2F%2F%2F%2F%2F%2FAAAAAQAAAAAAAAAAAAAAAQAAADKttyAPzva4eFtqLpdW2skpudh735hmC3j6ekGxgySKWAJHfno6FGWsn3%2ByEBtmqQAtE5yL%2F1xZpU2pBiacUbAW6mI%3D&product=jira
