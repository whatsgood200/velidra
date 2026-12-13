// A2A task store on Workers KV. Workers isolates do not share memory, and Jira
// polls GetTask on a different request from the one that created the task, so
// tasks must be durable. Keys are scoped by Jira site and invoking user, so one
// site or user can never load another's task.

import { Task } from "@a2a-js/sdk";
import type { ServerCallContext, TaskStore } from "@a2a-js/sdk/server";

const TTL_SECONDS = 60 * 60 * 24 * 7;

export class KvTaskStore implements TaskStore {
  constructor(private kv: KVNamespace) {}

  private key(id: string, context: ServerCallContext) {
    return `task:${context.tenant ?? "none"}:${context.user?.userName || "unknown"}:${id}`;
  }

  async load(taskId: string, context: ServerCallContext) {
    const raw = await this.kv.get(this.key(taskId, context));
    return raw ? Task.fromJSON(JSON.parse(raw)) : undefined;
  }

  async save(task: Task, context: ServerCallContext) {
    await this.kv.put(this.key(task.id, context), JSON.stringify(Task.toJSON(task)), { expirationTtl: TTL_SECONDS });
  }

  // Jira does not list tasks; answer with an empty page rather than scan KV.
  async list(params: { pageSize?: number }) {
    return { tasks: [], nextPageToken: "", pageSize: params.pageSize ?? 0, totalSize: 0 };
  }
}
