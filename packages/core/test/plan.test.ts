import { describe, expect, it } from "vitest";
import { buildPlan, classify } from "../src/plan";
import { fingerprint, pathTemplate } from "../src/fingerprint";
import type { ParsedRequest, Target } from "../src/types";

const target: Target = {
  baseUrl: "https://app.test",
  verifiedHost: "app.test",
  smokePath: "/me",
  accounts: {
    A: { role: "A", authHeaders: { authorization: "Bearer a" }, values: { invoiceId: "12", userId: "u_1" }, markers: ["a@x.test"] },
    B: { role: "B", authHeaders: { authorization: "Bearer b" }, values: { invoiceId: "1042", userId: "u_2" }, markers: ["b@x.test"] },
  },
};
const req = (path: string, extra: Partial<ParsedRequest> = {}): ParsedRequest => ({
  method: "GET", host: "app.test", scheme: "https", path, headers: { authorization: "Bearer reporter", accept: "application/json", "content-length": "0" }, body: null, source: "raw-http", ...extra,
});

describe("classify", () => {
  it("recognises supported classes and refuses unsupported ones", () => {
    expect(classify("Critical IDOR in billing")).toBe("idor");
    expect(classify("Reflected XSS in search")).toBe("reflected_xss");
    expect(classify("Open redirect on logout")).toBe("open_redirect");
    expect(classify("PDFs download without authentication")).toBe("missing_auth");
    expect(classify("SSRF via logo URL")).toBe("unsupported");
    expect(classify("Stored XSS in comments")).toBe("unsupported");
    expect(classify("The button is the wrong colour")).toBeNull();
  });
});

describe("buildPlan", () => {
  it("IDOR: replaces the victim's id, strips the reporter's session, controls with A's own object", () => {
    const r = buildPlan("idor", req("/api/invoices/1042"), target, "n1");
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.plan.exploit).toMatchObject({ path: "/api/invoices/{{B.invoiceId}}", role: "A", headers: { accept: "application/json" } });
    expect(r.plan.control.path).toBe("/api/invoices/{{A.invoiceId}}");
    expect(r.plan.assertion).toEqual({ kind: "body_contains_marker", of: "B" });
    expect(r.plan.controlExpect).toBe(false);
  });

  it("IDOR: never matches an id inside a longer number", () => {
    const r = buildPlan("idor", req("/api/invoices/10420"), target, "n1");
    expect(r).toMatchObject({ ok: false, reason: "needs_input" });
  });

  it("missing auth: anonymous exploit, owner control that must show the marker", () => {
    const r = buildPlan("missing_auth", req("/api/invoices/1042/pdf"), target, "n1");
    if (!r.ok) throw new Error("expected plan");
    expect(r.plan.exploit.role).toBe("anonymous");
    expect(r.plan.control.role).toBe("B");
    expect(r.plan.controlExpect).toBe(true);
  });

  it("XSS: swaps the reporter's payload for a canary", () => {
    const r = buildPlan("reflected_xss", req("/search?page=1&q=%3Cscript%3Ealert(1)%3C%2Fscript%3E", { headers: {} }), target, "abc");
    if (!r.ok) throw new Error("expected plan");
    expect(r.plan.exploit.path).toBe("/search?page=1&q=%3Cvelidra-abc%3E");
    expect(r.plan.exploit.role).toBe("anonymous");
    expect(r.plan.control.path).toBe("/search?page=1&q=velidraabc");
  });

  it("open redirect: points the destination at the canary host", () => {
    const r = buildPlan("open_redirect", req("/logout?next=https://evil.example/x"), target, "abc");
    if (!r.ok) throw new Error("expected plan");
    expect(decodeURIComponent(r.plan.exploit.path)).toBe("/logout?next=https://velidra-canary.invalid/velidra-abc");
  });
});

describe("fingerprint", () => {
  it("templates ids so two reports on the same endpoint match", () => {
    expect(pathTemplate("/api/invoices/1042?x=1")).toBe("/api/invoices/:id");
    const a = fingerprint("idor", req("/api/invoices/1042"));
    const b = fingerprint("idor", req("/api/invoices/7", { source: "curl" }));
    expect(a).toBe(b);
    expect(fingerprint("idor", req("/api/accounts/9/billing"))).not.toBe(a);
  });
});
