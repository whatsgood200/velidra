// Mock adapter for Phase 2. Verdicts and evidence are the engine's real output
// for the sample reports, recorded against the demo app (see
// apps/demo-invoices/test/fixtures.test.ts). Storage, duplicates and the
// demo "fix deployed" switch behave as they will for real.

import { isStaleRun } from "../lib/stale";
import { kvs, WhereConditions } from "@forge/kvs";
import fixtures from "../fixtures/samples.json";
import { splitDuplicates } from "../lib/duplicates";
import { proofLine } from "../lib/proof";
import { draftReply } from "../lib/reply";
import type { Exchange, QueueRow, RunView, TargetView, VerdictKind } from "../lib/types";
import type { ReproduceInput, VelidraService } from "./service";

interface FixtureVerdict {
  kind: VerdictKind;
  summary: string;
  exchanges: Exchange[];
}
interface Fixture {
  id: string;
  summary: string;
  description: string;
  outcome: { kind: string; fingerprint?: string | null; vulnClass?: string; origin?: "parser" | "model"; reason?: string; question?: string };
  verdict: FixtureVerdict | null;
  verdictApproved: FixtureVerdict | null;
  verdictAfterFix: FixtureVerdict | null;
  verdictApprovedAfterFix: FixtureVerdict | null;
}

export const SAMPLES = (fixtures as { samples: Fixture[] }).samples;
export const DEMO_HOST = (fixtures as { host: string }).host;
export const DEMO_TENANT = (fixtures as { tenant: string }).tenant;

const LATENCY_MS = 1200;
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

interface StoredRun extends RunView {
  projectKey: string;
  issueKey?: string;
  issueSummary?: string;
}

export class MockService implements VelidraService {
  readonly mock = true;

  async getRun(issueKey: string): Promise<RunView> {
    const run = (await kvs.get(`run:${issueKey}`)) as StoredRun | undefined;
    if (!run || isStaleRun(run.exchanges)) return emptyRun(true);
    return { ...run, duplicates: await this.duplicates(run.projectKey, run.fingerprint, issueKey), proof: proofLine(run.exchanges, await this.getTarget(run.projectKey)) };
  }

  async reproduce(input: ReproduceInput): Promise<RunView> {
    await sleep(LATENCY_MS);
    const target = await this.getTarget(input.projectKey);
    const sampleId = (await kvs.get(`sample:${input.issueKey}`)) as string | undefined;
    const sample = SAMPLES.find((s) => s.id === sampleId);
    let run: StoredRun;
    if (!target?.verified) {
      run = { ...emptyRun(true), status: "done", verdict: "needs_input", summary: "No verified target for this project yet. Open Project settings > Velidra and verify a staging target first.", ranAt: now(), projectKey: input.projectKey };
    } else if (!sample) {
      run = {
        ...emptyRun(true),
        status: "done",
        verdict: "needs_input",
        summary: "Preview build: only the sample reports run until the Velidra service is connected. Load them from Project settings > Velidra.",
        ranAt: now(),
        projectKey: input.projectKey,
      };
    } else {
      run = this.fromFixture(sample, input, target);
    }
    await kvs.set(`run:${input.issueKey}`, run);
    if (run.fingerprint) await this.index(input.projectKey, run.fingerprint, input.issueKey, input.summary);
    const duplicates = await this.duplicates(input.projectKey, run.fingerprint, input.issueKey);
    const duplicateOf = run.verdict === "reproduced" ? (duplicates.earlier[0]?.key ?? null) : null;
    const withReply = { ...run, duplicates, proof: proofLine(run.exchanges, target), fixDeployed: target?.isDemo ? target.fixDeployed : null, draftReply: run.verdict ? draftReply(run.verdict, { vulnClass: run.vulnClass, summary: run.summary, duplicateOf }) || null : null };
    await kvs.set(`run:${input.issueKey}`, { ...withReply, issueKey: input.issueKey, issueSummary: input.summary, duplicates: { earlier: [], later: [] }, proof: null });
    return withReply;
  }

  private fromFixture(sample: Fixture, input: ReproduceInput, target: TargetView): StoredRun {
    const base = { ...emptyRun(true), status: "done" as const, ranAt: now(), projectKey: input.projectKey };
    const o = sample.outcome;
    if (o.kind === "not_auto_reproducible") return { ...base, verdict: "not_auto_reproducible", summary: o.reason ?? "" };
    if (o.kind === "needs_model") {
      return { ...base, verdict: "needs_input", summary: "The report has no HTTP request or curl command. The model step that turns prose into a request plan runs once the service is connected; until then, ask the reporter for the exact request." };
    }
    if (o.kind === "needs_input") return { ...base, verdict: "needs_input", summary: o.question ?? "", fingerprint: o.fingerprint ?? null };
    const approved = input.approved && sample.verdictApproved;
    const v = (approved ? (target.fixDeployed ? sample.verdictApprovedAfterFix : sample.verdictApproved) : target.fixDeployed ? sample.verdictAfterFix : sample.verdict) ?? sample.verdict!;
    return { ...base, verdict: v.kind, summary: v.summary, exchanges: v.exchanges, vulnClass: o.vulnClass ?? null, planOrigin: o.origin ?? null, fingerprint: o.fingerprint ?? null };
  }

  private async index(projectKey: string, fp: string, issueKey: string, summary: string) {
    const key = `fp:${projectKey}:${await hash(fp)}`;
    const list = ((await kvs.get(key)) as { key: string; summary: string }[] | undefined) ?? [];
    if (!list.some((x) => x.key === issueKey)) list.push({ key: issueKey, summary });
    await kvs.set(key, list);
  }

  private async duplicates(projectKey: string, fp: string | null, issueKey: string) {
    if (!fp) return { earlier: [], later: [] };
    const list = ((await kvs.get(`fp:${projectKey}:${await hash(fp)}`)) as { key: string; summary: string }[] | undefined) ?? [];
    return splitDuplicates(issueKey, list);
  }

  async listRuns(projectKey: string): Promise<QueueRow[]> {
    const rows: QueueRow[] = [];
    let cursor: string | undefined;
    do {
      let q = kvs.query().where("key", WhereConditions.beginsWith(`run:${projectKey}-`)).limit(100);
      if (cursor) q = q.cursor(cursor);
      const page = await q.getMany<StoredRun>();
      for (const { key, value } of page.results) {
        const issueKey = key.slice(4);
        const dup = await this.duplicates(projectKey, value.fingerprint, issueKey);
        rows.push({ key: issueKey, summary: value.issueSummary ?? "", verdict: value.verdict, vulnClass: value.vulnClass, duplicateOf: value.verdict === "reproduced" ? (dup.earlier[0]?.key ?? null) : null, ranAt: value.ranAt });
      }
      cursor = page.nextCursor;
    } while (cursor);
    return rows;
  }

  async getTarget(projectKey: string): Promise<TargetView | null> {
    return ((await kvs.get(`target:${projectKey}`)) as TargetView | undefined) ?? null;
  }

  async useDemoTarget(projectKey: string): Promise<TargetView> {
    const t: TargetView = {
      baseUrl: `https://${DEMO_HOST}/t/${DEMO_TENANT}`,
      verifiedHost: null,
      verificationToken: "vld_" + DEMO_TENANT,
      verified: false,
      smokePath: `/t/${DEMO_TENANT}/api/me`,
      accounts: [
        { role: "A", label: "Attacker: Adaeze (Kestrel Works)", authHeader: "Authorization: Bearer ldg_demo_adaeze_••••", markers: ["adaeze@kestrelworks.example"], values: { userId: "u_1001", invoiceId: "1041", invoiceId2: "1044" } },
        { role: "B", label: "Victim: Tomas (Harbourline Freight)", authHeader: "Authorization: Bearer ldg_demo_tomas_••••", markers: ["tomas@harbourline.example"], values: { userId: "u_2002", invoiceId: "1042", invoiceId2: "1043" } },
      ],
      isDemo: true,
      fixDeployed: false,
    };
    await kvs.set(`target:${projectKey}`, t);
    return t;
  }

  async verifyTarget(projectKey: string): Promise<TargetView> {
    await sleep(LATENCY_MS);
    const t = await this.getTarget(projectKey);
    if (!t) throw new Error("Add a target first.");
    const verified = { ...t, verified: true, verifiedHost: new URL(t.baseUrl).host };
    await kvs.set(`target:${projectKey}`, verified);
    return verified;
  }

  async setFixDeployed(projectKey: string, fixed: boolean): Promise<TargetView> {
    const t = await this.getTarget(projectKey);
    if (!t?.isDemo) throw new Error("The fix switch only exists for the demo app.");
    const next = { ...t, fixDeployed: fixed };
    await kvs.set(`target:${projectKey}`, next);
    return next;
  }

  async markSample(issueKey: string, sampleId: string): Promise<void> {
    await kvs.set(`sample:${issueKey}`, sampleId);
  }
}

export function emptyRun(mock: boolean): RunView {
  return { status: "not_run", verdict: null, summary: "", vulnClass: null, planOrigin: null, fingerprint: null, exchanges: [], duplicates: { earlier: [], later: [] }, proof: null, fixDeployed: null, draftReply: null, ranAt: null, mock };
}

function now() {
  return new Date().toISOString();
}

/** KVS keys allow a limited character set, so fingerprints are hashed. */
async function hash(s: string): Promise<string> {
  const { createHash } = await import("node:crypto");
  return createHash("sha256").update(s).digest("hex").slice(0, 32);
}
