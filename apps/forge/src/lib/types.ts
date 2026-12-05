// What the panel shows for one work item. Shared by the resolver and the UI.

export type VerdictKind =
  | "reproduced"
  | "did_not_reproduce"
  | "inconclusive_environment"
  | "not_auto_reproducible"
  | "needs_input"
  | "awaiting_approval";

export interface Exchange {
  label: "smoke-A" | "smoke-B" | "exploit" | "control";
  request: { method: string; url: string; headers: Record<string, string>; body: string | null };
  response: { status: number; headers: Record<string, string>; body: string; truncated: boolean } | null;
  error: string | null;
  ms: number;
}

export interface RunView {
  status: "not_run" | "done";
  verdict: VerdictKind | null;
  summary: string;
  vulnClass: string | null;
  planOrigin: "parser" | "model" | null;
  fingerprint: string | null;
  exchanges: Exchange[];
  /** Other work items in this project with the same fingerprint. */
  duplicates: { key: string; summary: string }[];
  draftReply: string | null;
  ranAt: string | null;
  /** True while the UI runs on the mock adapter (Phase 2). Shown on screen. */
  mock: boolean;
}

export interface TargetView {
  baseUrl: string;
  verifiedHost: string | null;
  verificationToken: string;
  verified: boolean;
  smokePath: string;
  accounts: { role: "A" | "B"; label: string; authHeader: string; markers: string[]; values: Record<string, string> }[];
  isDemo: boolean;
  fixDeployed: boolean;
}
