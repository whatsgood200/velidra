# Limits, stated

What Velidra is not, yet.

- **Targets.** This build replays only against the hosted Ledgerly demo app. Connecting your own staging target (token file plus two test accounts with sealed credentials) is designed and the verification code exists, but the settings page does not offer it yet.
- **Bug classes.** Velidra replays IDOR, missing authentication, reflected XSS and open redirect. It names, and sends to a person, classes that need a browser, a debugger or an out-of-band listener: stored and DOM XSS, CSRF, clickjacking, SSRF, SQL injection, RCE, memory-safety bugs and others.
- **Reading reports.** Requests are read without a model: raw HTTP, curl, a URL in a sentence or table, or "POST /path". A report that describes the bug only in prose gets "Needs input" and a request for the exact request. No model is used anywhere in this build.
- **Accuracy evidence.** 30 labelled reports against one demo app with three planted bugs, written by us. On the 21 written before any run, 11 were right the first time; the parser was then improved from those misses, so the later 21 of 21 is not a held-out score. The outside check is curl's 49 published AI slop reports (0 marked Reproduced). See [eval/README.md](../eval/README.md).
- **Agent approval.** Jira does not forward user credentials to the agent endpoint, so the agent cannot check who is approving. It stops and hands approval to the panel, which does.
- **Agent replies** in Agent sessions are visible only to the person who started the session (Jira's rule). The shared record is the Velidra panel.
- **Trust.** The Velidra service holds the demo fix-switch secret and runs on our Cloudflare account. It stores targets, runs (requests and responses, credentials redacted) and agent tasks per Jira site in D1.
- **Dependencies.** If the Velidra service or Cloudflare is down, the panel shows an error and nothing is replayed. Jira itself is unaffected.
- **Usage.** No outside users yet. All runs so far are ours, on our demo site.
- **Security.** Not audited. Each deploy had a written abuse review with an attack test per finding: [threat-model.md](threat-model.md).
