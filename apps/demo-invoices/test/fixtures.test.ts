// Golden file for the Forge UI's mock adapter: real engine output for every
// sample report, run against the demo app. The UI is built on these, so the
// mock shows exactly what the live engine produces.
// Regenerate with: GEN_FIXTURES=1 pnpm --filter @velidra/demo-invoices test

import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { planFromReport, reproduce, type Target } from "@velidra/core";
import { createApp, MemoryStore } from "../src/app";

const HOST = "ledgerly-demo.velidra.workers.dev";
const TENANT = "judgedemo01";
const root = join(__dirname, "../../..");
const out = join(root, "apps/forge/src/fixtures/samples.json");

const target: Target = {
  baseUrl: `https://${HOST}`,
  verifiedHost: HOST,
  smokePath: `/t/${TENANT}/api/me`,
  accounts: {
    A: { role: "A", authHeaders: { authorization: "Bearer ldg_demo_adaeze_7f3k9q" }, values: { userId: "u_1001", invoiceId: "1041", invoiceId2: "1044" }, markers: ["adaeze@kestrelworks.example"] },
    B: { role: "B", authHeaders: { authorization: "Bearer ldg_demo_tomas_2m8x4v" }, values: { userId: "u_2002", invoiceId: "1042", invoiceId2: "1043" }, markers: ["tomas@harbourline.example"] },
  },
};

async function build() {
  const labels = JSON.parse(readFileSync(join(root, "samples/labels.json"), "utf8")) as { reports: { file: string; expected: string; set: string }[] };
  const samples = [];
  // The judge sample set: the curated regression reports, not the measurement set.
  for (const { file } of labels.reports.filter((r) => r.set === "regression")) {
    const text = readFileSync(join(root, "samples/reports", file), "utf8").replaceAll("{{DEMO_HOST}}", HOST).replaceAll("{{TENANT}}", TENANT);
    const [heading, ...rest] = text.split("\n");
    const outcome = planFromReport(text, target, "d3m0");
    const run = async (store: MemoryStore, approved = false) => {
      if (outcome.kind !== "plan") return null;
      const app = createApp(store);
      const v = await reproduce(outcome.plan, target, { fetch: ((r: Request) => app.fetch(r)) as typeof fetch, approved });
      return { ...v, exchanges: v.exchanges.map((e) => ({ ...e, ms: 0 })) };
    };
    const fixed = new MemoryStore();
    await fixed.setFixed(TENANT, true);
    const fixedForApproval = new MemoryStore();
    await fixedForApproval.setFixed(TENANT, true);
    const needsApproval = outcome.kind === "plan" && !["GET", "HEAD", "OPTIONS"].includes(outcome.plan.exploit.method);
    samples.push({
      id: file.replace(/\.md$/, ""),
      summary: heading!.replace(/^#\s*/, ""),
      description: rest.join("\n").trim(),
      outcome: outcome.kind === "plan" ? { kind: "plan", fingerprint: outcome.fingerprint, vulnClass: outcome.plan.vulnClass, origin: outcome.plan.origin } : outcome,
      verdict: await run(new MemoryStore()),
      verdictApproved: needsApproval ? await run(new MemoryStore(), true) : null,
      verdictAfterFix: await run(fixed),
      verdictApprovedAfterFix: needsApproval ? await run(fixedForApproval, true) : null,
    });
  }
  return JSON.stringify({ host: HOST, tenant: TENANT, samples }, null, 2) + "\n";
}

describe("Forge UI fixtures", () => {
  it("match the engine's current output", async () => {
    const fresh = await build();
    if (process.env.GEN_FIXTURES) writeFileSync(out, fresh);
    expect(existsSync(out) ? readFileSync(out, "utf8").replace(/\r\n/g, "\n") : "").toBe(fresh);
  });
});
