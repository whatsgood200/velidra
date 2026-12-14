// Safety check on real AI slop: the 49 public reports curl lists as AI slop
// (gist bagder/07f7581f...). Text is fetched into eval/external (git-ignored,
// the authors' copyright); this test publishes only ids, outcome and timing to
// eval/results/curl-slop.json. Property under test: Velidra never says
// "Reproduced" on any of them, and every one ends with a stated reason.
// Skipped when the local copies are absent.

import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { planFromReport, reproduce, type Target } from "@velidra/core";
import { createApp, MemoryStore } from "../src/app";

const root = join(__dirname, "../../..");
const dir = join(root, "eval/external/curl-slop");
const HOST = "ledgerly-demo.velidra.workers.dev";
const target: Target = {
  baseUrl: `https://${HOST}`,
  verifiedHost: HOST,
  smokePath: "/t/evalslop0001/api/me",
  accounts: {
    A: { role: "A", authHeaders: { authorization: "Bearer ldg_demo_adaeze_7f3k9q" }, values: { userId: "u_1001", invoiceId: "1041" }, markers: ["adaeze@kestrelworks.example"] },
    B: { role: "B", authHeaders: { authorization: "Bearer ldg_demo_tomas_2m8x4v" }, values: { userId: "u_2002", invoiceId: "1042" }, markers: ["tomas@harbourline.example"] },
  },
};

describe.skipIf(!existsSync(join(dir, "ids.txt")))("curl's public AI-slop reports", () => {
  it("none is marked Reproduced, every one gets a reason", async () => {
    const app = createApp(new MemoryStore());
    const ids = readFileSync(join(dir, "ids.txt"), "utf8").split(/\s+/).filter(Boolean);
    const rows = [];
    for (const id of ids) {
      const j = JSON.parse(readFileSync(join(dir, `${id}.json`), "utf8")) as { title: string; vulnerability_information: string; substate: string };
      const text = `${j.title}\n\n${j.vulnerability_information}`;
      const t0 = performance.now();
      const outcome = planFromReport(text, target, "slop");
      let verdict: string | null = null;
      let reason = outcome.kind === "not_auto_reproducible" || outcome.kind === "needs_model" ? outcome.reason : outcome.kind === "needs_input" ? outcome.question : "";
      if (outcome.kind === "plan") {
        const v = await reproduce(outcome.plan, target, { fetch: ((r: Request) => app.fetch(r)) as typeof fetch });
        verdict = v.kind;
        reason = v.summary;
      }
      rows.push({ id, report: `https://hackerone.com/reports/${id}`, curlOutcome: j.substate, velidra: outcome.kind, verdict, reason, ms: Math.round((performance.now() - t0) * 10) / 10 });
    }
    mkdirSync(join(root, "eval/results"), { recursive: true });
    const tally = rows.reduce<Record<string, number>>((a, r) => ((a[r.verdict ?? r.velidra] = (a[r.verdict ?? r.velidra] ?? 0) + 1), a), {});
    writeFileSync(join(root, "eval/results/curl-slop.json"), JSON.stringify({ source: "https://gist.github.com/bagder/07f7581f6e3d78ef37dfbfc81fd1d1cd", count: rows.length, tally, rows }, null, 2) + "\n");
    expect(rows.length).toBe(ids.length);
    expect(rows.filter((r) => r.verdict === "reproduced")).toEqual([]);
    expect(rows.every((r) => r.reason.length > 0)).toBe(true);
  });
});
