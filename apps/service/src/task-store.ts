// A2A task store on D1. Jira polls GetTask on a different request from the one
// that created the task, and Workers isolates share no memory, so tasks must be
// durable. Rows are scoped by Jira site and invoking account, both from the
// verified token, so one site or user can never load another's task.

import { Task } from "@a2a-js/sdk";
import type { ServerCallContext, TaskStore } from "@a2a-js/sdk/server";
import type { Db } from "./db";

export class D1TaskStore implements TaskStore {
  constructor(private db: Db) {}

  private scope(context: ServerCallContext) {
    return [context.tenant ?? "none", context.user?.userName || "unknown"] as const;
  }

  async load(taskId: string, context: ServerCallContext) {
    const row = await this.db.getTask(...this.scope(context), taskId);
    return row ? Task.fromJSON(JSON.parse(row.body)) : undefined;
  }

  async save(task: Task, context: ServerCallContext) {
    await this.db.putTask(...this.scope(context), task.id, JSON.stringify(Task.toJSON(task)));
  }

  // Jira does not list tasks; answer with an empty page rather than scan.
  async list(params: { pageSize?: number }) {
    return { tasks: [], nextPageToken: "", pageSize: params.pageSize ?? 0, totalSize: 0 };
  }
}
