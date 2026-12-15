import { describe, expect, it } from "vitest";
import { extractRequests } from "../src/parse-request";
import { classify, unsupportedClass } from "../src/plan";
import { planFromReport } from "../src/report";
import { reproduce } from "../src/runner";
import type { Target } from "../src/types";

const target: Target = {
  baseUrl: "https://app.test",
  verifiedHost: "app.test",
  smokePath: "/me",
  accounts: {
    A: { role: "A", authHeaders: { authorization: "Bearer a" }, values: { invoiceId: "12" }, markers: ["a@x.test"] },
    B: { role: "B", authHeaders: { authorization: "Bearer b" }, values: { invoiceId: "1042" }, markers: ["b@x.test"] },
  },
};

describe("requests written in words (added 15 Dec from held-out misses)", () => {
  it("reads lowercase methods and hand-pasted payloads with spaces", () => {
    const [r] = extractRequests("get /x?q=<img src=x onerror=alert(1)> HTTP/1.1\nhost: app.test\n");
    expect(r?.method).toBe("GET");
    expect(r?.path).toContain("onerror");
  });
  it("reads a URL in a sentence and 'changed it to N'", () => {
    const [r] = extractRequests("I changed the number at the end of https://app.test/api/invoices/12 to 1042 and saw it.");
    expect(r?.path).toBe("/api/invoices/1042");
    expect(r?.source).toBe("prose");
  });
  it("reads a markdown table with method and URL rows", () => {
    const [r] = extractRequests("| Method | POST |\n| URL | https://app.test/api/invoices/1042/void |");
    expect(r?.method).toBe("POST");
    expect(r?.path).toBe("/api/invoices/1042/void");
  });
  it("reads 'POST /path' with a host mentioned in words", () => {
    const [r] = extractRequests("POST /api/invoices/1042/void as another user works, host app.test.");
    expect(r).toMatchObject({ method: "POST", host: "app.test", path: "/api/invoices/1042/void" });
  });
  it("prefers an exact pasted request over prose", () => {
    const rs = extractRequests("See https://app.test/a\n\ncurl https://app.test/b");
    expect(rs.map((r) => r.path)).toEqual(["/b"]);
  });
  it("names browser-only classes instead of guessing", () => {
    expect(unsupportedClass("the void endpoint has no CSRF token")).toContain("cross-site request forgery");
    expect(unsupportedClass("pages lack X-Frame-Options")).toContain("clickjacking");
  });
  it("recognises everyday and Spanish wording for someone else's data", () => {
    expect(classify("it showed an invoice that is not my customer")).toBe("idor");
    expect(classify("void other user's invoice")).toBe("idor");
    expect(classify("puedo ver facturas de otra empresa")).toBe("idor");
    expect(classify("no token needed, returned to anyone")).toBe("missing_auth");
  });
  it("attack: a URL in prose pointing at another host is never fetched", async () => {
    const out = planFromReport("Another user's invoice is visible at https://evil.example/api/invoices/1042", target, "n0nce");
    const calls: string[] = [];
    if (out.kind === "plan") {
      const v = await reproduce(out.plan, target, { fetch: (async (r: Request) => (calls.push(new URL(r.url).host), new Response("{}"))) as typeof fetch });
      expect(v.kind).not.toBe("reproduced");
    }
    expect(calls).not.toContain("evil.example");
  });
});

describe("reports aimed at a host that is not the verified target (bug found 15 Dec)", () => {
  it("answers needs_input naming the host, and plans nothing", () => {
    const out = planFromReport("Another user's invoice is readable:\ncurl https://example.com/api/invoices/1042", target, "n1");
    expect(out.kind).toBe("needs_input");
    if (out.kind === "needs_input") {
      expect(out.question).toContain("example.com");
      expect(out.question).toContain("app.test");
    }
  });
  it("still plans when the report uses a relative path or the verified host", () => {
    expect(planFromReport("Another user's invoice:\nGET /api/invoices/1042 HTTP/1.1\n", target, "n1").kind).toBe("plan");
    expect(planFromReport("Another user's invoice:\ncurl https://app.test/api/invoices/1042", target, "n1").kind).toBe("plan");
  });
});
