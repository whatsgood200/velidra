// Resolvers for the issue panel and project settings page. Work item keys and
// project keys come from the Forge context, never from the UI payload.

import Resolver from "@forge/resolver";
import api, { route } from "@forge/api";
import { textToAdf, toAdf } from "./lib/adf";
import { MockService, SAMPLES } from "./services/mock";
import type { VelidraService } from "./services/service";

const service: VelidraService = new MockService();
const resolver = new Resolver();

interface Ctx {
  extension: { issue?: { key: string; id?: string }; project?: { key: string; id?: string } };
}

function issueKey(ctx: Ctx): string {
  const key = ctx.extension.issue?.key;
  if (!key) throw new Error("This action needs a work item.");
  return key;
}

function projectKey(ctx: Ctx): string {
  const key = ctx.extension.project?.key;
  if (!key) throw new Error("This action needs a project.");
  return key;
}

type Result<T> = { data: T; error: null } | { data: null; error: string };

async function wrap<T>(name: string, fn: () => Promise<T>): Promise<Result<T>> {
  try {
    return { data: await fn(), error: null };
  } catch (e) {
    const message = e instanceof Error ? e.message : String(e);
    console.error(`resolver ${name} failed: ${message}`);
    return { data: null, error: message };
  }
}

async function jira(path: ReturnType<typeof route>, init?: { method?: string; body?: unknown }) {
  const res = await api.asUser().requestJira(path, {
    method: init?.method ?? "GET",
    headers: { Accept: "application/json", "Content-Type": "application/json" },
    body: init?.body === undefined ? undefined : JSON.stringify(init.body),
  });
  if (!res.ok) {
    const text = await res.text();
    throw new Error(`Jira returned ${res.status}: ${text.slice(0, 300)}`);
  }
  return res.status === 204 ? null : res.json();
}

resolver.define("getRun", ({ context }) =>
  wrap("getRun", async () => {
    const key = issueKey(context as Ctx);
    const pk = (context as Ctx).extension.project?.key ?? key.split("-")[0]!;
    return { run: await service.getRun(key), target: await service.getTarget(pk) };
  }),
);

resolver.define("reproduce", ({ payload, context }) =>
  wrap("reproduce", async () => {
    const key = issueKey(context as Ctx);
    const issue = (await jira(route`/rest/api/3/issue/${key}?fields=summary,project`)) as { fields: { summary: string; project: { key: string } } };
    return service.reproduce({ issueKey: key, projectKey: issue.fields.project.key, summary: issue.fields.summary, approved: (payload as { approved?: unknown })?.approved === true });
  }),
);

resolver.define("postReply", ({ payload, context }) =>
  wrap("postReply", async () => {
    const key = issueKey(context as Ctx);
    const text = String((payload as { text?: unknown })?.text ?? "").trim();
    if (text.length === 0) throw new Error("The reply is empty.");
    if (text.length > 10_000) throw new Error("The reply is longer than 10,000 characters.");
    const comment = (await jira(route`/rest/api/3/issue/${key}/comment`, { method: "POST", body: { body: textToAdf(text) } })) as { id: string };
    return { commentId: comment.id };
  }),
);

resolver.define("getTarget", ({ context }) => wrap("getTarget", () => service.getTarget(projectKey(context as Ctx))));
resolver.define("useDemoTarget", ({ context }) => wrap("useDemoTarget", () => service.useDemoTarget(projectKey(context as Ctx))));
resolver.define("verifyTarget", ({ context }) => wrap("verifyTarget", () => service.verifyTarget(projectKey(context as Ctx))));
resolver.define("setFixDeployed", ({ payload, context }) =>
  wrap("setFixDeployed", () => service.setFixDeployed(projectKey(context as Ctx), (payload as { fixed?: unknown })?.fixed === true)),
);

resolver.define("loadSamples", ({ context }) =>
  wrap("loadSamples", async () => {
    const pk = projectKey(context as Ctx);
    const project = (await jira(route`/rest/api/3/project/${pk}`)) as { issueTypes: { id: string; name: string; subtask: boolean }[] };
    const types = project.issueTypes.filter((t) => !t.subtask);
    const type = types.find((t) => /^bug$/i.test(t.name)) ?? types.find((t) => /^task$/i.test(t.name)) ?? types[0];
    if (!type) throw new Error("This project has no issue type that can hold a report.");
    const created: { key: string; summary: string }[] = [];
    for (const s of SAMPLES) {
      const issue = (await jira(route`/rest/api/3/issue`, {
        method: "POST",
        body: { fields: { project: { key: pk }, issuetype: { id: type.id }, summary: s.summary, description: toAdf(s.description) } },
      })) as { key: string };
      await service.markSample(issue.key, s.id);
      created.push({ key: issue.key, summary: s.summary });
    }
    return created;
  }),
);

export const handler = resolver.getDefinitions();
