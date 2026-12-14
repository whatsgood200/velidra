import { createLocalJWKSet, exportJWK, generateKeyPair, SignJWT, type JWK } from "jose";
import { createApp } from "../src/app";
import { createExecutor } from "../src/executor";
import { KvTaskStore } from "../src/task-store";

export const APP_ID = "3f5aa591-c131-446e-a376-0c5fdc068fa5";
export const CLOUD = "11111111-2222-3333-4444-555555555555";

export class MemoryKv {
  map = new Map<string, string>();
  async get(k: string) {
    return this.map.get(k) ?? null;
  }
  async put(k: string, v: string) {
    this.map.set(k, v);
  }
}

export async function fixture() {
  const { publicKey, privateKey } = await generateKeyPair("RS256");
  const jwk: JWK = { ...(await exportJWK(publicKey)), kid: "k1", alg: "RS256" };
  const jwks = createLocalJWKSet({ keys: [jwk] });
  const kv = new MemoryKv();
  const app = createApp({ appId: APP_ID, store: new KvTaskStore(kv as unknown as KVNamespace), executor: createExecutor(), jwks });
  const token = (o: { sub?: string; aud?: string; iss?: string; exp?: string; cloudId?: string; installationId?: string } = {}) =>
    new SignJWT({ app: { installationId: o.installationId ?? "inst-1", apiBaseUrl: "https://api.example.invalid" }, context: { cloudId: o.cloudId ?? `ari:cloud:jira::site/${CLOUD}` } })
      .setProtectedHeader({ alg: "RS256", kid: "k1" })
      .setSubject(o.sub ?? "user-a")
      .setIssuer(o.iss ?? "forge/invocation-token")
      .setAudience(o.aud ?? `ari:cloud:ecosystem::app/${APP_ID}`)
      .setIssuedAt()
      .setExpirationTime(o.exp ?? "5m")
      .sign(privateKey);
  const rpc = (body: unknown, auth?: string, extra: Record<string, string> = {}) =>
    app.request("/a2a/json-rpc", { method: "POST", headers: { "content-type": "application/json", "a2a-version": "1.0", ...(auth ? { authorization: `Bearer ${auth}` } : {}), ...extra }, body: typeof body === "string" ? body : JSON.stringify(body) });
  return { app, kv, token, rpc, privateKey };
}

export const send = (method = "SendMessage", key = "SEC-1") => ({
  jsonrpc: "2.0",
  id: "r1",
  method,
  params: {
    message: {
      messageId: crypto.randomUUID(),
      role: "ROLE_USER",
      parts: [{ text: "Investigate this report." }, { data: { userAccountId: "user-a", agentAccountId: "agent-1", issue: { id: "66400", fields: { key, summary: "IDOR on invoices", description: "GET /t/x/api/invoices/1042" } }, invocationType: "ISSUE_MANUAL_TRIGGER" } },
        { data: { browsingContext: { url: "https://example.atlassian.net/browse/SEC-1", product: "jira" } } }],
    },
  },
});
