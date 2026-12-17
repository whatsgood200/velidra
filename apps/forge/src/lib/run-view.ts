// Turns a run stored by the Velidra service into what the panel shows:
// duplicates split by arrival order, the proof sentence and the draft reply.

import { splitDuplicates } from "./duplicates";
import { proofLine } from "./proof";
import { draftReply } from "./reply";
import { isStaleRun } from "./stale";
import type { Exchange, RunView, TargetView, VerdictKind } from "./types";

export interface ServiceRun {
  verdict: VerdictKind;
  summary: string;
  vulnClass: string | null;
  planOrigin: "parser" | "model" | null;
  fingerprint: string | null;
  exchanges: Exchange[];
  ranAt: string;
  fixDeployed: boolean | null;
}

export function emptyRun(): RunView {
  return { status: "not_run", verdict: null, summary: "", vulnClass: null, planOrigin: null, fingerprint: null, exchanges: [], duplicates: { earlier: [], later: [] }, proof: null, fixDeployed: null, draftReply: null, ranAt: null, mock: false };
}

export function toRunView(issueKey: string, run: ServiceRun | null, sameFingerprint: { key: string; summary: string }[], target: TargetView | null): RunView {
  if (!run || isStaleRun(run.exchanges)) return emptyRun();
  const duplicates = splitDuplicates(issueKey, sameFingerprint);
  const duplicateOf = run.verdict === "reproduced" ? (duplicates.earlier[0]?.key ?? null) : null;
  return {
    status: "done",
    verdict: run.verdict,
    summary: run.summary,
    vulnClass: run.vulnClass,
    planOrigin: run.planOrigin,
    fingerprint: run.fingerprint,
    exchanges: run.exchanges,
    duplicates,
    proof: proofLine(run.exchanges, target),
    // "Ran with the fix ..." is only true when a request went out.
    fixDeployed: run.exchanges.length > 0 ? run.fixDeployed : null,
    draftReply: draftReply(run.verdict, { vulnClass: run.vulnClass, summary: run.summary, duplicateOf }) || null,
    ranAt: run.ranAt,
    mock: false,
  };
}
