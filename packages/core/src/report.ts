// From report text to a plan, without a model. When this returns "needs_model",
// the service asks the model for a ReproPlan and validates it the same way.

import { fingerprint } from "./fingerprint";
import { extractRequests } from "./parse-request";
import { buildPlan, classify, unsupportedClass } from "./plan";
import type { ParsedRequest, ReproPlan, Target, VulnClass } from "./types";

export type ReportPlanOutcome =
  | { kind: "plan"; plan: ReproPlan; request: ParsedRequest; fingerprint: string }
  | { kind: "not_auto_reproducible"; reason: string }
  | { kind: "needs_input"; question: string; fingerprint: string | null }
  | { kind: "needs_model"; reason: string };

export function planFromReport(text: string, target: Target, nonce: string): ReportPlanOutcome {
  const cls = classify(text);
  if (cls === "unsupported") {
    return {
      kind: "not_auto_reproducible",
      reason: `This report claims a ${unsupportedClass(text) ?? "class of bug"}, which cannot be settled by replaying web requests. A person should review it.`,
    };
  }
  const requests = extractRequests(text);
  if (requests.length === 0) return { kind: "needs_model", reason: "No raw HTTP request or curl command in the report." };
  if (cls === null) return { kind: "needs_model", reason: "The report does not name a supported vulnerability class." };

  // Every request names a host and none is the verified target: replaying the path
  // on our target would answer a question the reporter did not ask.
  const verified = target.verifiedHost.toLowerCase();
  const hosts = [...new Set(requests.map((r) => r.host?.toLowerCase().replace(/:\d+$/, "") ?? null))];
  if (!hosts.includes(null) && !hosts.includes(verified)) {
    return {
      kind: "needs_input",
      question: `The report sends its request to ${hosts.join(", ")}, but this project's verified target is ${target.verifiedHost}. Velidra only replays against a verified target, so nothing was sent. Confirm the bug applies to ${target.verifiedHost}, or add that host as a target.`,
      fingerprint: null,
    };
  }

  const req = pickRequest(requests, cls, target);
  const fp = fingerprint(cls, req);
  const result = buildPlan(cls, req, target, nonce);
  if (!result.ok) return { kind: "needs_input", question: result.question, fingerprint: fp };
  return { kind: "plan", plan: result.plan, request: req, fingerprint: fp };
}

/** Prefer a request aimed at the target host, then the one most likely to carry the bug. */
function pickRequest(requests: ParsedRequest[], cls: VulnClass, target: Target): ParsedRequest {
  const onTarget = requests.filter((r) => r.host === null || r.host === target.verifiedHost);
  const pool = onTarget.length > 0 ? onTarget : requests;
  const score = (r: ParsedRequest) => {
    const all = r.path + " " + (r.body ?? "");
    if (cls === "idor") return Object.values(target.accounts.B.values).some((v) => all.includes(v)) ? 2 : 0;
    if (cls === "reflected_xss") return /%3C|<|%22|javascript/i.test(all) ? 2 : 0;
    if (cls === "open_redirect") return /=(https?%3A|https?:|%2F%2F|\/\/)/i.test(all) ? 2 : 0;
    return 1;
  };
  return [...pool].sort((a, b) => score(b) - score(a))[0]!;
}
