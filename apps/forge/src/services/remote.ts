// The live adapter: every engine action runs in the Velidra service on
// Cloudflare Workers, reached through the manifest's remote with a Forge
// Invocation Token. The service takes the Jira site from that token.

import { invokeRemote } from "@forge/api";
import { emptyRun, toRunView, type ServiceRun } from "../lib/run-view";
import type { QueueRow, RunView, TargetView } from "../lib/types";
import type { ReproduceInput, VelidraService } from "./service";

const REMOTE = "velidra-service";

async function call<T>(path: string, body: unknown): Promise<T> {
  const res = await invokeRemote(REMOTE, { path: `/forge${path}`, method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) });
  let parsed: { data: T; error: string | null } | null = null;
  try {
    parsed = (await res.json()) as { data: T; error: string | null };
  } catch {
    /* handled below */
  }
  if (!parsed) throw new Error(`The Velidra service did not answer (HTTP ${res.status}).`);
  if (parsed.error) throw new Error(parsed.error);
  return parsed.data;
}

type RunResult = { run: ServiceRun | null; sameFingerprint: { key: string; summary: string }[] };

export class RemoteService implements VelidraService {
  readonly mock = false;

  async getRun(issueKey: string, projectKey?: string): Promise<RunView> {
    const [r, target] = await Promise.all([call<RunResult>("/run/get", { issueKey }), projectKey ? this.getTarget(projectKey) : Promise.resolve(null)]);
    return r.run ? toRunView(issueKey, r.run, r.sameFingerprint, target) : emptyRun();
  }

  async reproduce(input: ReproduceInput): Promise<RunView> {
    const r = await call<RunResult>("/run", { issueKey: input.issueKey, projectKey: input.projectKey, summary: input.summary, description: input.description, approved: input.approved });
    return toRunView(input.issueKey, r.run, r.sameFingerprint, await this.getTarget(input.projectKey));
  }

  listRuns(projectKey: string): Promise<QueueRow[]> {
    return call<QueueRow[]>("/runs", { projectKey });
  }

  getTarget(projectKey: string): Promise<TargetView | null> {
    return call<TargetView | null>("/target/get", { projectKey });
  }

  useDemoTarget(projectKey: string): Promise<TargetView> {
    return call<TargetView>("/target/demo", { projectKey });
  }

  verifyTarget(projectKey: string): Promise<TargetView> {
    return call<TargetView>("/target/verify", { projectKey });
  }

  setFixDeployed(projectKey: string, fixed: boolean): Promise<TargetView> {
    return call<TargetView>("/target/fix", { projectKey, fixed });
  }
}
