import { describe, expect, it } from "vitest";
import { draftReply } from "../src/lib/reply";

describe("draftReply", () => {
  it("names the duplicate when a reproduced report repeats an earlier one", () => {
    const r = draftReply("reproduced", { vulnClass: "idor", summary: "Reproduced: x", duplicateOf: "SEC-1" });
    expect(r).toContain("SEC-1");
    expect(r).toContain("duplicate");
  });

  it("explains a negative result with the replay facts, not a dismissal", () => {
    const r = draftReply("did_not_reproduce", { vulnClass: "idor", summary: "Did not reproduce: account A could not read account B's data (HTTP 403).", duplicateOf: null });
    expect(r).toContain("account A could not read account B's data (HTTP 403)");
    expect(r).toContain("two separate test accounts");
  });

  it("drafts nothing while the environment or an approval blocks a verdict", () => {
    expect(draftReply("inconclusive_environment", { vulnClass: null, summary: "", duplicateOf: null })).toBe("");
    expect(draftReply("awaiting_approval", { vulnClass: null, summary: "", duplicateOf: null })).toBe("");
  });

  it("never uses dashes as punctuation in reporter-facing text", () => {
    for (const v of ["reproduced", "did_not_reproduce", "not_auto_reproducible", "needs_input"] as const) {
      expect(draftReply(v, { vulnClass: "idor", summary: "Reproduced: y", duplicateOf: null })).not.toMatch(/[–—]/);
    }
  });
});
