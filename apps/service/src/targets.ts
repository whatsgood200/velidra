// Project targets: choose the demo target, prove ownership, flip the demo fix.

import { assertEgress } from "@velidra/core";
import type { Db, TargetRow } from "./db";
import { DEMO_ACCOUNTS, DEMO_HOST, DEMO_VERIFY_TOKEN, demoTarget, setDemoFix, tenantFor } from "./demo";

export interface TargetView {
  baseUrl: string;
  verifiedHost: string | null;
  verificationToken: string;
  verified: boolean;
  smokePath: string;
  accounts: { role: "A" | "B"; label: string; authHeader: string; markers: string[]; values: Record<string, string> }[];
  isDemo: boolean;
  fixDeployed: boolean;
}

export function toView(row: TargetRow): TargetView {
  const mask = (t: string) => `Authorization: Bearer ${t.slice(0, t.lastIndexOf("_") + 1)}••••`;
  return {
    baseUrl: row.base_url,
    verifiedHost: row.verified_host,
    verificationToken: row.verification_token,
    verified: row.verified_host !== null,
    smokePath: row.smoke_path,
    accounts: row.is_demo
      ? (["A", "B"] as const).map((role) => ({ role, label: DEMO_ACCOUNTS[role].label, authHeader: mask(DEMO_ACCOUNTS[role].token), markers: [...DEMO_ACCOUNTS[role].markers], values: { ...DEMO_ACCOUNTS[role].values } }))
      : [],
    isDemo: row.is_demo === 1,
    fixDeployed: row.fix_deployed === 1,
  };
}

export async function useDemo(db: Db, cloudId: string, projectKey: string, fixSecret: string, fetchImpl: typeof fetch): Promise<TargetView> {
  const tenant = await tenantFor(cloudId);
  // A fresh demo starts with the bug present.
  await setDemoFix(tenant, false, fixSecret, fetchImpl);
  const row: TargetRow = {
    cloud_id: cloudId,
    project_key: projectKey,
    is_demo: 1,
    base_url: `https://${DEMO_HOST}/t/${tenant}`,
    smoke_path: `/t/${tenant}/api/me`,
    verification_token: DEMO_VERIFY_TOKEN,
    verified_host: null,
    fix_deployed: 0,
    updated_at: new Date().toISOString(),
  };
  await db.putTarget(row);
  return toView(row);
}

/** Ownership proof: the target must serve /.well-known/velidra-<token>.txt containing the token. */
export async function verify(db: Db, cloudId: string, projectKey: string, fetchImpl: typeof fetch): Promise<TargetView> {
  const row = await db.getTarget(cloudId, projectKey);
  if (!row) throw new Error("Add a target first.");
  const url = new URL(`/.well-known/velidra-${row.verification_token}.txt`, row.base_url);
  assertEgress(url, { ...demoTarget("verify0000"), verifiedHost: url.hostname, baseUrl: url.origin });
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 8000);
  let body = "";
  let status = 0;
  try {
    const res = await fetchImpl(url.toString(), { redirect: "manual", signal: ctrl.signal });
    status = res.status;
    body = (await res.text()).slice(0, 1000).trim();
  } catch {
    throw new Error(`Could not reach ${url.host} to verify it.`);
  } finally {
    clearTimeout(timer);
  }
  if (status !== 200 || body !== row.verification_token) throw new Error(`${url.pathname} on ${url.host} did not return the verification token (HTTP ${status}).`);
  const next = { ...row, verified_host: url.hostname.toLowerCase(), updated_at: new Date().toISOString() };
  await db.putTarget(next);
  return toView(next);
}

export async function setFix(db: Db, cloudId: string, projectKey: string, fixed: boolean, fixSecret: string, fetchImpl: typeof fetch): Promise<TargetView> {
  const row = await db.getTarget(cloudId, projectKey);
  if (!row?.is_demo) throw new Error("The fix switch only exists for the demo app.");
  await setDemoFix(await tenantFor(cloudId), fixed, fixSecret, fetchImpl);
  const next = { ...row, fix_deployed: fixed ? 1 : 0, updated_at: new Date().toISOString() };
  await db.putTarget(next);
  return toView(next);
}
