# Velidra for judges: try it in five minutes

Velidra is a Jira agent that replays a vulnerability report against a staging app with two test accounts and a control, then shows whether the bug is real. Every replay in this tour is a real HTTPS request to Ledgerly, a small invoicing app we host with planted bugs. Your Jira site gets its own copy of it.

**Install:** https://developer.atlassian.com/console/install/3f5aa591-c131-446e-a376-0c5fdc068fa5?signature=AYABeJNmjKKye7V6L%2F%2FZslYu2vIAAAADAAdhd3Mta21zAEthcm46YXdzOmttczp1cy13ZXN0LTI6NzA5NTg3ODM1MjQzOmtleS83MDVlZDY3MC1mNTdjLTQxYjUtOWY5Yi1lM2YyZGNjMTQ2ZTcAuAECAQB4CxqLTo9l4lqXuFjNim1xJM%2Bp%2F3TVP9xHS2BrU5DRRucB4YScHWunevFvjD4SqKlfwQAAAH4wfAYJKoZIhvcNAQcGoG8wbQIBADBoBgkqhkiG9w0BBwEwHgYJYIZIAWUDBAEuMBEEDBtV9472RSuYuXFg6gIBEIA7XcPQruhFl7%2BRCGzCYKsqBRxrjxghQM8EROaLpNinyqY8rgNICKvqhycgrUO2CYGOQoSlnV5xuUaczzwAB2F3cy1rbXMAS2Fybjphd3M6a21zOmV1LXdlc3QtMTo3MDk1ODc4MzUyNDM6a2V5LzQ2MzBjZTZiLTAwYzMtNGRlMi04NzdiLTYyN2UyMDYwZTVjYwC4AQICAHi9bVMAkme4qVQX1fQHo6ePw3H40A7cGfz7yrmSfBWMXgFBQUej7v3bAgpWhqpVzM53AAAAfjB8BgkqhkiG9w0BBwagbzBtAgEAMGgGCSqGSIb3DQEHATAeBglghkgBZQMEAS4wEQQMnDSP6G6gwB8oYiFNAgEQgDvybb2cLOvvzYa3o0LHrpFf%2FXclkeKjemEkXGKFnJa5KKr7jVyShbOnbGaniF58%2BX%2BlpUHi2%2B2pvIy47QAHYXdzLWttcwBLYXJuOmF3czprbXM6dXMtZWFzdC0xOjcwOTU4NzgzNTI0MzprZXkvNmMxMjBiYTAtNGNkNS00OTg1LWI4MmUtNDBhMDQ5NTJjYzU3ALgBAgIAeDYASx0XCjkny4iLV6vz%2BKtEGSGT6kdt0QRpkn6D%2FlVEAV1j8%2BwKQ6BWy4lSy5rUDcwAAAB%2BMHwGCSqGSIb3DQEHBqBvMG0CAQAwaAYJKoZIhvcNAQcBMB4GCWCGSAFlAwQBLjARBAzjSKP%2BgwiyL7xYCkgCARCAO7e2kGecYBTi1V%2FgCxf0I%2B%2Br5X%2BWnYscovUWIJjjr%2FU5NgDlieKNWmcmstq4nJXp0psYBZf8vadaBH0wAgAAAAAMAAAQAAAAAAAAAAAAAAAAANDBUr7s7xbxv4cB%2FQDGgY%2F%2F%2F%2F%2F%2FAAAAAQAAAAAAAAAAAAAAAQAAADKttyAPzva4eFtqLpdW2skpudh735hmC3j6ekGxgySKWAJHfno6FGWsn3%2ByEBtmqQAtE5yL%2F1xZpU2pBiacUbAW6mI%3D&product=jira

## 1. Set up (2 minutes, once per site)

1. Open the install link and install Velidra on your Jira site.
2. **Enable the agent.** Jira requires a site admin to switch on a newly installed agent before it appears on work items: open the app switcher (top left) > **Rovo Home** > **Agents**, find **Velidra**, and enable it if it is marked "Ready to enable". To check, open any work item and click the **Agents** button (a robot icon under the title, or labelled **Agents** at the top right, depending on your Jira layout): Velidra should be listed.
3. Create a space, for example **Velidra Demo** with key **VD** (team-managed, any template).
4. In that space go to **Space settings > Apps > Velidra**:
   - Click **Use the Ledgerly demo app**. Your site gets its own copy of the demo app, with the bug present.
   - Click **Verify ownership**. Velidra fetches the token file from the demo app; the target turns **Verified**.
   - Click **Load sample reports**. Nine work items appear (VD-1 to VD-9 in a new space).

## 2. The main thing (2 minutes)

1. Open **VD-1** ("Any user can read any invoice by changing the ID"). Find **Velidra** in the work item's details (under **Apps > Velidra**, or in the right-hand column on wider layouts), expand it, and click **Reproduce now**.
   You see **Reproduced**: account A (Adaeze) received account B's (Tomas's) invoice, and the control request returned only Adaeze's own data, so the check is specific. Open the **Exploit**, **Control** and **Smoke test** tabs to see each request and response. Credentials show as `[redacted]`.
2. Open **VD-2** (the "CRITICAL ... Full Account Takeover" report). Click **Reproduce now**.
   You see **Did not reproduce**: the endpoint refused account A, so the AI-written claim is false.
3. Open **VD-3**. After **Reproduce now** it shows **Reproduced** and names **VD-1** as the earlier report of the same bug.
4. Back in **Space settings > Velidra**, turn on **3. Demo: deploy the fix**. Run VD-1 again: it now shows **Did not reproduce**, which verifies the fix.

## 3. Assign it to the agent (1 minute)

1. Open **VD-4** (reflected XSS). Click the **Agents** button and choose **Velidra**.
2. The answer appears under **Agent sessions** with the verdict, and the same run appears in the Velidra section for everyone who opens the work item.
3. Open **VD-7** (voiding another company's invoice) and assign it to Velidra the same way. It answers **Needs approval** and sends nothing, because the request changes data. In the Velidra section, someone who can edit the work item clicks **Approve and replay**.

The **Velidra triage** page lists every checked report in the space, its verdict and which earlier report it duplicates. Open it from the space sidebar or tab bar; in Jira's newer space layout, click **+** at the end of the space's tabs, scroll to **Apps**, pick **Velidra triage** and click **Add to navigation** once.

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
