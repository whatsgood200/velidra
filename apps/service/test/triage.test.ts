import { describe, expect, it } from "vitest";
import { GLOBAL_DAILY_CAP, SITE_DAILY_CAP } from "../src/db";
import { tenantFor } from "../src/demo";
import { CLOUD, OTHER_CLOUD, fixture, sampleAdf, send } from "./helpers";

type Run = { verdict: string; summary: string; exchanges: unknown[]; fixDeployed: boolean | null };
type RunResult = { run: Run; sameFingerprint: { key: string }[] };

async function ready() {
  const f = await fixture();
  expect((await f.forge("/target/demo", { projectKey: "SEC" })).error).toBeNull();
  const v = await f.forge<{ verified: boolean; verifiedHost: string }>("/target/verify", { projectKey: "SEC" });
  expect(v.data?.verified).toBe(true);
  const run = async (issueKey: string, sample: string, approved = false) => {
    const s = await sampleAdf(sample);
    return f.forge<RunResult>("/run", { issueKey, projectKey: "SEC", summary: s.summary, description: s.description, approved });
  };
  return { ...f, run };
}

describe("triage through the Forge routes", () => {
  it("demo target uses a tenant derived from the site, starts unfixed, verifies", async () => {
    const f = await fixture();
    const t = await f.forge<{ smokePath: string; fixDeployed: boolean; verified: boolean }>("/target/demo", { projectKey: "SEC" });
    expect(t.data?.smokePath).toBe(`/t/${await tenantFor(CLOUD)}/api/me`);
    expect(t.data?.fixDeployed).toBe(false);
    expect(t.data?.verified).toBe(false);
    expect(await tenantFor(CLOUD)).not.toBe(await tenantFor(OTHER_CLOUD));
  });

  it("the real IDOR reproduces, the AI fake does not, and the run is stored", async () => {
    const f = await ready();
    expect((await f.run("SEC-1", "01-real-idor")).data?.run.verdict).toBe("reproduced");
    expect((await f.run("SEC-2", "02-ai-fake-idor")).data?.run.verdict).not.toBe("reproduced");
    const got = await f.forge<RunResult>("/run/get", { issueKey: "SEC-1" });
    expect(got.data?.run.verdict).toBe("reproduced");
  });

  it("duplicates share a fingerprint and the queue names the earlier report", async () => {
    const f = await ready();
    await f.run("SEC-1", "01-real-idor");
    const dup = await f.run("SEC-3", "03-duplicate-idor");
    expect(dup.data?.sameFingerprint.map((x) => x.key).sort()).toEqual(["SEC-1", "SEC-3"]);
    const rows = await f.forge<{ key: string; duplicateOf: string | null }[]>("/runs", { projectKey: "SEC" });
    expect(rows.data?.find((r) => r.key === "SEC-3")?.duplicateOf).toBe("SEC-1");
    expect(rows.data?.find((r) => r.key === "SEC-1")?.duplicateOf).toBeNull();
  });

  it("after the fix is deployed the same report no longer reproduces", async () => {
    const f = await ready();
    expect((await f.forge<{ fixDeployed: boolean }>("/target/fix", { projectKey: "SEC", fixed: true })).data?.fixDeployed).toBe(true);
    const r = await f.run("SEC-1", "01-real-idor");
    expect(r.data?.run.verdict).toBe("did_not_reproduce");
    expect(r.data?.run.fixDeployed).toBe(true);
  });

  it("a data-changing replay waits for approval, then runs", async () => {
    const f = await ready();
    expect((await f.run("SEC-7", "07-void-idor")).data?.run.verdict).toBe("awaiting_approval");
    expect((await f.run("SEC-7", "07-void-idor", true)).data?.run.verdict).toBe("reproduced");
  });

  it("out-of-scope and prose-only reports get a reason, no replay", async () => {
    const f = await ready();
    const ssrf = await f.run("SEC-5", "05-ssrf-out-of-scope");
    expect(ssrf.data?.run.verdict).toBe("not_auto_reproducible");
    const prose = await f.run("SEC-8", "08-prose-only");
    expect(prose.data?.run.verdict).toBe("needs_input");
    expect(prose.data?.run.exchanges).toEqual([]);
  });
});

describe("the agent runs the same triage", () => {
  it("reads the issue as the user and answers with the verdict", async () => {
    const f = await ready();
    f.jiraIssues.set("SEC-1", await sampleAdf("01-real-idor"));
    const res = await f.rpc(send("SendMessage", "SEC-1"), await f.token(), { "x-forge-oauth-user": "user-token" });
    const body = (await res.json()) as { result: { task: { status: { state: string; message: unknown } } } };
    expect(body.result.task.status.state).toBe("TASK_STATE_COMPLETED");
    expect(JSON.stringify(body.result.task.status.message)).toContain("Reproduced");
    expect(f.calls).toContain("GET api.atlassian.com/ex/jira/" + CLOUD + "/rest/api/3/issue/SEC-1");
    expect((await f.forge<RunResult>("/run/get", { issueKey: "SEC-1" })).data?.run.verdict).toBe("reproduced");
  });
});

describe("attacks on triage", () => {
  it("another site cannot read this site's run or target", async () => {
    const f = await ready();
    await f.run("SEC-1", "01-real-idor");
    expect((await f.forge<RunResult>("/run/get", { issueKey: "SEC-1" }, { cloudId: OTHER_CLOUD })).data?.run).toBeNull();
    expect((await f.forge("/target/get", { projectKey: "SEC" }, { cloudId: OTHER_CLOUD })).data).toBeNull();
    expect((await f.forge<unknown[]>("/runs", { projectKey: "SEC" }, { cloudId: OTHER_CLOUD })).data).toEqual([]);
  });

  it("another site's fix switch does not change this site's demo", async () => {
    const f = await ready();
    await f.forge("/target/demo", { projectKey: "SEC" }, { cloudId: OTHER_CLOUD });
    await f.forge("/target/fix", { projectKey: "SEC", fixed: true }, { cloudId: OTHER_CLOUD });
    expect((await f.run("SEC-1", "01-real-idor")).data?.run.verdict).toBe("reproduced");
  });

  it("Forge routes refuse calls without a valid token", async () => {
    const f = await fixture();
    const res = await f.app.request("/forge/run/get", { method: "POST", body: JSON.stringify({ issueKey: "SEC-1" }) });
    expect(res.status).toBe(401);
    expect((await f.forge("/run/get", { issueKey: "SEC-1" }, { aud: "ari:cloud:ecosystem::app/someone-else" })).status).toBe(401);
  });

  it("rejects malformed keys and a work item outside the project", async () => {
    const f = await ready();
    expect((await f.forge("/run/get", { issueKey: "../../etc" })).status).toBe(400);
    expect((await f.forge("/run", { issueKey: "OPS-1", projectKey: "SEC", summary: "", description: null })).status).toBe(400);
    expect((await f.forge("/target/get", { projectKey: "sec; drop table" })).status).toBe(400);
  });

  it("no verified target means no replay", async () => {
    const f = await fixture();
    await f.forge("/target/demo", { projectKey: "SEC" });
    const s = await sampleAdf("01-real-idor");
    const r = await f.forge<RunResult>("/run", { issueKey: "SEC-1", projectKey: "SEC", summary: s.summary, description: s.description });
    expect(r.data?.run.verdict).toBe("needs_input");
    expect(f.calls.filter((c) => c.includes("/api/invoices"))).toEqual([]);
  });

  it("a report pointing at another host is refused, not fetched", async () => {
    const f = await ready();
    const doc = { type: "doc", content: [{ type: "codeBlock", content: [{ type: "text", text: "IDOR: I can read invoice 1042 of another user.\nGET /api/invoices/1042 HTTP/1.1\nHost: evil.example\nAuthorization: Bearer x" }] }] };
    const r = await f.forge<RunResult>("/run", { issueKey: "SEC-20", projectKey: "SEC", summary: "x", description: doc });
    expect(r.data?.run.verdict).toBe("needs_input");
    expect(r.data?.run.summary).toContain("evil.example");
    expect(f.calls.some((c) => c.includes("evil.example"))).toBe(false);
    // Not replayed on the verified target either: that would answer a different question.
    expect(f.calls.some((c) => c.includes("/api/invoices/1042"))).toBe(false);
  });

  it("the daily cap stops replays for that site only", async () => {
    const f = await ready();
    const day = new Date().toISOString().slice(0, 10);
    for (let i = 0; i < SITE_DAILY_CAP; i++) await f.db.takeRun(CLOUD, day);
    const r = await f.run("SEC-1", "01-real-idor");
    expect(r.data?.run.verdict).toBe("inconclusive_environment");
    expect(r.data?.run.summary).toContain("limit");
    expect(await f.db.takeRun(OTHER_CLOUD, day)).toBe(true);
  });

  it("verification fails when the target does not serve the token", async () => {
    const f = await fixture();
    await f.forge("/target/demo", { projectKey: "SEC" });
    await f.db.putTarget({ ...(await f.db.getTarget(CLOUD, "SEC"))!, verification_token: "wrongtoken" });
    const v = await f.forge("/target/verify", { projectKey: "SEC" });
    expect(v.status).toBe(400);
    expect(v.error).toContain("did not return the verification token");
  });

  it("attack: many sites together cannot exceed the global daily cap, and nothing is stored past it", async () => {
    const f = await ready();
    const day = new Date().toISOString().slice(0, 10);
    for (let i = 0; i < GLOBAL_DAILY_CAP; i++) await f.db.takeRun(`site-${i % 97}`, day);
    const r = await f.run("SEC-1", "01-real-idor");
    expect(r.data?.run.verdict).toBe("inconclusive_environment");
    expect(r.data?.run.summary).toContain("limit");
    expect(f.calls.filter((c) => c.includes("/api/invoices"))).toEqual([]);
  });

  it("a check that sends no request still counts, so storage writes are capped too", async () => {
    const f = await ready();
    const day = new Date().toISOString().slice(0, 10);
    for (let i = 0; i < SITE_DAILY_CAP; i++) await f.db.takeRun(CLOUD, day);
    const prose = await f.run("SEC-8", "08-prose-only");
    expect(prose.data?.run.summary).toContain("limit");
    expect((await f.forge<{ run: unknown }>("/run/get", { issueKey: "SEC-8" })).data?.run).toBeNull();
  });
});
