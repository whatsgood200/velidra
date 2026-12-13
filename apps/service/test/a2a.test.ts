import { describe, expect, it } from "vitest";
import { SignJWT, generateKeyPair } from "jose";
import { APP_ID, fixture, send } from "./helpers";

describe("A2A endpoint", () => {
  it("health check is open", async () => {
    const { app } = await fixture();
    expect((await app.request("/healthz")).status).toBe(204);
  });

  it("SendMessage with a valid Forge token completes and names the work item", async () => {
    const { rpc, token } = await fixture();
    const res = await rpc(send(), await token());
    expect(res.status).toBe(200);
    const body = (await res.json()) as { result: { task: { id: string; status: { state: string; message: unknown } } } };
    expect(body.result.task.status.state).toBe("TASK_STATE_COMPLETED");
    expect(JSON.stringify(body.result.task.status.message)).toContain("SEC-1");
  });

  it("GetTask returns the stored task to the same user, from KV (another isolate)", async () => {
    const { rpc, token } = await fixture();
    const t = await token();
    const started = (await (await rpc(send(), t)).json()) as { result: { task: { id: string } } };
    const got = (await (await rpc({ jsonrpc: "2.0", id: "g", method: "GetTask", params: { id: started.result.task.id } }, t)).json()) as { result?: { id: string } };
    expect(got.result?.id).toBe(started.result.task.id);
  });

  it("SendStreamingMessage answers as SSE with the task event first", async () => {
    const { rpc, token } = await fixture();
    const res = await rpc(send("SendStreamingMessage"), await token());
    expect(res.headers.get("content-type")).toContain("text/event-stream");
    const events = (await res.text()).split("\n\n").filter(Boolean).map((e) => JSON.parse(e.replace(/^data: /, "")));
    expect(Object.keys(events[0].result)).toContain("task");
    expect(JSON.stringify(events.at(-1))).toContain("TASK_STATE_COMPLETED");
  });

  it("rejects malformed JSON after auth", async () => {
    const { rpc, token } = await fixture();
    expect((await rpc("{nope", await token())).status).toBe(400);
  });
});

describe("attacks on the A2A endpoint", () => {
  const rejected = async (auth: string | undefined) => {
    const { rpc } = await fixture();
    const res = await rpc(send(), auth);
    expect(res.status).toBe(401);
  };

  it("no token", () => rejected(undefined));
  it("garbage token", () => rejected("abc.def.ghi"));
  it("unsigned alg:none token", async () => {
    const b64 = (o: object) => Buffer.from(JSON.stringify(o)).toString("base64url");
    await rejected(`${b64({ alg: "none", kid: "k1" })}.${b64({ sub: "x", aud: `ari:cloud:ecosystem::app/${APP_ID}`, iss: "forge/invocation-token" })}.`);
  });
  it("token signed by a key not in Atlassian's JWKS", async () => {
    const { privateKey } = await generateKeyPair("RS256");
    await rejected(await new SignJWT({ app: { installationId: "i" }, context: { cloudId: "11111111-2222" } }).setProtectedHeader({ alg: "RS256", kid: "k1" }).setIssuer("forge/invocation-token").setAudience(`ari:cloud:ecosystem::app/${APP_ID}`).setExpirationTime("5m").sign(privateKey));
  });
  it("token for another Forge app", async () => {
    const { token } = await fixture();
    // fixture() makes a fresh key each call, so sign and send with the same fixture
    const f = await fixture();
    void token;
    expect((await f.rpc(send(), await f.token({ aud: "ari:cloud:ecosystem::app/00000000-0000-0000-0000-000000000000" }))).status).toBe(401);
  });
  it("wrong issuer", async () => {
    const f = await fixture();
    expect((await f.rpc(send(), await f.token({ iss: "someone-else" }))).status).toBe(401);
  });
  it("expired token", async () => {
    const f = await fixture();
    expect((await f.rpc(send(), await f.token({ exp: "-1m" }))).status).toBe(401);
  });
  it("token without a site id", async () => {
    const f = await fixture();
    expect((await f.rpc(send(), await f.token({ cloudId: "not-a-site" }))).status).toBe(401);
  });
  it("another user on the same site cannot read my task", async () => {
    const f = await fixture();
    const started = (await (await f.rpc(send(), await f.token({ sub: "user-a" }))).json()) as { result: { task: { id: string } } };
    const other = (await (await f.rpc({ jsonrpc: "2.0", id: "g", method: "GetTask", params: { id: started.result.task.id } }, await f.token({ sub: "user-b" }))).json()) as { result?: unknown; error?: unknown };
    expect(other.result).toBeUndefined();
    expect(other.error).toBeDefined();
  });
  it("another site cannot read my task", async () => {
    const f = await fixture();
    const started = (await (await f.rpc(send(), await f.token())).json()) as { result: { task: { id: string } } };
    const other = (await (await f.rpc({ jsonrpc: "2.0", id: "g", method: "GetTask", params: { id: started.result.task.id } }, await f.token({ cloudId: "ari:cloud:jira::site/99999999-0000-0000-0000-000000000000" }))).json()) as { result?: unknown };
    expect(other.result).toBeUndefined();
  });
  it("oversized body is refused", async () => {
    const f = await fixture();
    expect((await f.rpc("x".repeat(300 * 1024), await f.token())).status).toBe(413);
  });
});
