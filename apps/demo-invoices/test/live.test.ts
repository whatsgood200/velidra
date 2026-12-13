// Live check of the deployed Ledgerly: the real engine, over the real network,
// must reach the same verdicts the Forge UI's fixtures show, and the abuse
// fixes must hold on the deployed Worker. Skipped unless LIVE=1.
// Run: LIVE=1 pnpm --filter @velidra/demo-invoices exec vitest run test/live.test.ts

import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { planFromReport, reproduce, type Target } from "@velidra/core";
import { fixKey } from "../src/app";

const HOST = "ledgerly-demo.velidra.workers.dev";
const root = join(__dirname, "../../..");
const fixtures = JSON.parse(readFileSync(join(root, "apps/forge/src/fixtures/samples.json"), "utf8")) as {
  tenant: string;
  samples: { id: string; verdict: { kind: string } | null; verdictApproved: { kind: string } | null; verdictAfterFix: { kind: string } | null }[];
};

function target(tenant: string): Target {
  return {
    baseUrl: `https://${HOST}`,
    verifiedHost: HOST,
    smokePath: `/t/${tenant}/api/me`,
    accounts: {
      A: { role: "A", authHeaders: { authorization: "Bearer ldg_demo_adaeze_7f3k9q" }, values: { userId: "u_1001", invoiceId: "1041", invoiceId2: "1044" }, markers: ["adaeze@kestrelworks.example"] },
      B: { role: "B", authHeaders: { authorization: "Bearer ldg_demo_tomas_2m8x4v" }, values: { userId: "u_2002", invoiceId: "1042", invoiceId2: "1043" }, markers: ["tomas@harbourline.example"] },
    },
  };
}

function secret(): string {
  const line = readFileSync(join(root, ".env.local"), "utf8").split("\n").find((l) => l.startsWith("LEDGERLY_FIX_KEY_SECRET="));
  if (!line) throw new Error("LEDGERLY_FIX_KEY_SECRET missing from .env.local");
  return line.slice(line.indexOf("=") + 1).trim();
}

async function setFix(tenant: string, fixed: boolean, key?: string) {
  return fetch(`https://${HOST}/t/${tenant}/_demo/fix`, {
    method: "POST",
    headers: { "content-type": "application/json", ...(key ? { "x-ledgerly-demo-key": key } : {}) },
    body: JSON.stringify({ fixed }),
  });
}

async function runAll(tenant: string, field: "verdict" | "verdictAfterFix") {
  const t = target(tenant);
  for (const s of fixtures.samples) {
    const text = readFileSync(join(root, "samples/reports", `${s.id}.md`), "utf8").replaceAll("{{DEMO_HOST}}", HOST).replaceAll("{{TENANT}}", tenant);
    const outcome = planFromReport(text, t, "live");
    if (outcome.kind !== "plan") continue;
    const approved = s.verdictApproved ? await reproduce(outcome.plan, t, { fetch, approved: true }) : null;
    const plain = await reproduce(outcome.plan, t, { fetch });
    expect([s.id, plain.kind]).toEqual([s.id, s[field]!.kind]);
    if (approved && field === "verdict") expect([s.id, approved.kind]).toEqual([s.id, s.verdictApproved!.kind]);
  }
}

describe.skipIf(!process.env.LIVE)("live Ledgerly", () => {
  const tenant = `livecheck${Date.now().toString(36)}`;

  it("serves the verification file and the smoke path", { timeout: 30_000 }, async () => {
    expect((await fetch(`https://${HOST}/.well-known/velidra-ledgerlydemo.txt`)).status).toBe(200);
    expect((await fetch(`https://${HOST}/t/${tenant}/api/me`, { headers: { authorization: "Bearer ldg_demo_adaeze_7f3k9q" } })).status).toBe(200);
  });

  it("reaches the fixture verdicts for every sample (bug present)", { timeout: 120_000 }, () => runAll(tenant, "verdict"));

  it("attack: refuses fix-switch flips without the right key", async () => {
    expect((await setFix(tenant, true)).status).toBe(403);
    expect((await setFix(tenant, true, await fixKey("guess", tenant))).status).toBe(403);
    expect((await setFix(tenant, true, await fixKey(secret(), "someoneelse01"))).status).toBe(403);
  });

  it("reaches the after-fix verdicts once the keyed switch is flipped, then resets", { timeout: 120_000 }, async () => {
    const key = await fixKey(secret(), tenant);
    expect((await setFix(tenant, true, key)).status).toBe(200);
    try {
      await runAll(tenant, "verdictAfterFix");
    } finally {
      expect((await setFix(tenant, false, key)).status).toBe(200);
    }
  });
});
