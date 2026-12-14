// Verifies the Forge Invocation Token (FIT) that Jira sends with every call to
// our remote. Rules from Atlassian's remote sample: RS256 only, a key id must
// be present, issuer "forge/invocation-token", audience our app's ARI, keys
// from Atlassian's JWKS. Anything else is rejected before the body is read.

import { createRemoteJWKSet, decodeProtectedHeader, jwtVerify, type JWTPayload, type JWTVerifyGetKey } from "jose";

export const FORGE_JWKS_URL = "https://forge.cdn.prod.atlassian-dev.net/.well-known/jwks.json";
export const FORGE_ISSUER = "forge/invocation-token";

export interface ForgeInvocation {
  fit: JWTPayload & { app?: { installationId?: string; apiBaseUrl?: string; id?: string }; context?: { cloudId?: string } };
  cloudId: string;
  installationId: string;
  userToken?: string;
  systemToken?: string;
}

export class FitError extends Error {}

let cachedJwks: JWTVerifyGetKey | undefined;
const defaultJwks = () => (cachedJwks ??= createRemoteJWKSet(new URL(FORGE_JWKS_URL)));

/** "ari:cloud:jira::site/<id>" or a bare id → the cloud id. */
export function cloudIdOf(value: unknown): string {
  if (typeof value !== "string") return "";
  const m = /site\/([0-9a-f-]{8,})$/i.exec(value);
  return m ? m[1]! : /^[0-9a-f-]{8,}$/i.test(value) ? value : "";
}

export async function verifyForgeRequest(
  headers: Headers,
  appId: string,
  jwks: JWTVerifyGetKey = defaultJwks(),
): Promise<ForgeInvocation> {
  const m = /^Bearer (.+)$/.exec(headers.get("authorization") ?? "");
  if (!m) throw new FitError("missing bearer token");
  const token = m[1]!;
  let header;
  try {
    header = decodeProtectedHeader(token);
  } catch {
    throw new FitError("malformed token");
  }
  if (header.alg !== "RS256") throw new FitError("unsupported algorithm");
  if (typeof header.kid !== "string" || !header.kid) throw new FitError("missing key id");
  let payload: ForgeInvocation["fit"];
  try {
    ({ payload } = await jwtVerify(token, jwks, { algorithms: ["RS256"], issuer: FORGE_ISSUER, audience: `ari:cloud:ecosystem::app/${appId}` }));
  } catch {
    throw new FitError("token verification failed");
  }
  const installationId = String(payload.app?.installationId ?? "");
  const cloudId = cloudIdOf(payload.context?.cloudId);
  if (!installationId || !cloudId) throw new FitError("token lacks installation or site");
  return { fit: payload, cloudId, installationId, userToken: headers.get("x-forge-oauth-user") ?? undefined, systemToken: headers.get("x-forge-oauth-system") ?? undefined };
}
