# Video shot list: Velidra (Codegeist 2026)

One video, under 5 minutes (Devpost limit), public on YouTube. Voice: Kokoro `am_michael`, read from `video/script.json`, the single source for narration and captions. Footage: full-resolution captures of the live production app on the demo site (one-atlas-qqtr), Ledgerly demo target, space VT. No mock data: every verdict shown is a real replay.

Beats (AGENTS.md section 13): problem with a person and a number, solution in one line, the demo on the live product, a hostile segment where bad input is refused, how it works with a measured result and the sponsor tools named, what is next, closing on the problem.

| # | Shot | Narration |
|---|---|---|
| 01-problem | VT list view: the nine reports, then VT-2 title 'CRITICAL ... Full Account Takeover' | Ama is the only security engineer at a hundred and twenty person software company. Fifteen bug reports land in Jira every week, and more and more are written by AI. Confident, formatted, and wrong. Each one takes thirty to sixty minutes to check by hand. Elastic received more reports in the first half of 2026 than in the two years before. curl shut its bug bounty down. |
| 02-solution | VT-2 open, Velidra section collapsed | Velidra is a Jira agent that does the checking. It replays the reported request against your staging app, with two test accounts and a control request, and shows the proof. No AI model decides the verdict. |
| 03-setup | Space settings > Apps > Velidra: target Verified, test accounts table, fix switch off, sample reports | Setup takes a minute. Choose a staging target and prove you own it with a token file. Here it is Ledgerly, a small invoicing app we host, with real planted bugs. Velidra signs in as two test accounts. Adaeze is the attacker. Tomas is the victim. |
| 04-fake | VT-2: Reproduce now or Run again, Did not reproduce, open Exploit tab | This report claims a critical account takeover. Run it. Did not reproduce. Velidra sent the reported request as Adaeze, and the server refused it with a 403. Here is the exact request and response. |
| 05-real | VT-1: Run again, Reproduced, Exploit tab then Control tab | This one is short and plain. Run it. Reproduced. Adaeze asked for invoice 1042, and got Tomas's invoice. Then the control. Adaeze asking for her own invoice gets only her own data. So the check is specific, not a page that leaks everything. |
| 06-duplicate | VT-3: Reproduced, Duplicate of VT-1 | A third report describes the same bug in other words. Velidra reproduces it, and links it to VT-1, so nobody pays twice. |
| 07-agent | VT-7: Agents button > Velidra, Agent sessions shows Needs approval, Velidra section Approve and replay, Reproduced | Velidra is also an assignable Rovo agent. Assign it this report. This request voids an invoice, so it changes data. The agent sends nothing, and asks for approval. Someone who can edit the work item approves it here, and the replay runs. Reproduced. |
| 08-fix | Settings: turn on Demo fix; VT-1 Run again, Did not reproduce, 'Ran with Ledgerly's fix deployed' | Now the team ships a fix. Run the same report again. Did not reproduce. The fix is verified, with the same evidence. |
| 09-hostile | VT-10 Needs input (example.com not verified); VT-5 Not auto-reproducible | It refuses as carefully as it reproduces. A report aimed at a host nobody verified. Nothing is sent. A server side request forgery claim it cannot replay safely. It names the class, and hands it to a person. |
| 10-triage | Velidra triage page | The triage page ranks the whole space. Real bugs first, false claims last, duplicates linked. |
| 11-how | Card: architecture and measured results | Under the hood, a Forge app with a Rovo agent connector, a work item section, a triage page and settings. Replays run in a Cloudflare Worker, because Forge needs its outbound hosts at build time, and your staging host is not known then. Requests go only to verified hosts, and data changes wait for a person. On twenty one reports it had never seen, zero false reproductions. On curl's forty nine published AI slop reports, zero. |
| 12-next | Card: what is next, then VT-1 Reproduced evidence | Next, connect your own staging target, more bug classes, and reports from Jira Service Management. Bug reports are free to write now. With Velidra, checking one takes seconds, and every verdict comes with its proof. |

## Recording checklist

- Fix switch OFF before scene 04; ON for scene 08; OFF again afterwards so judges' copies are unaffected (each site has its own copy anyway).
- Load each page once before capturing, so Forge is warm and no skeleton shows.
- Captions: burned in and uploaded as `video/out/velidra.srt`.
