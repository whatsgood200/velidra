// Turns a parsed request plus a vulnerability class into a ReproPlan, without
// a model. Each class gets an exploit, a control and one assertion.

import type { Assertion, ParsedRequest, ReproPlan, RequestTemplate, Target, TestAccount, VulnClass } from "./types";

/** Headers that carry the reporter's session. They are dropped; sessions come from test accounts. */
const SESSION_HEADERS = new Set(["authorization", "cookie", "x-api-key", "x-auth-token", "x-csrf-token", "x-xsrf-token"]);
/** Headers the runtime sets itself. */
const TRANSPORT_HEADERS = new Set(["content-length", "connection", "accept-encoding", "transfer-encoding", "te", "upgrade", "keep-alive"]);

export const CANARY_HOST = "velidra-canary.invalid";

export type PlanResult = { ok: true; plan: ReproPlan } | { ok: false; reason: "needs_input"; question: string };

/** Keyword hints for the vulnerability class. A model may refine this; the verdict never depends on it. */
export function classify(text: string): VulnClass | "unsupported" | null {
  const t = text.toLowerCase();
  if (/\b(ssrf|server[- ]side request forgery|remote code execution|\brce\b|stored xss|dom[- ]based xss|sql injection|sqli|deserializ|race condition)\b/.test(t)) {
    // Supported classes win if they are named explicitly as the finding.
    if (!/\b(idor|insecure direct object|open redirect|reflected xss)\b/.test(t)) return "unsupported";
  }
  if (/\bopen redirect\b|unvalidated redirect/.test(t)) return "open_redirect";
  if (/\bidor\b|\bbola\b|insecure direct object|broken (object level )?(access control|authorization)|another user'?s|other users'?|(no|missing|without( an?)?) ownership check|(does not|doesn't) check who owns|belongs? to (another|someone else|other)/.test(t)) return "idor";
  if (/\b(reflected )?xss\b|cross[- ]site scripting/.test(t)) return "reflected_xss";
  if (/unauthenticated|without (any )?(authentication|auth|login|a session)|missing authentication|no auth(entication)? (is )?required/.test(t)) return "missing_auth";
  return null;
}

export function buildPlan(vulnClass: VulnClass, req: ParsedRequest, target: Target, nonce: string): PlanResult {
  const headers = cleanHeaders(req.headers);
  const hadSession = Object.keys(req.headers).some((h) => SESSION_HEADERS.has(h));
  const base = { method: req.method, headers, body: req.body };

  switch (vulnClass) {
    case "idor": {
      const victim = templatize(req.path, req.body, target.accounts.B, "B");
      if (!victim.found) {
        return { ok: false, reason: "needs_input", question: "Which value in this request identifies the other user's object? Add it to test account B's values." };
      }
      const exploit: RequestTemplate = { ...base, path: victim.path, body: victim.body, role: "A" };
      const control: RequestTemplate = { ...exploit, path: swapRole(victim.path, "B", "A"), body: victim.body === null ? null : swapRole(victim.body, "B", "A") };
      return ok(vulnClass, exploit, control, { kind: "body_contains_marker", of: "B" }, false);
    }
    case "missing_auth": {
      const ownedByB = templatize(req.path, req.body, target.accounts.B, "B");
      const ownedByA = ownedByB.found ? null : templatize(req.path, req.body, target.accounts.A, "A");
      const owner: "A" | "B" = ownedByB.found ? "B" : ownedByA?.found ? "A" : "B";
      const t = ownedByB.found ? ownedByB : ownedByA?.found ? ownedByA : { path: req.path, body: req.body };
      const exploit: RequestTemplate = { ...base, path: t.path, body: t.body, role: "anonymous" };
      const control: RequestTemplate = { ...exploit, role: owner };
      // Control must show the owner's data, otherwise the marker check proves nothing.
      return ok(vulnClass, exploit, control, { kind: "body_contains_marker", of: owner }, true);
    }
    case "reflected_xss": {
      const canary = `<velidra-${nonce}>`;
      const injected = replaceParam(req.path, req.body, (v) => /[<>"']|javascript:|onerror|onload/i.test(v), canary);
      if (!injected) {
        return { ok: false, reason: "needs_input", question: "Which parameter carries the XSS payload? None of the request's parameters contains markup." };
      }
      const benign = replaceParam(req.path, req.body, (v) => /[<>"']|javascript:|onerror|onload/i.test(v), `velidra${nonce}`)!;
      const role = hadSession ? "A" : "anonymous";
      const exploit: RequestTemplate = { ...base, path: injected.path, body: injected.body, role };
      const control: RequestTemplate = { ...base, path: benign.path, body: benign.body, role };
      return ok(vulnClass, exploit, control, { kind: "unencoded_reflection", canary }, false);
    }
    case "open_redirect": {
      const isUrl = (v: string) => /^(https?:)?\/\/|^\/\\|^https?:/i.test(v);
      const injected = replaceParam(req.path, req.body, isUrl, `https://${CANARY_HOST}/velidra-${nonce}`);
      if (!injected) {
        return { ok: false, reason: "needs_input", question: "Which parameter holds the redirect destination? None of the request's parameters is a URL." };
      }
      const benign = replaceParam(req.path, req.body, isUrl, "/")!;
      const role = hadSession ? "A" : "anonymous";
      const exploit: RequestTemplate = { ...base, path: injected.path, body: injected.body, role };
      const control: RequestTemplate = { ...base, path: benign.path, body: benign.body, role };
      return ok(vulnClass, exploit, control, { kind: "offsite_redirect", canaryHost: CANARY_HOST }, false);
    }
  }
}

function ok(vulnClass: VulnClass, exploit: RequestTemplate, control: RequestTemplate, assertion: Assertion, controlExpect: boolean): PlanResult {
  return { ok: true, plan: { vulnClass, exploit, control, assertion, controlExpect, origin: "parser" } };
}

function cleanHeaders(h: Record<string, string>): Record<string, string> {
  const out: Record<string, string> = {};
  for (const [k, v] of Object.entries(h)) {
    if (!SESSION_HEADERS.has(k) && !TRANSPORT_HEADERS.has(k)) out[k] = v;
  }
  return out;
}

/**
 * Replace values that belong to `account` with {{role.key}} placeholders.
 * Only whole path segments, query values and body tokens are matched, so "12"
 * never matches inside "1234".
 */
function templatize(path: string, body: string | null, account: TestAccount, role: "A" | "B") {
  let found = false;
  const entries = Object.entries(account.values).filter(([, v]) => v.length > 0).sort((a, b) => b[1].length - a[1].length);
  const sub = (s: string) => {
    let out = s;
    for (const [key, value] of entries) {
      const re = new RegExp(`(^|[/=?&:"',\\s{}\\[\\]])${escapeRe(value)}(?=$|[/?&#"',\\s{}\\[\\].])`, "g");
      out = out.replace(re, (_m, pre: string) => {
        found = true;
        return `${pre}{{${role}.${key}}}`;
      });
    }
    return out;
  };
  const p = sub(path);
  const b = body === null ? null : sub(body);
  return { found, path: p, body: b };
}

function swapRole(s: string, from: "A" | "B", to: "A" | "B"): string {
  return s.replace(new RegExp(`\\{\\{${from}\\.`, "g"), `{{${to}.`);
}

/** Replace the first query or form parameter whose decoded value matches `pick`. */
function replaceParam(path: string, body: string | null, pick: (v: string) => boolean, value: string): { path: string; body: string | null } | null {
  const qIdx = path.indexOf("?");
  if (qIdx >= 0) {
    const replaced = replaceInQuery(path.slice(qIdx + 1), pick, value);
    if (replaced !== null) return { path: path.slice(0, qIdx + 1) + replaced, body };
  }
  if (body !== null && !body.trimStart().startsWith("{")) {
    const replaced = replaceInQuery(body, pick, value);
    if (replaced !== null) return { path, body: replaced };
  }
  return null;
}

function replaceInQuery(query: string, pick: (v: string) => boolean, value: string): string | null {
  const parts = query.split("&");
  for (let i = 0; i < parts.length; i++) {
    const eq = parts[i]!.indexOf("=");
    if (eq < 0) continue;
    const raw = parts[i]!.slice(eq + 1);
    let decoded: string;
    try {
      decoded = decodeURIComponent(raw.replace(/\+/g, " "));
    } catch {
      decoded = raw;
    }
    if (pick(decoded)) {
      parts[i] = parts[i]!.slice(0, eq + 1) + encodeURIComponent(value);
      return parts.join("&");
    }
  }
  return null;
}

function escapeRe(s: string): string {
  return s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}
