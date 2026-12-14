// Routes the Forge app's resolvers call through invokeRemote. Every call carries
// a Forge Invocation Token; the Jira site comes from the token, the work item
// and project keys from the resolver's own context (never from the browser).

import { Hono } from "hono";
import { adfToText } from "@velidra/core";
import type { Db } from "./db";
import { setFix, toView, useDemo, verify } from "./targets";
import { triage, type StoredRun } from "./triage";
import type { ForgeInvocation } from "./fit";

export interface ForgeApiDeps {
  db: Db;
  fetch: typeof fetch;
  fixSecret: string;
}

type Vars = { Variables: { invocation: ForgeInvocation; rawBody: string } };

const PROJECT = /^[A-Z][A-Z0-9_]{0,19}$/;
const ISSUE = /^[A-Z][A-Z0-9_]{0,19}-\d{1,9}$/;

function projectOf(body: Record<string, unknown>): string {
  const pk = String(body.projectKey ?? "");
  if (!PROJECT.test(pk)) throw new Error("Unexpected project key.");
  return pk;
}

function issueOf(body: Record<string, unknown>): string {
  const k = String(body.issueKey ?? "");
  if (!ISSUE.test(k)) throw new Error("Unexpected work item key.");
  return k;
}

function json(raw: string): Record<string, unknown> {
  try {
    const v = JSON.parse(raw) as unknown;
    if (v && typeof v === "object" && !Array.isArray(v)) return v as Record<string, unknown>;
  } catch {
    /* fall through */
  }
  throw new Error("Body must be a JSON object.");
}

const num = (k: string) => Number(k.slice(k.lastIndexOf("-") + 1));

export function forgeApi(deps: ForgeApiDeps) {
  const r = new Hono<Vars>();
  const ok = <T>(data: T) => ({ data, error: null });

  r.onError((e, c) => {
    console.log(JSON.stringify({ event: "forge_api_error", path: c.req.path, message: e.message.slice(0, 200) }));
    return c.json({ data: null, error: e.message }, 400);
  });

  r.post("/run/get", async (c) => {
    const body = json(c.get("rawBody"));
    const cloudId = c.get("invocation").cloudId;
    const row = await deps.db.getRun(cloudId, issueOf(body));
    if (!row) return c.json(ok({ run: null, sameFingerprint: [] }));
    const sameFingerprint = row.fingerprint_hash ? await deps.db.sameFingerprint(cloudId, row.project_key, row.fingerprint_hash) : [];
    return c.json(ok({ run: JSON.parse(row.record) as StoredRun, sameFingerprint }));
  });

  r.post("/run", async (c) => {
    const body = json(c.get("rawBody"));
    const issueKey = issueOf(body);
    const projectKey = projectOf(body);
    const result = await triage(
      { db: deps.db, fetch: deps.fetch },
      { cloudId: c.get("invocation").cloudId, projectKey, issueKey, summary: String(body.summary ?? ""), text: adfToText(body.description), approved: body.approved === true },
    );
    return c.json(ok(result));
  });

  r.post("/runs", async (c) => {
    const cloudId = c.get("invocation").cloudId;
    const rows = await deps.db.listRuns(cloudId, projectOf(json(c.get("rawBody"))));
    const out = rows.map((row) => {
      const run = JSON.parse(row.record) as StoredRun;
      const earlier = row.fingerprint_hash
        ? rows.filter((o) => o.fingerprint_hash === row.fingerprint_hash && num(o.issue_key) < num(row.issue_key)).sort((a, b) => num(a.issue_key) - num(b.issue_key))[0]
        : undefined;
      return { key: row.issue_key, summary: row.issue_summary, verdict: run.verdict, vulnClass: run.vulnClass, duplicateOf: run.verdict === "reproduced" ? (earlier?.issue_key ?? null) : null, ranAt: run.ranAt };
    });
    return c.json(ok(out));
  });

  r.post("/target/get", async (c) => {
    const row = await deps.db.getTarget(c.get("invocation").cloudId, projectOf(json(c.get("rawBody"))));
    return c.json(ok(row ? toView(row) : null));
  });
  r.post("/target/demo", async (c) => c.json(ok(await useDemo(deps.db, c.get("invocation").cloudId, projectOf(json(c.get("rawBody"))), deps.fixSecret, deps.fetch))));
  r.post("/target/verify", async (c) => c.json(ok(await verify(deps.db, c.get("invocation").cloudId, projectOf(json(c.get("rawBody"))), deps.fetch))));
  r.post("/target/fix", async (c) => {
    const body = json(c.get("rawBody"));
    return c.json(ok(await setFix(deps.db, c.get("invocation").cloudId, projectOf(body), body.fixed === true, deps.fixSecret, deps.fetch)));
  });

  return r;
}
