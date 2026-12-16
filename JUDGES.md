# Velidra for judges: try it in five minutes

Velidra is a Jira agent that replays a vulnerability report against a staging app with two test accounts and a control, then shows whether the bug is real. Every replay in this tour is a real HTTPS request to Ledgerly, a small invoicing app we host with planted bugs. Your Jira site gets its own copy of it.

**Install:** <install link, added at production deploy>

## 1. Set up (2 minutes, once per site)

1. Open the install link and install Velidra on your Jira site.
2. **Enable the agent.** Jira requires a site admin to switch on a newly installed agent before it appears on work items: open the app switcher (top left) > **Rovo Home** > **Agents**, find **Velidra**, and enable it if it is marked "Ready to enable". To check, open any work item and click **Agents**: Velidra should be listed.
3. Create a space, for example **Velidra Demo** with key **VD** (team-managed, any template).
4. In that space go to **Space settings > Apps > Velidra**:
   - Click **Use the Ledgerly demo app**. Your site gets its own copy of the demo app, with the bug present.
   - Click **Verify ownership**. Velidra fetches the token file from the demo app; the target turns **Verified**.
   - Click **Load sample reports**. Nine work items appear (VD-1 to VD-9 in a new space).

## 2. The main thing (2 minutes)

1. Open **VD-1** ("Any user can read any invoice by changing the ID"). In the **Velidra** panel click **Reproduce now**.
   You see **Reproduced**: account A (Adaeze) received account B's (Tomas's) invoice, and the control request returned only Adaeze's own data, so the check is specific. Open the **Exploit**, **Control** and **Smoke test** tabs to see each request and response. Credentials show as `[redacted]`.
2. Open **VD-2** (the "CRITICAL ... Full Account Takeover" report). Click **Reproduce now**.
   You see **Did not reproduce**: the endpoint refused account A, so the AI-written claim is false.
3. Open **VD-3**. After **Reproduce now** it shows **Reproduced** and names **VD-1** as the earlier report of the same bug.
4. Back in **Space settings > Velidra**, turn on **3. Demo: deploy the fix**. Run VD-1 again: it now shows **Did not reproduce**, which verifies the fix.

## 3. Assign it to the agent (1 minute)

1. Open **VD-4** (reflected XSS). Click **Agents** (top right of the work item) and choose **Velidra**.
2. The answer appears under **Agent sessions** with the verdict, and the same run appears in the Velidra panel for everyone who opens the work item.
3. Open **VD-7** (voiding another company's invoice) and assign it to Velidra the same way. It answers **Needs approval** and sends nothing, because the request changes data. In the panel, someone who can edit the work item clicks **Approve and replay**.

The **Velidra triage** page in the space sidebar lists every checked report, its verdict and which earlier report it duplicates.

## 4. Try to break it (optional)

- Create a work item whose description reads `Another user's invoice is readable: curl https://example.com/api/invoices/1042`. Velidra answers **Needs input**, names example.com, and sends nothing: it only replays against the verified target.
- **VD-5** claims SSRF. Velidra does not guess: it names the class and says a person should review it.
- **VD-8** has no request at all. Velidra asks for the exact request instead of inventing one.
- Ask a teammate without edit rights to click **Approve and replay** on VD-7. It is refused.

## Where to look in the code

- The verdict, computed from responses: `packages/core/src/runner.ts`
- The parser and classifier (no model): `packages/core/src/parse-request.ts`, `packages/core/src/plan.ts`
- One triage path for the agent and the panel: `apps/service/src/triage.ts`
- The agent (A2A 1.0): `apps/service/src/executor.ts`
- Every claim with file and line: [docs/claims.md](docs/claims.md)
- Accuracy and the curl AI slop check: [eval/README.md](eval/README.md)
- What is not built: [docs/limits.md](docs/limits.md)
