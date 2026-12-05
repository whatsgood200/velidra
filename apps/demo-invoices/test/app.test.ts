import { describe, expect, it } from "vitest";
import { createApp, MemoryStore } from "../src/app";

const base = "https://ledgerly.test/t/tenant0001";
const A = { authorization: "Bearer ldg_demo_adaeze_7f3k9q" };

describe("demo app", () => {
  it("rejects unknown tenants and anonymous API calls", async () => {
    const app = createApp(new MemoryStore());
    expect((await app.request("https://ledgerly.test/t/BAD!/api/me")).status).toBe(404);
    expect((await app.request(`${base}/api/me`)).status).toBe(401);
  });

  it("the fix endpoint toggles the IDOR for one tenant only", async () => {
    const app = createApp(new MemoryStore());
    expect((await app.request(`${base}/api/invoices/1042`, { headers: A })).status).toBe(200);
    const res = await app.request(`${base}/_demo/fix`, { method: "POST", body: JSON.stringify({ fixed: true }), headers: { "content-type": "application/json" } });
    expect(res.status).toBe(200);
    expect((await app.request(`${base}/api/invoices/1042`, { headers: A })).status).toBe(404);
    expect((await app.request("https://ledgerly.test/t/tenant0002/api/invoices/1042", { headers: A })).status).toBe(200);
  });

  it("rejects a malformed fix body", async () => {
    const app = createApp(new MemoryStore());
    expect((await app.request(`${base}/_demo/fix`, { method: "POST", body: "nope" })).status).toBe(400);
  });

  it("serves the ownership token only for the configured value", async () => {
    const app = createApp(new MemoryStore(), { verifyToken: "tok123" });
    expect(await (await app.request("https://ledgerly.test/.well-known/velidra-tok123.txt")).text()).toBe("tok123");
    expect((await app.request("https://ledgerly.test/.well-known/velidra-other.txt")).status).toBe(404);
  });
});
