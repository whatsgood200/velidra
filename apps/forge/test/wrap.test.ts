import { describe, expect, it } from "vitest";
import { breakable } from "../src/lib/wrap";

describe("breakable", () => {
  it("adds a break point after path separators and keeps the visible text", () => {
    const path = "GET /t/s6c6c4d5e8ceba5a/api/invoices/1042?x=1&y=2";
    const out = breakable(path);
    expect(out.replace(/​/g, "")).toBe(path);
    expect(out).toContain("/​api/​invoices/​1042?​x=​1&​y=​2");
  });
  it("leaves ordinary prose alone", () => {
    expect(breakable("Did not reproduce: account A could not read it.")).toBe("Did not reproduce: account A could not read it.");
  });
});
