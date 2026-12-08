// The checks behind a verdict, in the order the engine ran them, so a reader
// can see the verdict was computed from responses and not guessed.

import type { Exchange, RunView } from "./types";

export interface Step {
  /** true passed, false failed, null not reached. */
  ok: boolean | null;
  text: string;
}

export function decisionSteps(run: RunView): Step[] {
  const get = (l: Exchange["label"]) => run.exchanges.find((e) => e.label === l);
  const smokeA = get("smoke-A");
  const smokeB = get("smoke-B");
  const exploit = get("exploit");
  const control = get("control");
  if (!smokeA && !exploit) return [];

  const steps: Step[] = [];
  const s = (e: Exchange | undefined) => (e?.response ? `HTTP ${e.response.status}` : (e?.error ?? "not sent"));
  const ok2xx = (e: Exchange | undefined) => !!e?.response && e.response.status >= 200 && e.response.status < 300;

  const smokeOk = ok2xx(smokeA) && ok2xx(smokeB);
  steps.push({ ok: smokeA ? smokeOk : null, text: `Both test accounts are signed in (${s(smokeA)}, ${s(smokeB)})` });
  if (!smokeOk) {
    steps.push({ ok: null, text: "Exploit not sent: a failed smoke test would make any negative verdict meaningless" });
    return steps;
  }

  const as = (e: Exchange | undefined) => (e?.role === "anonymous" ? "with no session" : `as account ${e?.role}`);
  if (run.verdict === "inconclusive_environment") {
    steps.push({ ok: null, text: `Exploit ${as(exploit)}: ${s(exploit)}, not used` });
    steps.push({ ok: false, text: `Control ${as(control)}: ${s(control)}, did not behave as expected, so no verdict` });
    return steps;
  }
  const exploitHit = run.verdict === "reproduced";
  steps.push({ ok: exploitHit, text: `Exploit ${as(exploit)}: ${s(exploit)}, ${exploitHit ? HIT[run.vulnClass ?? ""] ?? "the bug showed" : MISS[run.vulnClass ?? ""] ?? "the bug did not show"}` });

  const controlOk = run.verdict === "reproduced" || run.verdict === "did_not_reproduce";
  steps.push({ ok: controlOk, text: `Control ${as(control)}: ${s(control)}, ${controlOk ? CONTROL_OK[run.vulnClass ?? ""] ?? "behaved as expected" : "did not behave as expected, so no verdict"}` });
  return steps;
}

const HIT: Record<string, string> = {
  idor: "account B's data came back",
  missing_auth: "protected data came back",
  reflected_xss: "the injected tag came back unencoded",
  open_redirect: "redirected off-site",
};
const MISS: Record<string, string> = {
  idor: "no account B data",
  missing_auth: "no protected data",
  reflected_xss: "no unencoded injected tag",
  open_redirect: "no off-site redirect",
};
const CONTROL_OK: Record<string, string> = {
  idor: "only the account's own data, so the check is specific",
  missing_auth: "the owner sees the data, so the check is meaningful",
  reflected_xss: "a harmless value, so the check is specific",
  open_redirect: "a same-site path, so the check is specific",
};
