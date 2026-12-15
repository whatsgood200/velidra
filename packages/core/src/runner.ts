// Replays a ReproPlan against the verified target and computes the verdict
// from the responses. No model is involved here.

import type { Assertion, RecordedExchange, ReproPlan, RequestTemplate, Target, Verdict } from "./types";
import { SAFE_METHODS } from "./types";

export interface RunOptions {
  fetch: typeof fetch;
  /** A human approved a state-changing replay (POST, PUT, PATCH, DELETE). */
  approved?: boolean;
  timeoutMs?: number;
  maxBodyBytes?: number;
}

const DEFAULT_TIMEOUT_MS = 10_000;
const DEFAULT_MAX_BODY = 256 * 1024;
const REDACT = new Set(["authorization", "cookie", "set-cookie", "x-api-key", "x-auth-token", "proxy-authorization"]);

export class EgressError extends Error {}
class TimeoutError extends Error {}

export async function reproduce(plan: ReproPlan, target: Target, opts: RunOptions): Promise<Verdict> {
  const exchanges: RecordedExchange[] = [];

  if (!SAFE_METHODS.includes(plan.exploit.method) && !opts.approved) {
    return {
      kind: "awaiting_approval",
      summary: `This replay sends ${plan.exploit.method} ${displayPath(plan.exploit.path, target)}, which can change data on ${target.verifiedHost}. It runs only after someone who can edit the work item approves it.`,
      exchanges,
    };
  }

  let exploitReq: Request;
  let controlReq: Request;
  try {
    exploitReq = buildRequest(plan.exploit, target);
    controlReq = buildRequest(plan.control, target);
  } catch (e) {
    if (e instanceof MissingValueError) return { kind: "needs_input", summary: e.message, exchanges };
    if (e instanceof EgressError) return { kind: "not_auto_reproducible", summary: e.message, exchanges };
    throw e;
  }

  // Smoke test: both accounts must work before any negative verdict means anything.
  for (const role of ["A", "B"] as const) {
    const smoke = await send(`smoke-${role}`, role, buildRequest({ method: "GET", path: target.smokePath, headers: {}, body: null, role }, target), opts);
    exchanges.push(smoke);
    if (!smoke.response || smoke.response.status < 200 || smoke.response.status >= 300) {
      const got = smoke.response ? `HTTP ${smoke.response.status}` : smoke.error;
      return {
        kind: "inconclusive_environment",
        summary: `Smoke test failed: test account ${role} could not load ${target.smokePath} (${got}). Fix the staging setup and run again; no verdict on the report yet.`,
        exchanges,
      };
    }
  }

  const exploit = await send("exploit", plan.exploit.role, exploitReq, opts);
  exchanges.push(exploit);
  const control = await send("control", plan.control.role, controlReq, opts);
  exchanges.push(control);

  if (!exploit.response || !control.response) {
    const which = !exploit.response ? exploit : control;
    return { kind: "inconclusive_environment", summary: `The ${which.label} request failed (${which.error}). No verdict yet.`, exchanges };
  }

  const exploitHit = evaluate(plan.assertion, exploit, target);
  const controlHit = evaluate(plan.assertion, control, target);
  const what = describe(plan, exploit);

  if (controlHit !== plan.controlExpect) {
    return {
      kind: "inconclusive_environment",
      summary: plan.controlExpect
        ? `The control (the owner's own request) did not show the owner's data (HTTP ${control.response.status}), so the check proves nothing. Check test account values.`
        : `The control also matched (HTTP ${control.response.status}), so the check is not specific to this bug. Check test account markers.`,
      exchanges,
    };
  }
  if (exploitHit) return { kind: "reproduced", summary: `Reproduced: ${what.yes}`, exchanges };
  return { kind: "did_not_reproduce", summary: `Did not reproduce: ${what.no} (HTTP ${exploit.response.status}).`, exchanges };
}

function describe(plan: ReproPlan, exploit: RecordedExchange): { yes: string; no: string } {
  const req = `${exploit.request.method} ${new URL(exploit.request.url).pathname}`;
  switch (plan.vulnClass) {
    case "idor": {
      const verb = SAFE_METHODS.includes(plan.exploit.method) ? "read" : "changed";
      return { yes: `account A ${verb} account B's data with ${req}.`, no: `account A could not ${verb === "read" ? "read" : "change"} account B's data with ${req}` };
    }
    case "missing_auth":
      return { yes: `${req} returned protected data with no session.`, no: `${req} refused a request with no session` };
    case "reflected_xss":
      return { yes: `${req} reflected injected markup unencoded in an HTML response.`, no: `${req} did not reflect injected markup unencoded` };
    case "open_redirect":
      return { yes: `${req} redirected to an outside host.`, no: `${req} did not redirect off-site` };
  }
}

export function evaluate(a: Assertion, ex: RecordedExchange, target: Target): boolean {
  const res = ex.response;
  if (!res) return false;
  switch (a.kind) {
    case "body_contains_marker": {
      if (res.status < 200 || res.status >= 300) return false;
      const body = res.body.toLowerCase();
      return target.accounts[a.of].markers.some((m) => m.length > 0 && body.includes(m.toLowerCase()));
    }
    case "unencoded_reflection": {
      if (res.status < 200 || res.status >= 300) return false;
      return (res.headers["content-type"] ?? "").toLowerCase().includes("html") && res.body.includes(a.canary);
    }
    case "offsite_redirect": {
      if (res.status < 300 || res.status >= 400) return false;
      const loc = res.headers["location"];
      if (!loc) return false;
      try {
        return new URL(loc, ex.request.url).hostname.toLowerCase() === a.canaryHost;
      } catch {
        return false;
      }
    }
  }
}

class MissingValueError extends Error {}

/** The path as it will be sent, for messages; unknown placeholders stay visible. */
export function displayPath(path: string, target: Target): string {
  return path.replace(/\{\{(A|B)\.([A-Za-z0-9_-]+)\}\}/g, (m, role: "A" | "B", key: string) => target.accounts[role]?.values[key] ?? m);
}

export function buildRequest(t: RequestTemplate, target: Target): Request {
  const fill = (s: string) =>
    s.replace(/\{\{(A|B)\.([A-Za-z0-9_-]+)\}\}/g, (_m, role: "A" | "B", key: string) => {
      const v = target.accounts[role].values[key];
      if (v === undefined) throw new MissingValueError(`Test account ${role} has no value named "${key}". Add it in Velidra settings.`);
      return v;
    });
  const url = new URL(fill(t.path), target.baseUrl);
  assertEgress(url, target);
  const headers = new Headers(t.headers);
  if (t.role !== "anonymous") {
    for (const [k, v] of Object.entries(target.accounts[t.role].authHeaders)) headers.set(k, v);
  }
  const init: RequestInit = { method: t.method, headers, redirect: "manual" };
  if (t.body !== null && t.method !== "GET" && t.method !== "HEAD") init.body = fill(t.body);
  return new Request(url, init);
}

const PRIVATE_V4 = [/^10\./, /^127\./, /^169\.254\./, /^192\.168\./, /^172\.(1[6-9]|2\d|3[01])\./, /^0\./, /^100\.(6[4-9]|[7-9]\d|1[01]\d|12[0-7])\./];

/** Refuse anything but the verified host over http(s). Cloudflare also blocks private networks at runtime. */
export function assertEgress(url: URL, target: Target): void {
  if (url.protocol !== "https:" && url.protocol !== "http:") throw new EgressError(`Refused: only http and https are replayed (got ${url.protocol}).`);
  const host = url.hostname.toLowerCase().replace(/^\[|\]$/g, "");
  if (host !== target.verifiedHost.toLowerCase()) throw new EgressError(`Refused: ${host} is not the verified target ${target.verifiedHost}.`);
  if (host === "localhost" || host.endsWith(".localhost") || host.endsWith(".internal") || host.endsWith(".local")) throw new EgressError(`Refused: ${host} is a local name.`);
  if (PRIVATE_V4.some((re) => re.test(host)) || host === "::1" || /^f[cd]/.test(host) || /^fe80:/.test(host)) throw new EgressError(`Refused: ${host} is a private address.`);
}

async function send(label: RecordedExchange["label"], role: RecordedExchange["role"], req: Request, opts: RunOptions): Promise<RecordedExchange> {
  const started = Date.now();
  const bodyText = req.body ? await req.clone().text() : null;
  const record: RecordedExchange = {
    label,
    role,
    request: { method: req.method as RecordedExchange["request"]["method"], url: req.url, headers: redact(req.headers), body: bodyText },
    response: null,
    error: null,
    ms: 0,
  };
  const timeoutMs = opts.timeoutMs ?? DEFAULT_TIMEOUT_MS;
  const ctrl = new AbortController();
  let timer: ReturnType<typeof setTimeout> | undefined;
  // Race the whole exchange (headers and body) against the clock, so a fetch
  // implementation or a slow body that ignores the abort signal cannot hang a task.
  const timedOut = new Promise<never>((_r, reject) => {
    timer = setTimeout(() => {
      ctrl.abort();
      reject(new TimeoutError(`timed out after ${timeoutMs} ms`));
    }, timeoutMs);
  });
  try {
    const exchange = (async () => {
      const res = await opts.fetch(new Request(req, { signal: ctrl.signal, redirect: "manual" }));
      const { text, truncated } = await readCapped(res, opts.maxBodyBytes ?? DEFAULT_MAX_BODY);
      return { status: res.status, headers: redact(res.headers), body: text, truncated };
    })();
    exchange.catch(() => undefined);
    record.response = await Promise.race([exchange, timedOut]);
  } catch (e) {
    record.error = e instanceof Error ? e.message : String(e);
  } finally {
    clearTimeout(timer);
    record.ms = Date.now() - started;
  }
  return record;
}

async function readCapped(res: Response, max: number): Promise<{ text: string; truncated: boolean }> {
  if (!res.body) return { text: "", truncated: false };
  const reader = res.body.getReader();
  const chunks: Uint8Array[] = [];
  let size = 0;
  let truncated = false;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    size += value.byteLength;
    if (size > max) {
      chunks.push(value.slice(0, value.byteLength - (size - max)));
      truncated = true;
      await reader.cancel();
      break;
    }
    chunks.push(value);
  }
  const all = new Uint8Array(chunks.reduce((n, c) => n + c.byteLength, 0));
  let off = 0;
  for (const c of chunks) {
    all.set(c, off);
    off += c.byteLength;
  }
  return { text: new TextDecoder().decode(all), truncated };
}

function redact(h: Headers): Record<string, string> {
  const out: Record<string, string> = {};
  h.forEach((v, k) => {
    out[k] = REDACT.has(k.toLowerCase()) ? "[redacted]" : v;
  });
  return out;
}
