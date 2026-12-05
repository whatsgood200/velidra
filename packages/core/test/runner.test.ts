import { describe, expect, it } from "vitest";
import { assertEgress, reproduce } from "../src/runner";
import type { ReproPlan, Target } from "../src/types";

const target: Target = {
  baseUrl: "https://app.test",
  verifiedHost: "app.test",
  smokePath: "/me",
  accounts: {
    A: { role: "A", authHeaders: { authorization: "Bearer a" }, values: { id: "1" }, markers: ["alice@x.test"] },
    B: { role: "B", authHeaders: { authorization: "Bearer b" }, values: { id: "2" }, markers: ["bob@x.test"] },
  },
};
const plan: ReproPlan = {
  vulnClass: "idor",
  exploit: { method: "GET", path: "/doc/{{B.id}}", headers: {}, body: null, role: "A" },
  control: { method: "GET", path: "/doc/{{A.id}}", headers: {}, body: null, role: "A" },
  assertion: { kind: "body_contains_marker", of: "B" },
  controlExpect: false,
  origin: "parser",
};

describe("assertEgress", () => {
  it("refuses other hosts, private addresses and odd schemes", () => {
    expect(() => assertEgress(new URL("https://evil.test/"), target)).toThrow(/not the verified target/);
    expect(() => assertEgress(new URL("ftp://app.test/"), target)).toThrow(/only http/);
    const priv = { ...target, verifiedHost: "10.0.0.5" };
    expect(() => assertEgress(new URL("http://10.0.0.5/"), priv)).toThrow(/private/);
  });
});

describe("reproduce", () => {
  it("reports inconclusive, not 'did not reproduce', when the smoke test fails", async () => {
    const v = await reproduce(plan, target, { fetch: async () => new Response("down", { status: 503 }) });
    expect(v.kind).toBe("inconclusive_environment");
  });

  it("refuses a redirect off the verified host by never following it", async () => {
    const seen: string[] = [];
    const f = async (r: Request) => {
      seen.push(r.url);
      if (r.url.endsWith("/me")) return new Response("ok");
      return new Response("", { status: 302, headers: { location: "http://169.254.169.254/" } });
    };
    const v = await reproduce(plan, target, { fetch: f as typeof fetch });
    expect(v.kind).toBe("did_not_reproduce");
    expect(seen.every((u) => u.startsWith("https://app.test/"))).toBe(true);
  });

  it("times out slow targets and says so", async () => {
    const f = (r: Request) =>
      r.url.endsWith("/me")
        ? Promise.resolve(new Response("ok"))
        : new Promise<Response>((_res, rej) => r.signal.addEventListener("abort", () => rej(new Error("aborted"))));
    const v = await reproduce(plan, target, { fetch: f as typeof fetch, timeoutMs: 50 });
    expect(v.kind).toBe("inconclusive_environment");
    expect(v.summary).toMatch(/timed out/);
  });

  it("caps response bodies and redacts credentials in the evidence", async () => {
    const f = async (r: Request) => (r.url.endsWith("/me") ? new Response("ok") : new Response("x".repeat(5000) + "bob@x.test", { headers: { "set-cookie": "s=1" } }));
    const v = await reproduce(plan, target, { fetch: f as typeof fetch, maxBodyBytes: 1000 });
    const ex = v.exchanges.find((e) => e.label === "exploit")!;
    expect(ex.response!.truncated).toBe(true);
    expect(ex.response!.headers["set-cookie"]).toBe("[redacted]");
    expect(ex.request.headers["authorization"]).toBe("[redacted]");
    expect(v.kind).toBe("did_not_reproduce");
  });

  it("asks for approval before any state-changing request", async () => {
    let calls = 0;
    const v = await reproduce({ ...plan, exploit: { ...plan.exploit, method: "DELETE" } }, target, { fetch: (async () => (calls++, new Response("ok"))) as typeof fetch });
    expect(v.kind).toBe("awaiting_approval");
    expect(calls).toBe(0);
  });

  it("needs input when a placeholder has no configured value", async () => {
    const v = await reproduce({ ...plan, exploit: { ...plan.exploit, path: "/doc/{{B.missing}}" } }, target, { fetch: (async () => new Response("ok")) as typeof fetch });
    expect(v.kind).toBe("needs_input");
  });

  it("is inconclusive when the control also matches (marker not specific)", async () => {
    const f = async (r: Request) => new Response(r.url.endsWith("/me") ? "ok" : "bob@x.test");
    const v = await reproduce(plan, target, { fetch: f as typeof fetch });
    expect(v.kind).toBe("inconclusive_environment");
  });
});
