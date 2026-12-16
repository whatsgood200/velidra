// One triage path for both callers: the agent (Jira assignment) and the panel
// (Run again). It plans from the report without a model, replays against the
// project's verified target, stores the run and returns it with every earlier
// or later report that has the same fingerprint.

import { planFromReport, reproduce, type RecordedExchange, type VerdictKind } from "@velidra/core";
import type { Db, TargetRow } from "./db";
import { demoTarget, sha256Hex } from "./demo";

export interface StoredRun {
  status: "done";
  verdict: VerdictKind;
  summary: string;
  vulnClass: string | null;
  planOrigin: "parser" | "model" | null;
  fingerprint: string | null;
  exchanges: RecordedExchange[];
  ranAt: string;
  fixDeployed: boolean | null;
}

export interface TriageInput {
  cloudId: string;
  projectKey: string;
  issueKey: string;
  summary: string;
  text: string;
  approved: boolean;
}

export interface TriageResult {
  run: StoredRun;
  sameFingerprint: { key: string; summary: string }[];
}

export interface TriageDeps {
  db: Db;
  fetch: typeof fetch;
  now?: () => Date;
}

const ISSUE_KEY = /^[A-Z][A-Z0-9_]{0,19}-\d{1,9}$/;
export const MAX_REPORT_CHARS = 100_000;

export async function triage(deps: TriageDeps, input: TriageInput): Promise<TriageResult> {
  if (!ISSUE_KEY.test(input.issueKey) || !input.issueKey.startsWith(`${input.projectKey}-`)) throw new Error("Unexpected work item key.");
  const now = (deps.now ?? (() => new Date()))();
  // Every check counts, replay or not: it bounds requests to targets and writes to storage.
  if (!(await deps.db.takeRun(input.cloudId, now.toISOString().slice(0, 10)))) {
    const run: StoredRun = { status: "done", verdict: "inconclusive_environment", summary: "Velidra reached today's check limit. Nothing was sent or stored. Try again tomorrow.", vulnClass: null, planOrigin: null, fingerprint: null, exchanges: [], ranAt: now.toISOString(), fixDeployed: null };
    return { run, sameFingerprint: [] };
  }
  const target = await deps.db.getTarget(input.cloudId, input.projectKey);
  const base = { status: "done" as const, vulnClass: null, planOrigin: null, fingerprint: null, exchanges: [], ranAt: now.toISOString(), fixDeployed: target?.is_demo ? target.fix_deployed === 1 : null };
  let run: StoredRun;

  if (!target?.verified_host) {
    run = { ...base, verdict: "needs_input", summary: "No verified target for this project yet. Open Project settings > Velidra and verify a staging target first." };
  } else if (input.text.length > MAX_REPORT_CHARS) {
    run = { ...base, verdict: "needs_input", summary: `The report is longer than ${MAX_REPORT_CHARS.toLocaleString("en")} characters. Ask the reporter for the exact request.` };
  } else {
    run = await replay(deps, input, target, base, now);
  }

  const hash = run.fingerprint ? (await sha256Hex(run.fingerprint)).slice(0, 32) : null;
  await deps.db.putRun(input.cloudId, { issue_key: input.issueKey, project_key: input.projectKey, issue_summary: input.summary.slice(0, 500), verdict: run.verdict, fingerprint_hash: hash, ran_at: run.ranAt, record: JSON.stringify(run) });
  const sameFingerprint = hash ? await deps.db.sameFingerprint(input.cloudId, input.projectKey, hash) : [];
  return { run, sameFingerprint };
}

async function replay(deps: TriageDeps, input: TriageInput, row: TargetRow, base: Omit<StoredRun, "verdict" | "summary">, now: Date): Promise<StoredRun> {
  if (!row.is_demo) return { ...base, verdict: "needs_input", summary: "Custom targets are not connected in this build; use the hosted demo target." };
  const tenant = /^\/t\/([a-z0-9]{8,40})\//.exec(row.smoke_path)?.[1];
  if (!tenant) return { ...base, verdict: "inconclusive_environment", summary: "The demo target is misconfigured. Choose the demo target again in Project settings > Velidra." };
  const target = demoTarget(tenant);
  // The title is the work item summary, a separate field; it often names the class.
  const outcome = planFromReport(`${input.summary}\n\n${input.text}`, target, crypto.randomUUID().slice(0, 8));

  if (outcome.kind === "not_auto_reproducible") return { ...base, verdict: "not_auto_reproducible", summary: outcome.reason };
  if (outcome.kind === "needs_model") {
    return { ...base, verdict: "needs_input", summary: `${outcome.reason} Velidra replays a concrete request; ask the reporter for the exact request or curl command.` };
  }
  if (outcome.kind === "needs_input") return { ...base, verdict: "needs_input", summary: outcome.question, fingerprint: outcome.fingerprint };

  const v = await reproduce(outcome.plan, target, { fetch: deps.fetch, approved: input.approved });
  return { ...base, verdict: v.kind, summary: v.summary, exchanges: v.exchanges, vulnClass: outcome.plan.vulnClass, planOrigin: outcome.plan.origin, fingerprint: outcome.fingerprint };
}
