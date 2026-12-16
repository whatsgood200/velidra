// D1 access. Strongly consistent, so the panel sees the agent's run at once.

export interface TargetRow {
  cloud_id: string;
  project_key: string;
  is_demo: number;
  base_url: string;
  smoke_path: string;
  verification_token: string;
  verified_host: string | null;
  fix_deployed: number;
  updated_at: string;
}

export interface RunRow {
  issue_key: string;
  project_key: string;
  issue_summary: string;
  verdict: string | null;
  fingerprint_hash: string | null;
  ran_at: string;
  record: string;
}

/** Checks per Jira site per day (a judge needs a few dozen). */
export const SITE_DAILY_CAP = 100;
/** Checks across all sites per day: keeps a flood of installs inside the free D1 write quota. */
export const GLOBAL_DAILY_CAP = 3000;
const ALL_SITES = "*";

export class Db {
  constructor(private d1: D1Database) {}

  getTarget(cloudId: string, projectKey: string) {
    return this.d1.prepare("SELECT * FROM targets WHERE cloud_id = ? AND project_key = ?").bind(cloudId, projectKey).first<TargetRow>();
  }

  async putTarget(t: TargetRow) {
    await this.d1
      .prepare(
        `INSERT INTO targets (cloud_id, project_key, is_demo, base_url, smoke_path, verification_token, verified_host, fix_deployed, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
         ON CONFLICT (cloud_id, project_key) DO UPDATE SET is_demo = excluded.is_demo, base_url = excluded.base_url, smoke_path = excluded.smoke_path,
           verification_token = excluded.verification_token, verified_host = excluded.verified_host, fix_deployed = excluded.fix_deployed, updated_at = excluded.updated_at`,
      )
      .bind(t.cloud_id, t.project_key, t.is_demo, t.base_url, t.smoke_path, t.verification_token, t.verified_host, t.fix_deployed, t.updated_at)
      .run();
  }

  getRun(cloudId: string, issueKey: string) {
    return this.d1.prepare("SELECT issue_key, project_key, issue_summary, verdict, fingerprint_hash, ran_at, record FROM runs WHERE cloud_id = ? AND issue_key = ?").bind(cloudId, issueKey).first<RunRow>();
  }

  async putRun(cloudId: string, r: RunRow) {
    await this.d1
      .prepare(
        `INSERT INTO runs (cloud_id, issue_key, project_key, issue_summary, verdict, fingerprint_hash, ran_at, record) VALUES (?, ?, ?, ?, ?, ?, ?, ?)
         ON CONFLICT (cloud_id, issue_key) DO UPDATE SET project_key = excluded.project_key, issue_summary = excluded.issue_summary, verdict = excluded.verdict,
           fingerprint_hash = excluded.fingerprint_hash, ran_at = excluded.ran_at, record = excluded.record`,
      )
      .bind(cloudId, r.issue_key, r.project_key, r.issue_summary, r.verdict, r.fingerprint_hash, r.ran_at, r.record)
      .run();
  }

  async sameFingerprint(cloudId: string, projectKey: string, hash: string) {
    const { results } = await this.d1.prepare("SELECT issue_key AS key, issue_summary AS summary FROM runs WHERE cloud_id = ? AND project_key = ? AND fingerprint_hash = ?").bind(cloudId, projectKey, hash).all<{ key: string; summary: string }>();
    return results;
  }

  async listRuns(cloudId: string, projectKey: string) {
    const { results } = await this.d1.prepare("SELECT issue_key, project_key, issue_summary, verdict, fingerprint_hash, ran_at, record FROM runs WHERE cloud_id = ? AND project_key = ? LIMIT 1000").bind(cloudId, projectKey).all<RunRow>();
    return results;
  }

  /** Counts one check against the site's and the global daily caps; false when either is reached. */
  async takeRun(cloudId: string, day: string): Promise<boolean> {
    const bump = (id: string) =>
      this.d1
        .prepare("INSERT INTO usage (cloud_id, day, runs) VALUES (?, ?, 1) ON CONFLICT (cloud_id, day) DO UPDATE SET runs = runs + 1 RETURNING runs")
        .bind(id, day)
        .first<{ runs: number }>();
    const all = await bump(ALL_SITES);
    if ((all?.runs ?? 0) > GLOBAL_DAILY_CAP) return false;
    const site = await bump(cloudId);
    return (site?.runs ?? 0) <= SITE_DAILY_CAP;
  }

  getTask(cloudId: string, accountId: string, id: string) {
    return this.d1.prepare("SELECT body FROM tasks WHERE cloud_id = ? AND account_id = ? AND id = ?").bind(cloudId, accountId, id).first<{ body: string }>();
  }

  async putTask(cloudId: string, accountId: string, id: string, body: string) {
    await this.d1
      .prepare("INSERT INTO tasks (cloud_id, account_id, id, body, updated_at) VALUES (?, ?, ?, ?, ?) ON CONFLICT (cloud_id, account_id, id) DO UPDATE SET body = excluded.body, updated_at = excluded.updated_at")
      .bind(cloudId, accountId, id, body, new Date().toISOString())
      .run();
  }
}
