// "Ledgerly", a deliberately vulnerable invoices app that Velidra reproduces
// reports against. All data is fictional. Each Jira install gets its own tenant
// path (/t/<tenant>/...) so judges cannot affect each other's demo state.
//
// Planted bugs (while the tenant is not "fixed"):
//   - IDOR: GET /api/invoices/:id returns any invoice to any signed-in user.
//   - IDOR (state change): POST /api/invoices/:id/void voids any invoice.
//   - Reflected XSS: GET /search?q= echoes q unencoded.
// Correctly protected, for reports that should NOT reproduce:
//   - GET /api/accounts/:userId/billing checks ownership (403).
//   - GET /logout?next= only follows same-site paths.
//   - GET /api/invoices/:id/pdf requires a session (401).

import { Hono } from "hono";

export interface DemoStore {
  isFixed(tenant: string): Promise<boolean>;
  setFixed(tenant: string, fixed: boolean): Promise<void>;
  isVoided(tenant: string, invoiceId: string): Promise<boolean>;
  setVoided(tenant: string, invoiceId: string): Promise<void>;
}

export interface DemoUser {
  id: string;
  name: string;
  email: string;
  token: string;
  company: string;
}

export interface Invoice {
  id: string;
  owner: string;
  customer: string;
  amountCents: number;
  currency: string;
  issued: string;
}

export const USERS: DemoUser[] = [
  { id: "u_1001", name: "Adaeze Okafor", email: "adaeze@kestrelworks.example", token: "ldg_demo_adaeze_7f3k9q", company: "Kestrel Works" },
  { id: "u_2002", name: "Tomas Brandt", email: "tomas@harbourline.example", token: "ldg_demo_tomas_2m8x4v", company: "Harbourline Freight" },
];

export const INVOICES: Invoice[] = [
  { id: "1041", owner: "u_1001", customer: "Ridgeway Dental", amountCents: 184000, currency: "EUR", issued: "2026-11-02" },
  { id: "1042", owner: "u_2002", customer: "Calder & Moss LLP", amountCents: 1295050, currency: "EUR", issued: "2026-11-04" },
  { id: "1043", owner: "u_2002", customer: "Port of Elsfleth", amountCents: 452500, currency: "EUR", issued: "2026-11-18" },
  { id: "1044", owner: "u_1001", customer: "Nordlicht Bakery", amountCents: 31900, currency: "EUR", issued: "2026-11-21" },
];

const TENANT = /^[a-z0-9]{8,40}$/;

type Env = { Variables: { user: DemoUser | null; tenant: string } };

/** The key Velidra sends to flip a tenant's fix switch: HMAC-SHA256(secret, tenant), hex. */
export async function fixKey(secret: string, tenant: string): Promise<string> {
  const k = await crypto.subtle.importKey("raw", new TextEncoder().encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const sig = new Uint8Array(await crypto.subtle.sign("HMAC", k, new TextEncoder().encode(tenant)));
  return [...sig].map((b) => b.toString(16).padStart(2, "0")).join("");
}

function sameString(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

export function createApp(store: DemoStore, opts: { verifyToken?: string; fixKeySecret?: string } = {}) {
  const app = new Hono<Env>();

  app.get("/health", (c) => c.json({ data: { ok: true }, error: null }));

  app.get("/.well-known/:file", (c) => {
    const file = c.req.param("file");
    if (opts.verifyToken && file === `velidra-${opts.verifyToken}.txt`) return c.text(opts.verifyToken);
    return c.json({ data: null, error: "not found" }, 404);
  });

  const t = new Hono<Env>();

  t.use("*", async (c, next) => {
    const tenant = c.req.param("tenant") ?? "";
    if (!TENANT.test(tenant)) return c.json({ data: null, error: "unknown tenant" }, 404);
    c.set("tenant", tenant);
    const auth = c.req.header("authorization") ?? "";
    const token = auth.startsWith("Bearer ") ? auth.slice(7).trim() : "";
    c.set("user", USERS.find((u) => u.token === token) ?? null);
    await next();
  });

  const requireUser = (c: { get: (k: "user") => DemoUser | null }) => c.get("user");

  t.get("/api/me", (c) => {
    const user = requireUser(c);
    if (!user) return c.json({ data: null, error: "sign in required" }, 401);
    return c.json({ data: publicUser(user), error: null });
  });

  t.get("/api/invoices", async (c) => {
    const user = requireUser(c);
    if (!user) return c.json({ data: null, error: "sign in required" }, 401);
    const tenant = c.get("tenant");
    const own = INVOICES.filter((i) => i.owner === user.id);
    return c.json({ data: await Promise.all(own.map((i) => invoiceView(i, store, tenant))), error: null });
  });

  t.get("/api/invoices/:id", async (c) => {
    const user = requireUser(c);
    if (!user) return c.json({ data: null, error: "sign in required" }, 401);
    const tenant = c.get("tenant");
    const inv = INVOICES.find((i) => i.id === c.req.param("id"));
    if (!inv) return c.json({ data: null, error: "invoice not found" }, 404);
    // Planted IDOR: ownership is only checked once the tenant has deployed the fix.
    if (inv.owner !== user.id && (await store.isFixed(tenant))) return c.json({ data: null, error: "invoice not found" }, 404);
    return c.json({ data: await invoiceView(inv, store, tenant), error: null });
  });

  t.get("/api/invoices/:id/pdf", (c) => {
    const user = requireUser(c);
    if (!user) return c.json({ data: null, error: "sign in required" }, 401);
    const inv = INVOICES.find((i) => i.id === c.req.param("id") && i.owner === user.id);
    if (!inv) return c.json({ data: null, error: "invoice not found" }, 404);
    return c.text(`Invoice ${inv.id} for ${inv.customer}. Billed by ${user.name} <${user.email}>.`, 200, { "content-type": "text/plain; charset=utf-8" });
  });

  t.post("/api/invoices/:id/void", async (c) => {
    const user = requireUser(c);
    if (!user) return c.json({ data: null, error: "sign in required" }, 401);
    const tenant = c.get("tenant");
    const inv = INVOICES.find((i) => i.id === c.req.param("id"));
    if (!inv) return c.json({ data: null, error: "invoice not found" }, 404);
    if (inv.owner !== user.id && (await store.isFixed(tenant))) return c.json({ data: null, error: "invoice not found" }, 404);
    await store.setVoided(tenant, inv.id);
    return c.json({ data: await invoiceView(inv, store, tenant), error: null });
  });

  t.get("/api/accounts/:userId/billing", (c) => {
    const user = requireUser(c);
    if (!user) return c.json({ data: null, error: "sign in required" }, 401);
    if (c.req.param("userId") !== user.id) return c.json({ data: null, error: "forbidden" }, 403);
    return c.json({ data: { userId: user.id, email: user.email, plan: "Team", card: "Visa ending 4242" }, error: null });
  });

  t.get("/search", (c) => {
    const q = c.req.query("q") ?? "";
    // Planted reflected XSS: q is written into HTML without encoding.
    const body = `<!doctype html><html><head><title>Search</title></head><body><h1>Ledgerly</h1><p>Results for ${q}</p><p>No invoices match.</p></body></html>`;
    return c.html(body);
  });

  t.get("/logout", (c) => {
    const next = c.req.query("next") ?? "/";
    // Correct: only same-site absolute paths, never "//host" or "/\host".
    const safe = next.startsWith("/") && !next.startsWith("//") && !next.startsWith("/\\") ? next : "/";
    return c.redirect(`/t/${c.get("tenant")}${safe}`, 302);
  });

  t.post("/_demo/fix", async (c) => {
    // Only Velidra (which holds the secret) can flip a tenant's fix switch.
    if (!opts.fixKeySecret) return c.json({ data: null, error: "fix switch disabled" }, 403);
    const given = c.req.header("x-ledgerly-demo-key") ?? "";
    if (!sameString(given, await fixKey(opts.fixKeySecret, c.get("tenant")))) return c.json({ data: null, error: "forbidden" }, 403);
    const body = (await c.req.json().catch(() => null)) as { fixed?: unknown } | null;
    if (!body || typeof body.fixed !== "boolean") return c.json({ data: null, error: "send {\"fixed\": true|false}" }, 400);
    await store.setFixed(c.get("tenant"), body.fixed);
    return c.json({ data: { fixed: body.fixed }, error: null });
  });

  t.get("/_demo/state", async (c) => c.json({ data: { fixed: await store.isFixed(c.get("tenant")) }, error: null }));

  app.route("/t/:tenant", t);
  app.notFound((c) => c.json({ data: null, error: "not found" }, 404));
  return app;
}

function publicUser(u: DemoUser) {
  return { id: u.id, name: u.name, email: u.email, company: u.company };
}

async function invoiceView(i: Invoice, store: DemoStore, tenant: string) {
  const owner = USERS.find((u) => u.id === i.owner)!;
  return {
    id: i.id,
    customer: i.customer,
    amount: (i.amountCents / 100).toFixed(2),
    currency: i.currency,
    issued: i.issued,
    status: (await store.isVoided(tenant, i.id)) ? "void" : "open",
    billedBy: { name: owner.name, email: owner.email, company: owner.company },
  };
}

export class MemoryStore implements DemoStore {
  private fixed = new Set<string>();
  private voided = new Set<string>();
  async isFixed(t: string) {
    return this.fixed.has(t);
  }
  async setFixed(t: string, f: boolean) {
    if (f) this.fixed.add(t);
    else this.fixed.delete(t);
  }
  async isVoided(t: string, id: string) {
    return this.voided.has(`${t}:${id}`);
  }
  async setVoided(t: string, id: string) {
    this.voided.add(`${t}:${id}`);
  }
}
