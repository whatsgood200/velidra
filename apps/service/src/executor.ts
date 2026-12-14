// The agent itself. Spike version: proves Jira can assign a work item to
// Velidra and receive a result. It reads the work item from the invocation
// data part and answers with a completed task.

import { Role, TaskState, type Message, type Part } from "@a2a-js/sdk";
import { AgentEvent, type AgentExecutor } from "@a2a-js/sdk/server";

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

export function createExecutor(): AgentExecutor {
  return {
    async execute(rc, bus) {
      const { taskId, contextId } = rc;
      const item = workItemFrom(rc.userMessage.parts);
      console.log(JSON.stringify({ event: "execute", taskId, tenant: rc.context.tenant, invocationType: item.invocationType, key: item.key, partKinds: rc.userMessage.parts.map((p) => p.content?.$case) }));
      console.log(JSON.stringify({ event: "payload_shape", data: rc.userMessage.parts.filter((p) => p.content?.$case === "data").map((p) => shapeOf(p.content?.$case === "data" ? p.content.value : null)) }));
      const now = () => new Date().toISOString();
      bus.publish(
        AgentEvent.task({
          id: taskId,
          contextId,
          artifacts: [],
          history: [],
          metadata: {},
          status: { state: TaskState.TASK_STATE_WORKING, message: agentMessage(taskId, contextId, `Reading ${item.key ?? "the work item"}.`), timestamp: now() },
        }),
      );
      bus.publish(
        AgentEvent.statusUpdate({
          taskId,
          contextId,
          metadata: {},
          status: {
            state: TaskState.TASK_STATE_COMPLETED,
            message: agentMessage(taskId, contextId, `Velidra received **${item.key ?? "a work item"}**${item.summary ? `: ${item.summary}` : ""}. Connection check passed.`),
            timestamp: now(),
          },
        }),
      );
    },
    async cancelTask(taskId, bus) {
      bus.publish(
        AgentEvent.statusUpdate({ taskId, contextId: "", metadata: {}, status: { state: TaskState.TASK_STATE_CANCELED, timestamp: new Date().toISOString(), message: undefined } }),
      );
    },
  };
}
