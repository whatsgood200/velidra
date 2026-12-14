import { describe, expect, it } from "vitest";
import { isStaleRun } from "../src/lib/stale";

// Regression: SEC-1's run saved by v2.x showed "as account undefined" on 14 Dec 2026.
describe("isStaleRun", () => {
  it("flags runs whose exchanges lack the sending account", () => {
    expect(isStaleRun([{ role: "A" }, {}])).toBe(true);
    expect(isStaleRun([{ role: undefined }])).toBe(true);
  });
  it("accepts complete runs and empty runs", () => {
    expect(isStaleRun([{ role: "A" }, { role: "anonymous" }])).toBe(false);
    expect(isStaleRun([])).toBe(false);
  });
});
