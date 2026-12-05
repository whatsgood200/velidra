// Draft replies to the reporter, written from the verdict by plain code. A
// person edits and approves every reply; Velidra never sends one by itself.

import type { VerdictKind } from "./types";

export function draftReply(verdict: VerdictKind, ctx: { vulnClass: string | null; summary: string; duplicateOf: string | null }): string {
  const what = className(ctx.vulnClass);
  switch (verdict) {
    case "reproduced":
      if (ctx.duplicateOf) {
        return [
          "Hi, thank you for the report.",
          `We reproduced this ${what} on our staging environment. It matches an earlier report (${ctx.duplicateOf}) that we are already fixing, so we are closing this one as a duplicate.`,
          "Thanks for taking the time to send it.",
        ].join("\n\n");
      }
      return [
        "Hi, thank you for the report.",
        `We reproduced the ${what} on our staging environment and confirmed the impact you described. It is now triaged and assigned for a fix.`,
        "We will let you know when the fix is deployed and verified.",
      ].join("\n\n");
    case "did_not_reproduce":
      return [
        "Hi, thank you for the report.",
        `We replayed the request in your report against our staging environment with two separate test accounts, and it did not reproduce: ${stripPrefix(ctx.summary)}`,
        "If you have a request and response that show the issue, please send them with the exact steps, and we will look again.",
      ].join("\n\n");
    case "not_auto_reproducible":
      return [
        "Hi, thank you for the report.",
        "This type of issue needs manual review on our side. A member of the security team will look at it and reply.",
      ].join("\n\n");
    case "needs_input":
      return [
        "Hi, thank you for the report.",
        "To reproduce this we need the exact HTTP request (method, URL, headers and body) and the response you received. Could you send them?",
      ].join("\n\n");
    case "inconclusive_environment":
    case "awaiting_approval":
      return "";
  }
}

function className(c: string | null): string {
  switch (c) {
    case "idor":
      return "access control issue (IDOR)";
    case "missing_auth":
      return "missing authentication issue";
    case "reflected_xss":
      return "reflected cross-site scripting issue";
    case "open_redirect":
      return "open redirect";
    default:
      return "issue";
  }
}

function stripPrefix(summary: string): string {
  const s = summary.replace(/^(Did not reproduce|Reproduced):\s*/i, "");
  return s.charAt(0).toLowerCase() + s.slice(1);
}
