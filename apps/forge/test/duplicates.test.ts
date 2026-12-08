import { describe, expect, it } from "vitest";
import { splitDuplicates } from "../src/lib/duplicates";
import { proofLine } from "../src/lib/proof";
import type { Exchange, TargetView } from "../src/lib/types";

describe("splitDuplicates", () => {
  const list = [
    { key: "SEC-3", summary: "later" },
    { key: "SEC-1", summary: "first" },
    { key: "SEC-12", summary: "much later" },
  ];
  it("the first report is never a duplicate of a later one (regression: SEC-1 shown as duplicate of SEC-3)", () => {
    expect(splitDuplicates("SEC-1", list)).toEqual({ earlier: [], later: [{ key: "SEC-3", summary: "later" }, { key: "SEC-12", summary: "much later" }] });
  });
  it("a later report points at the earlier one, ordered by number not text", () => {
    expect(splitDuplicates("SEC-12", list).earlier.map((r) => r.key)).toEqual(["SEC-1", "SEC-3"]);
  });
});

describe("proofLine", () => {
  const target = {
    accounts: [
      { role: "A", label: "Attacker: Adaeze (Kestrel Works)", authHeader: "", markers: ["adaeze@x.test"], values: {} },
      { role: "B", label: "Victim: Tomas (Harbourline Freight)", authHeader: "", markers: ["tomas@x.test"], values: {} },
    ],
  } as unknown as TargetView;
  const ex = (role: Exchange["role"], status: number, body: string, headers: Record<string, string> = {}): Exchange[] => [
    { label: "exploit", role, request: { method: "GET", url: "https://h/x", headers: {}, body: null }, response: { status, headers, body, truncated: false }, error: null, ms: 0 },
  ];
  it("names the victim's marker and who sent the request", () => {
    expect(proofLine(ex("A", 200, '{"email":"tomas@x.test"}'), target)).toBe("The exploit response contains tomas@x.test, which belongs to account B (Tomas), while the request was sent as account A (Adaeze).");
  });
  it("does not count the sender's own data as proof", () => {
    expect(proofLine(ex("A", 200, "adaeze@x.test"), target)).toMatch(/^The exploit returned HTTP 200 as account A/);
  });
  it("explains an unencoded reflection", () => {
    expect(proofLine(ex("anonymous", 200, "<p><velidra-d3m0></p>", { "content-type": "text/html" }), target)).toMatch(/injected tag <velidra-d3m0> unencoded/);
  });
});
