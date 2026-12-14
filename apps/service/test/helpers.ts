import { readFileSync } from "node:fs";
import { join } from "node:path";
import { createLocalJWKSet, exportJWK, generateKeyPair, SignJWT, type JWK } from "jose";
import { createApp as createLedgerly, MemoryStore } from "../../demo-invoices/src/app";
import { createApp } from "../src/app";
import { Db } from "../src/db";
import { DEMO_HOST, tenantFor } from "../src/demo";
import { createExecutor } from "../src/executor";
import { D1TaskStore } from "../src/task-store";
import { memoryD1 } from "./d1";

export const APP_ID = "3f5aa591-c131-446e-a376-0c5fdc068fa5";
export const CLOUD = "11111111-2222-3333-4444-555555555555";
export const OTHER_CLOUD = "99999999-0000-0000-0000-000000000000";
export const FIX_SECRET = "s3cret";

const root = join(__dirname, "../../..");

/** A sample report as Jira would hold it: ADF, with this site's demo tenant written in. */
export async function sampleAdf(id: string, cloud = CLOUD) {
  const tenant = await tenantFor(cloud);
  const text = readFileSync(join(root, "samples/reports", `${id}.md`), "utf8").replaceAll("{{DEMO_HOST}}", DEMO_HOST).replaceAll("{{TENANT}}", tenant);
  const [heading, ...rest] = text.split("\n");
  return { summary: heading!.replace(/^#\s*/, ""), description: { type: "doc", version: 1, content: [{ type: "codeBlock", content: [{ type: "text", text: rest.join("\n").trim() }] }] } };
}

export async function fixture() {
  const { publicKey, privateKey } = await generateKeyPair("RS256");
  const jwk: JWK = { ...(await exportJWK(publicKey)), kid: "k1", alg: "RS256" };
  const jwks = createLocalJWKSet({ keys: [jwk] });
  const db = new Db(memoryD1());
  const ledgerlyStore = new MemoryStore();
  const ledgerly = createLedgerly(ledgerlyStore, { verifyToken: "ledgerlydemo", fixKeySecret: FIX_SECRET });
  /** Issues the fake Jira API serves to the agent, by key. */
  const jiraIssues = new Map<string, { summary: string; description: unknown }>();
  const calls: string[] = [];
  const perms = { canEdit: true, userPathFails: false };
  const fetchImpl = (async (input: RequestInfo | URL, init?: RequestInit) => {
    const req = new Request(input, init);
    const url = new URL(req.url);
    calls.push(`${req.method} ${url.host}${url.pathname}`);
    if (url.host === DEMO_HOST) return ledgerly.fetch(req);
    if (url.host === "api.atlassian.com") {
      const auth = req.headers.get("authorization");
      if (url.pathname.endsWith("/permissions/check")) {
        if (auth !== "Bearer system-token") return new Response("{}", { status: 401 });
        return Response.json({ projectPermissions: [{ permission: "EDIT_ISSUES", issues: perms.canEdit ? [66407] : [] }] });
      }
      if (auth === "Bearer system-token" && url.searchParams.get("fields") === "none") return Response.json({ id: "66407" });
      if (auth !== "Bearer user-token") return new Response("{}", { status: 401 });
      if (url.pathname.endsWith("/mypermissions")) {
        if (perms.userPathFails) return new Response("{}", { status: 403 });
        return Response.json({ permissions: { EDIT_ISSUES: { havePermission: perms.canEdit } } });
      }
      const key = decodeURIComponent(url.pathname.split("/").pop()!);
      const issue = jiraIssues.get(key);
      return issue ? Response.json({ key, fields: issue }) : new Response("{}", { status: 404 });
    }
    return new Response("unexpected host", { status: 599 });
  }) as typeof fetch;
  const app = createApp({ appId: APP_ID, store: new D1TaskStore(db), executor: createExecutor({ db, fetch: fetchImpl }), forge: { db, fetch: fetchImpl, fixSecret: FIX_SECRET }, jwks });
  const token = (o: { sub?: string; aud?: string; iss?: string; exp?: string; cloudId?: string; installationId?: string } = {}) =>
    new SignJWT({ app: { installationId: o.installationId ?? "inst-1", apiBaseUrl: `https://api.atlassian.com/ex/jira/${o.cloudId ?? CLOUD}` }, context: { cloudId: `ari:cloud:jira::site/${o.cloudId ?? CLOUD}` } })
      .setProtectedHeader({ alg: "RS256", kid: "k1" })
      .setSubject(o.sub ?? "user-a")
      .setIssuer(o.iss ?? "forge/invocation-token")
      .setAudience(o.aud ?? `ari:cloud:ecosystem::app/${APP_ID}`)
      .setIssuedAt()
      .setExpirationTime(o.exp ?? "5m")
      .sign(privateKey);
  const rpc = (body: unknown, auth?: string, extra: Record<string, string> = {}) =>
    app.request("/a2a/json-rpc", { method: "POST", headers: { "content-type": "application/json", "a2a-version": "1.0", ...(auth ? { authorization: `Bearer ${auth}` } : {}), ...extra }, body: typeof body === "string" ? body : JSON.stringify(body) });
  /** Call a Forge route the way invokeRemote does; returns the { data, error } body. */
  const forge = async <T = unknown>(path: string, body: unknown, o: Parameters<typeof token>[0] = {}) => {
    const res = await app.request(`/forge${path}`, { method: "POST", headers: { "content-type": "application/json", authorization: `Bearer ${await token(o)}` }, body: JSON.stringify(body) });
    return { status: res.status, ...((await res.json()) as { data: T; error: string | null }) };
  };
  return { app, db, token, rpc, forge, privateKey, jiraIssues, calls, ledgerlyStore, perms };
}

export const send = (method = "SendMessage", key = "SEC-1", description = "GET /t/x/api/invoices/1042") => ({
  jsonrpc: "2.0",
  id: "r1",
  method,
  params: {
    message: {
      messageId: crypto.randomUUID(),
      role: "ROLE_USER",
      parts: [
        { text: "Investigate this report." },
        { data: { userAccountId: "user-a", agentAccountId: "agent-1", issue: { id: "66400", fields: { key, summary: "IDOR on invoices", description } }, invocationType: "ISSUE_MANUAL_TRIGGER" } },
        { data: { browsingContext: { url: "https://example.atlassian.net/browse/SEC-1", product: "jira" } } },
      ],
    },
  },
});
