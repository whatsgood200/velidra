// The one interface the resolvers use for engine work. Phase 2 runs the mock
// (real engine output recorded from the demo app); Phase 4 swaps in the remote
// A2A service without touching the UI.

import type { QueueRow, RunView, TargetView } from "../lib/types";

export interface ReproduceInput {
  issueKey: string;
  projectKey: string;
  summary: string;
  approved: boolean;
}

export interface VelidraService {
  readonly mock: boolean;
  getRun(issueKey: string): Promise<RunView>;
  reproduce(input: ReproduceInput): Promise<RunView>;
  /** Every checked report in a project, for the triage queue. */
  listRuns(projectKey: string): Promise<QueueRow[]>;
  getTarget(projectKey: string): Promise<TargetView | null>;
  useDemoTarget(projectKey: string): Promise<TargetView>;
  verifyTarget(projectKey: string): Promise<TargetView>;
  setFixDeployed(projectKey: string, fixed: boolean): Promise<TargetView>;
  /** Remember which sample a newly created work item came from. */
  markSample(issueKey: string, sampleId: string): Promise<void>;
}
