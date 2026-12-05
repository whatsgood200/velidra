// Runs every labelled sample report through Velidra's deterministic path
// against the real demo app (in process) and checks the expected verdict.

import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { fingerprint, planFromReport, reproduce, type Target } from "@velidra/core";
import { createApp, MemoryStore } from "../src/app";

const HOST = "ledgerly.test";
const TENANT = "judgedemo01";
const samples = join(__dirname, "../../../samples");
const labels = JSON.parse(readFileSync(join(samples, "labels.json"), "utf8")) as {
  reports: { file: string; expected: string; expectedWhenFixed?: string; expectedWhenApproved?: string; duplicateGroup?: string }[];
};

const target: Target = {
  baseUrl: `https://${HOST}`,
  verifiedHost: HOST,
  smokePath: `/t/${TENANT}/api/me`,
  accounts: {
    A: { role: "A", authHeaders: { authorization: "Bearer ldg_demo_adaeze_7f3k9q" }, values: { userId: "u_1001", invoiceId: "1041", invoiceId2: "1044" }, markers: ["adaeze@kestrelworks.example"] },
    B: { role: "B", authHeaders: { authorization: "Bearer ldg_demo_tomas_2m8x4v" }, values: { userId: "u_2002", invoiceId: "1042", invoiceId2: "1043" }, markers: ["tomas@harbourline.example"] },
  },
};

function load(file: string) {
  return readFileSync(join(samples, "reports", file), "utf8").replaceAll("{{DEMO_HOST}}", HOST).replaceAll("{{TENANT}}", TENANT);
}

async function verdictFor(file: string, store: MemoryStore, approved = false) {
  const app = createApp(store);
  const out = planFromReport(load(file), target, "t3st");
  if (out.kind !== "plan") return { kind: out.kind, fingerprint: "fingerprint" in out ? out.fingerprint : null };
  const v = await reproduce(out.plan, target, { fetch: ((r: Request) => app.fetch(r)) as typeof fetch, approved });
  return { kind: v.kind, fingerprint: out.fingerprint, summary: v.summary };
}

describe("labelled sample reports against the demo app", () => {
  for (const r of labels.reports) {
    it(`${r.file} -> ${r.expected}`, async () => {
      expect((await verdictFor(r.file, new MemoryStore())).kind).toBe(r.expected);
    });
    if (r.expectedWhenFixed) {
      it(`${r.file} after the fix -> ${r.expectedWhenFixed}`, async () => {
        const store = new MemoryStore();
        await store.setFixed(TENANT, true);
        expect((await verdictFor(r.file, store)).kind).toBe(r.expectedWhenFixed);
      });
    }
    if (r.expectedWhenApproved) {
      it(`${r.file} once approved -> ${r.expectedWhenApproved}`, async () => {
        expect((await verdictFor(r.file, new MemoryStore(), true)).kind).toBe(r.expectedWhenApproved);
      });
    }
  }

  it("reports in the same duplicate group share a fingerprint", async () => {
    const store = new MemoryStore();
    const groups = new Map<string, Set<string | null>>();
    for (const r of labels.reports.filter((x) => x.duplicateGroup)) {
      const fp = (await verdictFor(r.file, store)).fingerprint;
      groups.set(r.duplicateGroup!, (groups.get(r.duplicateGroup!) ?? new Set()).add(fp));
    }
    for (const fps of groups.values()) expect(fps.size).toBe(1);
  });

  it("does not leak tenant state: fixing one tenant leaves another vulnerable", async () => {
    const store = new MemoryStore();
    await store.setFixed("othertenant99", true);
    expect((await verdictFor("01-real-idor.md", store)).kind).toBe("reproduced");
  });
});
