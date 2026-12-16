import { describe, expect, it } from "vitest";
import { createApp } from "../src/app";

describe("public legal pages", () => {
  it("serve privacy and terms without a Forge token, and stay closed to writes", async () => {
    const app = createApp({} as never);
    for (const path of ["/privacy", "/terms"]) {
      const res = await app.request(path);
      expect(res.status).toBe(200);
      expect(res.headers.get("content-type")).toContain("text/html");
      expect((await app.request(path, { method: "POST" })).status).toBe(404);
    }
    expect(await (await app.request("/privacy")).text()).toContain("does not store passwords");
  });
});
