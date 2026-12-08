// One sentence that says what in the evidence proves the verdict, so nobody
// has to read raw JSON to see it.

import type { Exchange, TargetView } from "./types";

export function proofLine(exchanges: Exchange[], target: TargetView | null): string | null {
  const exploit = exchanges.find((e) => e.label === "exploit");
  if (!exploit?.response) return null;
  const body = exploit.response.body.toLowerCase();
  for (const acc of target?.accounts ?? []) {
    const m = acc.markers.find((x) => x && body.includes(x.toLowerCase()));
    if (m && exploit.role !== acc.role) return `The exploit response contains ${m}, which belongs to account ${acc.role} (${firstName(acc.label)}), while the request was sent ${who(exploit.role, target)}.`;
  }
  const canary = /<velidra-[a-z0-9]+>/.exec(exploit.response.body);
  if (canary && (exploit.response.headers["content-type"] ?? "").includes("html")) return `The HTML response contains the injected tag ${canary[0]} unencoded, so a script in its place would run.`;
  const loc = exploit.response.headers["location"];
  if (loc && /velidra-canary\.invalid/.test(loc)) return `The response redirects to ${loc}, a host outside the target.`;
  return `The exploit returned HTTP ${exploit.response.status} ${who(exploit.role, target)}; the protected data did not come back.`;
}

function who(role: Exchange["role"], target: TargetView | null): string {
  if (role === "anonymous") return "with no session";
  const acc = target?.accounts.find((a) => a.role === role);
  return `as account ${role}${acc ? ` (${firstName(acc.label)})` : ""}`;
}

function firstName(label: string): string {
  return /:\s*([^(]+?)\s*(\(|$)/.exec(label)?.[1] ?? label;
}
