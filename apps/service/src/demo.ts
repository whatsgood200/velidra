// The hosted demo target (Ledgerly). Each Jira site gets its own tenant path,
// derived from its cloud id, so one judge's fix switch never changes another's
// demo. The demo accounts' tokens are public: they appear in the sample reports.

import type { Target } from "@velidra/core";

export const DEMO_HOST = "ledgerly-demo.velidra.workers.dev";
export const DEMO_VERIFY_TOKEN = "ledgerlydemo";
/** Tenant written into the recorded fixtures and the first sample sets. */
export const FIXTURE_TENANT = "judgedemo01";

export const DEMO_ACCOUNTS = {
  A: { label: "Attacker: Adaeze (Kestrel Works)", token: "ldg_demo_adaeze_7f3k9q", markers: ["adaeze@kestrelworks.example"], values: { userId: "u_1001", invoiceId: "1041", invoiceId2: "1044" } },
  B: { label: "Victim: Tomas (Harbourline Freight)", token: "ldg_demo_tomas_2m8x4v", markers: ["tomas@harbourline.example"], values: { userId: "u_2002", invoiceId: "1042", invoiceId2: "1043" } },
} as const;

async function sha256Hex(s: string): Promise<string> {
  const d = new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(s)));
  return [...d].map((b) => b.toString(16).padStart(2, "0")).join("");
}

export async function tenantFor(cloudId: string): Promise<string> {
  return "s" + (await sha256Hex(`velidra-demo:${cloudId}`)).slice(0, 15);
}

export function demoTarget(tenant: string): Target {
  return {
    baseUrl: `https://${DEMO_HOST}`,
    verifiedHost: DEMO_HOST,
    smokePath: `/t/${tenant}/api/me`,
    accounts: {
      A: { role: "A", authHeaders: { authorization: `Bearer ${DEMO_ACCOUNTS.A.token}` }, values: { ...DEMO_ACCOUNTS.A.values }, markers: [...DEMO_ACCOUNTS.A.markers] },
      B: { role: "B", authHeaders: { authorization: `Bearer ${DEMO_ACCOUNTS.B.token}` }, values: { ...DEMO_ACCOUNTS.B.values }, markers: [...DEMO_ACCOUNTS.B.markers] },
    },
  };
}

/** HMAC-SHA256(secret, tenant) hex, the key Ledgerly's fix switch checks. */
export async function fixKey(secret: string, tenant: string): Promise<string> {
  const k = await crypto.subtle.importKey("raw", new TextEncoder().encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const sig = new Uint8Array(await crypto.subtle.sign("HMAC", k, new TextEncoder().encode(tenant)));
  return [...sig].map((b) => b.toString(16).padStart(2, "0")).join("");
}

export async function setDemoFix(tenant: string, fixed: boolean, secret: string, fetchImpl: typeof fetch): Promise<void> {
  const res = await fetchImpl(`https://${DEMO_HOST}/t/${tenant}/_demo/fix`, {
    method: "POST",
    headers: { "content-type": "application/json", "x-ledgerly-demo-key": await fixKey(secret, tenant) },
    body: JSON.stringify({ fixed }),
  });
  if (!res.ok) throw new Error(`The demo app refused the fix switch (HTTP ${res.status}).`);
}

export { sha256Hex };
