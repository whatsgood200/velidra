import { describe, expect, it } from "vitest";
import { fixture, sampleAdf, send } from "./helpers";

type Task = { id: string; contextId: string; status: { state: string; message: unknown } };

async function paused(headers: Record<string, string> = { "x-forge-oauth-user": "user-token", "x-forge-oauth-system": "system-token" }) {
  const f = await fixture();
  await f.forge("/target/demo", { projectKey: "SEC" });
  await f.forge("/target/verify", { projectKey: "SEC" });
  const sample = await sampleAdf("07-void-idor");
  f.jiraIssues.set("SEC-7", sample);
  const plain = (sample.description.content[0]!.content[0]!.text as string);
  const t = await f.token();
  const user = headers;
  const first = (await (await f.rpc(send("SendMessage", "SEC-7", plain), t, user)).json()) as { result: { task: Task } };
  const reply = async (text: string) => {
    const body = { jsonrpc: "2.0", id: "r2", method: "SendMessage", params: { message: { messageId: crypto.randomUUID(), role: "ROLE_USER", taskId: first.result.task.id, contextId: first.result.task.contextId, parts: [{ text }] } } };
    return ((await (await f.rpc(body, t, user)).json()) as { result: { task: Task } }).result.task;
  };
  const voids = () => f.calls.filter((c) => c.startsWith("POST") && c.endsWith("/void")).length;
  return { f, first: first.result.task, reply, voids };
}

describe("approval pause in the agent conversation", () => {
  it("pauses before a data-changing replay, sending nothing yet", async () => {
    const { first, voids } = await paused();
    expect(first.status.state).toBe("TASK_STATE_INPUT_REQUIRED");
    expect(JSON.stringify(first.status.message)).toContain("Needs approval");
    expect(JSON.stringify(first.status.message)).not.toContain("{{");
    expect(voids()).toBe(0);
  });

  it("'approve' from an editor runs it once and reports the verdict", async () => {
    const { reply, voids } = await paused();
    const done = await reply("approve");
    expect(done.status.state).toBe("TASK_STATE_COMPLETED");
    expect(JSON.stringify(done.status.message)).toContain("Reproduced");
    expect(voids()).toBe(2);
  });

  it("any other answer stops, nothing is sent", async () => {
    const { reply, voids } = await paused();
    const done = await reply("no thanks");
    expect(JSON.stringify(done.status.message)).toContain("Stopped");
    expect(voids()).toBe(0);
  });

  it("attack: someone without edit rights cannot approve", async () => {
    const { f, reply, voids } = await paused();
    f.perms.canEdit = false;
    const done = await reply("approve");
    expect(JSON.stringify(done.status.message)).toContain("Only people who can edit");
    expect(voids()).toBe(0);
  });

  it("when the user-token check is unavailable, Jira's permission check for that account decides", async () => {
    const { f, reply, voids } = await paused();
    f.perms.userPathFails = true;
    const done = await reply("approve");
    expect(JSON.stringify(done.status.message)).toContain("Reproduced");
    expect(voids()).toBe(2);
  });

  it("attack: fallback path still refuses someone without edit rights", async () => {
    const { f, reply, voids } = await paused();
    f.perms.userPathFails = true;
    f.perms.canEdit = false;
    const done = await reply("approve");
    expect(JSON.stringify(done.status.message)).toContain("Only people who can edit");
    expect(voids()).toBe(0);
  });

  it("with no Jira token forwarded, the agent hands approval to the panel and sends nothing", async () => {
    const { first, voids } = await paused({});
    expect(first.status.state).toBe("TASK_STATE_COMPLETED");
    expect(JSON.stringify(first.status.message)).toContain("Approve and replay");
    expect(voids()).toBe(0);
  });
});
