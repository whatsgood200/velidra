/** Static privacy and terms pages linked from the Atlassian installation page. No input, no storage. */

const page = (title: string, body: string) => `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>${title} · Velidra</title>
<style>body{font:16px/1.6 system-ui,sans-serif;max-width:42rem;margin:3rem auto;padding:0 1.25rem;color:#1a1a1a}h1{font-size:1.75rem}h2{font-size:1.1rem;margin-top:2rem}</style>
</head><body><h1>${title}</h1>${body}<p><small>Last updated 16 December 2026.</small></p></body></html>`;

export const PRIVACY = page("Velidra privacy policy", `
<p>Velidra is a Jira app that replays a reported web request against a staging app the site has verified, and shows the evidence on the work item. This page says what it stores and why.</p>
<h2>What Velidra stores</h2>
<ul>
<li>The Jira site's cloud ID, the project key, and the verified target host.</li>
<li>For each check: the work item key, the verdict, the requests sent and the responses received, with Authorization headers and cookies removed, and a fingerprint used to find duplicate reports.</li>
<li>Atlassian account IDs of the person who asked the agent, so each person's agent conversations stay separate.</li>
<li>A count of checks per site per day, used to enforce daily limits.</li>
</ul>
<p>Velidra does not store passwords, Atlassian tokens, email addresses or names.</p>
<h2>Where it is stored</h2>
<p>In a Cloudflare D1 database operated for Velidra, and in Atlassian's Forge storage for the app (only the keys and titles of sample work items it created). The service runs on Cloudflare Workers.</p>
<h2>Who it is shared with</h2>
<p>Nobody. Requests are sent only to the target host the site verified, or to the hosted demo app Ledgerly when the site chooses the demo target.</p>
<h2>Deleting data</h2>
<p>A site admin can ask for every record for their site to be deleted through the support contact on the app's installation page. Requests are handled within 30 days.</p>
`);

export const TERMS = page("Velidra terms of service", `
<p>Velidra is provided free, as is, without warranty, under the MIT licence for its source code.</p>
<ul>
<li>Point Velidra only at systems you own or are authorised to test. Target verification exists to enforce this; do not work around it.</li>
<li>A Velidra verdict is evidence to support a human decision, not a security guarantee. "Did not reproduce" means the replay did not show the reported behaviour on that target at that time.</li>
<li>Daily limits apply per site and across all sites. Service may be interrupted or withdrawn.</li>
<li>To the extent the law allows, the author is not liable for losses from using Velidra.</li>
</ul>
`);
