// The one interface the resolvers use for engine work. The only implementation
// is the remote service (services/remote.ts); the recorded mock was removed when
// the service went live, so a recording can never be shown as a live result.

import type { QueueRow, RunView, TargetView } from "../lib/types";

export interface ReproduceInput {
  issueKey: string;
  projectKey: string;
  summary: string;
  /** The work item description as Jira stores it (ADF). */
  description: unknown;
  approved: boolean;
}

export interface VelidraService {
  readonly mock: boolean;
  getRun(issueKey: string, projectKey?: string): Promise<RunView>;
  reproduce(input: ReproduceInput): Promise<RunView>;
  /** Every checked report in a project, for the triage queue. */
  listRuns(projectKey: string): Promise<QueueRow[]>;
  getTarget(projectKey: string): Promise<TargetView | null>;
  useDemoTarget(projectKey: string): Promise<TargetView>;
  verifyTarget(projectKey: string): Promise<TargetView>;
  setFixDeployed(projectKey: string, fixed: boolean): Promise<TargetView>;
}
