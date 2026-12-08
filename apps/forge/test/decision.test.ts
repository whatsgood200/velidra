import { describe, expect, it } from "vitest";
import fixtures from "../src/fixtures/samples.json";
import { decisionSteps } from "../src/lib/decision";
import type { Exchange, RunView } from "../src/lib/types";

type F = { id: string; outcome: { vulnClass?: string }; verdict: { kind: RunView["verdict"]; exchanges: Exchange[] } | null; verdictAfterFix: { kind: RunView["verdict"]; exchanges: Exchange[] } | null };
const samples = (fixtures as { samples: F[] }).samples;

function view(id: string, which: "verdict" | "verdictAfterFix" = "verdict"): RunView {
  const s = samples.find((x) => x.id === id)!;
  const v = s[which]!;
  return { status: "done", verdict: v.kind, summary: "", vulnClass: s.outcome.vulnClass ?? null, planOrigin: "parser", fingerprint: null, exchanges: v.exchanges, duplicates: { earlier: [], later: [] }, proof: null, fixDeployed: null, draftReply: null, ranAt: null, mock: true };
}

describe("decisionSteps on real engine output", () => {
  it("real IDOR: every check passes and names account B's data", () => {
    const steps = decisionSteps(view("01-real-idor"));
    expect(steps.map((s) => s.ok)).toEqual([true, true, true]);
    expect(steps[1]!.text).toBe("Exploit as account A: HTTP 200, account B's data came back");
  });

  it("after the fix: the exploit fails, the control still proves the check works", () => {
    const steps = decisionSteps(view("01-real-idor", "verdictAfterFix"));
    expect(steps.map((s) => s.ok)).toEqual([true, false, true]);
    expect(steps[1]!.text).toContain("HTTP 404");
  });

  it("AI-written fake: the exploit gets 403", () => {
    expect(decisionSteps(view("02-ai-fake-idor"))[1]!.text).toBe("Exploit as account A: HTTP 403, no account B data");
  });

  it("missing auth claim: exploit sent with no session", () => {
    expect(decisionSteps(view("09-fake-missing-auth"))[1]!.text).toMatch(/^Exploit with no session: HTTP 401/);
  });

  it("nothing to show when no request was replayed", () => {
    expect(decisionSteps({ ...view("01-real-idor"), exchanges: [] })).toEqual([]);
  });

  it("a failed smoke test stops before the exploit", () => {
    const run = view("01-real-idor");
    const broken = run.exchanges.map((e) => (e.label === "smoke-B" ? { ...e, response: { ...e.response!, status: 401 } } : e));
    const steps = decisionSteps({ ...run, verdict: "inconclusive_environment", exchanges: broken });
    expect(steps.map((s) => s.ok)).toEqual([false, null]);
  });
});
