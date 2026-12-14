// The agent itself. Spike version: proves Jira can assign a work item to
// Velidra and receive a result. It reads the work item from the invocation
// data part and answers with a completed task.

import { Role, TaskState, type Message, type Part } from "@a2a-js/sdk";
import { AgentEvent, type AgentExecutor } from "@a2a-js/sdk/server";
import { adfToText } from "@velidra/core";
import { triage, type TriageDeps, type TriageResult } from "./triage";

export function agentMessage(taskId: string, contextId: string, text: string): Message {
  return {
    role: Role.ROLE_AGENT,
    parts: [{ content: { $case: "text", value: text }, filename: "", mediaType: "text/markdown", metadata: {} }],
    messageId: crypto.randomUUID(),
    taskId,
    contextId,
    metadata: {},
    extensions: [],
    referenceTaskIds: [],
  };
}

export interface WorkItem {
  id?: string;
  key?: string;
  summary?: string;
  description?: string;
  invocationType?: string;
  invokerAccountId?: string;
}

/**
 * Pull the work item out of Jira's data part. Shape logged from a live Jira
 * call on 14 Dec 2026 (field names only):
 * { userAccountId, agentAccountId, issue: { id, fields: { key, summary, description } }, invocationType }
 * plus a second data part { browsingContext: { url, product } }.
 */
export function workItemFrom(parts: Part[]): WorkItem {
  const rec = (v: unknown): Record<string, unknown> => (v && typeof v === "object" ? (v as Record<string, unknown>) : {});
  const str = (v: unknown) => (typeof v === "string" && v.length > 0 ? v : undefined);
  const datas = parts.map((p) => (p.content?.$case === "data" ? rec(p.content.value) : null)).filter((v): v is Record<string, unknown> => v !== null);
  const ctx = datas.find((d) => "issue" in d || "invocationType" in d) ?? {};
  const issue = rec(ctx.issue);
  const fields = rec(issue.fields);
  return {
    id: str(issue.id),
    key: str(fields.key),
    summary: str(fields.summary),
    description: str(fields.description),
    invocationType: str(ctx.invocationType),
    invokerAccountId: str(ctx.userAccountId),
  };
}

/** Field names only (no values), to learn Jira's payload shape without logging report text. */
export function shapeOf(v: unknown, depth = 0): unknown {
  if (depth > 4) return "…";
  if (Array.isArray(v)) return v.length ? [shapeOf(v[0], depth + 1)] : [];
  if (v && typeof v === "object") return Object.fromEntries(Object.entries(v).map(([k, x]) => [k, shapeOf(x, depth + 1)]));
  return typeof v;
}

const LABEL: Record<string, string> = {
  reproduced: "Reproduced",
  did_not_reproduce: "Did not reproduce",
  inconclusive_environment: "Inconclusive",
  not_auto_reproducible: "Needs a person",
  needs_input: "Needs input",
  awaiting_approval: "Needs approval",
};

const num = (k: string) => Number(k.slice(k.lastIndexOf("-") + 1));

/** Markdown for the Agent sessions entry. The full evidence lives in the panel. */
export function resultMessage(key: string, r: TriageResult): string {
  const lines = [`**${LABEL[r.run.verdict] ?? r.run.verdict}** · ${key}`, "", r.run.summary];
  const earlier = r.sameFingerprint.filter((x) => x.key !== key && num(x.key) < num(key)).sort((a, b) => num(a.key) - num(b.key))[0];
  if (earlier && r.run.verdict === "reproduced") lines.push("", `Same bug as earlier report ${earlier.key}.`);
  if (r.run.exchanges.length) lines.push("", `${r.run.exchanges.length} requests replayed. The requests, responses and a draft reply are in the Velidra panel on ${key}.`);
  return lines.join("\n");
}

interface Invocation {
  cloudId: string;
  fit: { sub?: string; principal?: string; app?: { apiBaseUrl?: string } };
  userToken?: string;
  systemToken?: string;
}

function jiraUrl(inv: Invocation, path: string): URL | null {
  const base = inv.fit.app?.apiBaseUrl;
  if (!base) return null;
  const url = new URL(`${base.replace(/\/$/, "")}${path}`);
  // The token only ever goes to Atlassian's API.
  if (url.protocol !== "https:" || !/(^|\.)atlassian\.(com|net)$|(^|\.)atlassian-dev\.net$/.test(url.hostname)) return null;
  return url;
}

/** Read the description as the invoking user, so Velidra only sees what they can see. */
async function readIssue(inv: Invocation, key: string, fetchImpl: typeof fetch): Promise<{ summary: string; text: string } | null> {
  const url = jiraUrl(inv, `/rest/api/3/issue/${encodeURIComponent(key)}?fields=summary,description`);
  if (!url || !inv.userToken) return null;
  const res = await fetchImpl(url.toString(), { headers: { authorization: `Bearer ${inv.userToken}`, accept: "application/json" } });
  if (!res.ok) {
    console.log(JSON.stringify({ event: "issue_read_failed", status: res.status }));
    return null;
  }
  const j = (await res.json()) as { fields?: { summary?: string; description?: unknown } };
  return { summary: j.fields?.summary ?? "", text: adfToText(j.fields?.description) };
}

/**
 * Approving a data-changing replay needs edit rights on the work item, as in the panel.
 * First as the user (mypermissions); if that call is unavailable, the app asks Jira
 * whether that same account has EDIT_ISSUES (permissions/check). Either way Jira decides.
 */
async function canEdit(inv: Invocation, key: string, fetchImpl: typeof fetch): Promise<boolean> {
  const json = { accept: "application/json", "content-type": "application/json" };
  const asUser = jiraUrl(inv, `/rest/api/3/mypermissions?issueKey=${encodeURIComponent(key)}&permissions=EDIT_ISSUES`);
  if (asUser && inv.userToken) {
    const res = await fetchImpl(asUser.toString(), { headers: { ...json, authorization: `Bearer ${inv.userToken}` } });
    console.log(JSON.stringify({ event: "perm_check", via: "user", status: res.status }));
    if (res.ok) {
      const j = (await res.json()) as { permissions?: { EDIT_ISSUES?: { havePermission?: boolean } } };
      return j.permissions?.EDIT_ISSUES?.havePermission === true;
    }
  } else console.log(JSON.stringify({ event: "perm_check", via: "user", status: "no_token" }));

  const accountId = inv.fit.principal ?? inv.fit.sub;
  const asApp = jiraUrl(inv, "/rest/api/3/permissions/check");
  const issueId = await issueIdOf(inv, key, fetchImpl);
  if (!asApp || !inv.systemToken || !accountId || issueId === null) {
    console.log(JSON.stringify({ event: "perm_check", via: "app", status: "unavailable" }));
    return false;
  }
  const res = await fetchImpl(asApp.toString(), {
    method: "POST",
    headers: { ...json, authorization: `Bearer ${inv.systemToken}` },
    body: JSON.stringify({ accountId, projectPermissions: [{ issues: [issueId], permissions: ["EDIT_ISSUES"] }] }),
  });
  console.log(JSON.stringify({ event: "perm_check", via: "app", status: res.status }));
  if (!res.ok) return false;
  const j = (await res.json()) as { projectPermissions?: { permission: string; issues?: number[] }[] };
  const edit = j.projectPermissions?.find((p) => p.permission === "EDIT_ISSUES");
  return (edit?.issues ?? []).includes(issueId);
}

async function issueIdOf(inv: Invocation, key: string, fetchImpl: typeof fetch): Promise<number | null> {
  const url = jiraUrl(inv, `/rest/api/3/issue/${encodeURIComponent(key)}?fields=none`);
  if (!url || !inv.systemToken) return null;
  const res = await fetchImpl(url.toString(), { headers: { accept: "application/json", authorization: `Bearer ${inv.systemToken}` } });
  if (!res.ok) return null;
  const id = Number(((await res.json()) as { id?: string }).id);
  return Number.isFinite(id) ? id : null;
}

function userText(parts: Part[]): string {
  return parts.map((p) => (p.content?.$case === "text" ? p.content.value : "")).join(" ").trim();
}

/** Without a forwarded Jira token the agent cannot ask Jira who may approve, so the panel decides. */
export function approvalHandoff(key: string, r: TriageResult): string {
  return [`**Needs approval** · ${key}`, "", r.run.summary, "", `Nothing was sent. Someone who can edit ${key} can approve it with **Approve and replay** in the Velidra panel on ${key}.`].join("\n");
}

export function approvalPrompt(key: string, r: TriageResult): string {
  return [`**Needs approval** · ${key}`, "", r.run.summary, "", "This replay sends a request that changes data on your target. Reply **approve** to run it once. Any other reply stops here and nothing is sent."].join("\n");
}

export function createExecutor(deps: TriageDeps): AgentExecutor {
  const status = (taskId: string, contextId: string, state: TaskState, text: string) => ({ state, message: agentMessage(taskId, contextId, text), timestamp: new Date().toISOString() });
  return {
    async execute(rc, bus) {
      const { taskId, contextId } = rc;
      const inv = (rc.context.user as unknown as { invocation?: Invocation }).invocation;
      const paused = rc.task?.status?.state === TaskState.TASK_STATE_INPUT_REQUIRED;
      const item = workItemFrom(rc.userMessage.parts);
      const key = paused ? String(rc.task?.metadata?.issueKey ?? "") : item.key;
      console.log(JSON.stringify({ event: "execute", taskId, tenant: rc.context.tenant, invocationType: item.invocationType, key, resume: paused, userToken: !!inv?.userToken, systemToken: !!inv?.systemToken }));
      // Every turn opens with the task event, including the resumed one (A2A SDK rule; Jira needs it too).
      const working = status(taskId, contextId, TaskState.TASK_STATE_WORKING, paused ? `Checking your answer for ${key}.` : `Reading ${key ?? "the work item"} and planning the replay.`);
      bus.publish(AgentEvent.task(rc.task ? { ...rc.task, status: working } : { id: taskId, contextId, artifacts: [], history: [], metadata: key ? { issueKey: key } : {}, status: working }));
      const update = (state: TaskState, text: string) => bus.publish(AgentEvent.statusUpdate({ taskId, contextId, metadata: {}, status: status(taskId, contextId, state, text) }));
      if (!key || !inv) return update(TaskState.TASK_STATE_FAILED, "Velidra could not tell which work item to check. Open it and choose Agents > Velidra again.");
      try {
        const issue = (await readIssue(inv, key, deps.fetch)) ?? { summary: item.summary ?? "", text: item.description ?? "" };
        const input = { cloudId: inv.cloudId, projectKey: key.slice(0, key.lastIndexOf("-")), issueKey: key, summary: issue.summary || item.summary || "", text: issue.text, approved: false };
        if (paused) {
          if (!/^\s*approve\b/i.test(userText(rc.userMessage.parts))) return update(TaskState.TASK_STATE_COMPLETED, `Stopped. Nothing was sent to the target for ${key}.`);
          if (!(await canEdit(inv, key, deps.fetch))) return update(TaskState.TASK_STATE_COMPLETED, `Only people who can edit ${key} can approve a replay that changes data. Nothing was sent.`);
          return update(TaskState.TASK_STATE_COMPLETED, resultMessage(key, await triage(deps, { ...input, approved: true })));
        }
        const result = await triage(deps, input);
        if (result.run.verdict === "awaiting_approval") {
          if (!inv.userToken && !inv.systemToken) return update(TaskState.TASK_STATE_COMPLETED, approvalHandoff(key, result));
          return update(TaskState.TASK_STATE_INPUT_REQUIRED, approvalPrompt(key, result));
        }
        update(TaskState.TASK_STATE_COMPLETED, resultMessage(key, result));
      } catch (e) {
        console.log(JSON.stringify({ event: "execute_failed", taskId, message: e instanceof Error ? e.message.slice(0, 200) : "error" }));
        update(TaskState.TASK_STATE_FAILED, "Velidra hit an error while checking this report. Try again from the Velidra panel.");
      }
    },
    async cancelTask(taskId, bus) {
      bus.publish(AgentEvent.statusUpdate({ taskId, contextId: "", metadata: {}, status: { state: TaskState.TASK_STATE_CANCELED, timestamp: new Date().toISOString(), message: undefined } }));
    },
  };
}
