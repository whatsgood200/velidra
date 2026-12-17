// Resolvers for the issue panel and project settings page. Work item keys and
// project keys come from the Forge context, never from the UI payload.

import Resolver from "@forge/resolver";
import api, { route } from "@forge/api";
import { textToAdf, toAdf } from "./lib/adf";
import { PANEL_MODULES, QUEUE, SETTINGS, assertModule } from "./lib/guard";
import { kvs } from "@forge/kvs";
import { SAMPLES, forTenant, tenantOf } from "./lib/samples";
import { RemoteService } from "./services/remote";
import type { VelidraService } from "./services/service";

const service: VelidraService = new RemoteService();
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
    assertModule(context, PANEL_MODULES);
    const key = issueKey(context as Ctx);
    const pk = (context as Ctx).extension.project?.key ?? key.split("-")[0]!;
    const [run, target] = await Promise.all([service.getRun(key, pk), service.getTarget(pk)]);
    return { run, target };
  }),
);

resolver.define("reproduce", ({ payload, context }) =>
  wrap("reproduce", async () => {
    assertModule(context, PANEL_MODULES);
    const key = issueKey(context as Ctx);
    const approved = (payload as { approved?: unknown })?.approved === true;
    // Approving a state-changing replay needs edit rights on the work item, not just view.
    if (approved && !(await canEdit(key))) throw new Error("Only people who can edit this work item can approve a replay that changes data.");
    // Read as the user: Velidra only replays reports the person can see.
    const issue = (await jira(route`/rest/api/3/issue/${key}?fields=summary,project,description`)) as { fields: { summary: string; project: { key: string }; description: unknown } };
    return service.reproduce({ issueKey: key, projectKey: issue.fields.project.key, summary: issue.fields.summary, description: issue.fields.description, approved });
  }),
);

resolver.define("postReply", ({ payload, context }) =>
  wrap("postReply", async () => {
    assertModule(context, PANEL_MODULES);
    const key = issueKey(context as Ctx);
    const text = String((payload as { text?: unknown })?.text ?? "").trim();
    if (text.length === 0) throw new Error("The reply is empty.");
    if (text.length > 10_000) throw new Error("The reply is longer than 10,000 characters.");
    const comment = (await jira(route`/rest/api/3/issue/${key}/comment`, { method: "POST", body: { body: textToAdf(text) } })) as { id: string };
    return { commentId: comment.id };
  }),
);

resolver.define("getTarget", ({ context }) => wrap("getTarget", () => settingsOnly(context) && service.getTarget(projectKey(context as Ctx))));
resolver.define("useDemoTarget", ({ context }) => wrap("useDemoTarget", () => settingsOnly(context) && service.useDemoTarget(projectKey(context as Ctx))));
resolver.define("verifyTarget", ({ context }) => wrap("verifyTarget", () => settingsOnly(context) && service.verifyTarget(projectKey(context as Ctx))));
resolver.define("setFixDeployed", ({ payload, context }) =>
  wrap("setFixDeployed", () => settingsOnly(context) && service.setFixDeployed(projectKey(context as Ctx), (payload as { fixed?: unknown })?.fixed === true)),
);

resolver.define("getQueue", ({ context }) =>
  wrap("getQueue", async () => {
    assertModule(context, [QUEUE]);
    const pk = projectKey(context as Ctx);
    const samples = ((await kvs.get(`samples:${pk}`)) as { key: string; summary: string }[] | undefined) ?? [];
    // Runs saved before summaries were stored fall back to the sample's title.
    const runs = (await service.listRuns(pk)).map((r) => ({ ...r, summary: r.summary || (samples.find((s) => s.key === r.key)?.summary ?? "") }));
    const notRun = samples.filter((s) => !runs.some((r) => r.key === s.key)).map((s) => ({ key: s.key, summary: s.summary, verdict: null, vulnClass: null, duplicateOf: null, ranAt: null }));
    const num = (k: string) => Number(k.slice(k.lastIndexOf("-") + 1));
    return { rows: [...runs, ...notRun].sort((a, b) => num(a.key) - num(b.key)), mock: service.mock };
  }),
);

resolver.define("getSamples", ({ context }) =>
  wrap("getSamples", async () => {
    assertModule(context, [SETTINGS]);
    return ((await kvs.get(`samples:${projectKey(context as Ctx)}`)) as { key: string; summary: string }[] | undefined) ?? null;
  }),
);

resolver.define("loadSamples", ({ context }) =>
  wrap("loadSamples", async () => {
    assertModule(context, [SETTINGS]);
    const pk = projectKey(context as Ctx);
    // Idempotent: a second click (or a replayed call) never creates the samples twice.
    const existing = (await kvs.get(`samples:${pk}`)) as { key: string; summary: string }[] | undefined;
    if (existing) return existing;
    const project = (await jira(route`/rest/api/3/project/${pk}`)) as { issueTypes: { id: string; name: string; subtask: boolean }[] };
    const types = project.issueTypes.filter((t) => !t.subtask);
    const type = types.find((t) => /^bug$/i.test(t.name)) ?? types.find((t) => /^task$/i.test(t.name)) ?? types[0];
    if (!type) throw new Error("This project has no issue type that can hold a report.");
    const target = await service.getTarget(pk);
    const tenant = target?.isDemo ? tenantOf(target.smokePath) : null;
    if (!tenant) throw new Error("Choose the demo target first, so the samples point at your own copy of the demo app.");
    const created: { key: string; summary: string }[] = [];
    for (const s of SAMPLES) {
      const issue = (await jira(route`/rest/api/3/issue`, {
        method: "POST",
        body: { fields: { project: { key: pk }, issuetype: { id: type.id }, summary: s.summary, description: toAdf(forTenant(s.description, tenant)) } },
      })) as { key: string };
      created.push({ key: issue.key, summary: s.summary });
    }
    await kvs.set(`samples:${pk}`, created);
    return created;
  }),
);

function settingsOnly(context: unknown): true {
  assertModule(context, [SETTINGS]);
  return true;
}

async function canEdit(key: string): Promise<boolean> {
  const res = (await jira(route`/rest/api/3/mypermissions?issueKey=${key}&permissions=EDIT_ISSUES`)) as { permissions: { EDIT_ISSUES?: { havePermission: boolean } } };
  return res.permissions.EDIT_ISSUES?.havePermission === true;
}

export const handler = resolver.getDefinitions();
