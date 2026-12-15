// Shared types for the reproduction engine. Everything the runner does is
// driven by a ReproPlan; the verdict is computed from responses, never from
// model text.

export type HttpMethod = "GET" | "HEAD" | "POST" | "PUT" | "PATCH" | "DELETE" | "OPTIONS";

export const SAFE_METHODS: readonly HttpMethod[] = ["GET", "HEAD", "OPTIONS"];

/** A single HTTP request as written in a report, before any substitution. */
export interface ParsedRequest {
  method: HttpMethod;
  /** Host from the Host header or the URL, lowercased, without port when default. */
  host: string | null;
  scheme: "http" | "https";
  /** Path including query string, always starting with "/". */
  path: string;
  headers: Record<string, string>;
  body: string | null;
  source: "raw-http" | "curl" | "prose";
}

/** Who sends a replayed request. Sessions come only from configured accounts. */
export type Role = "A" | "B" | "anonymous";

export type VulnClass = "idor" | "missing_auth" | "reflected_xss" | "open_redirect";

export const SUPPORTED_CLASSES: readonly VulnClass[] = ["idor", "missing_auth", "reflected_xss", "open_redirect"];

/** A test account configured by the admin. Never the reporter's session. */
export interface TestAccount {
  role: "A" | "B";
  /** Headers that authenticate this account, e.g. { authorization: "Bearer ..." }. */
  authHeaders: Record<string, string>;
  /**
   * Named values that identify this account's data: email, user id, object ids.
   * Used to find the victim's object in a request and to build controls.
   */
  values: Record<string, string>;
  /** Strings that appear only in this account's data (for example its email). */
  markers: string[];
}

export interface Target {
  baseUrl: string;
  /** Lowercased host the admin proved they own. Requests to any other host are refused. */
  verifiedHost: string;
  /** Harmless request used by the smoke test, e.g. "/api/me". */
  smokePath: string;
  accounts: { A: TestAccount; B: TestAccount };
}

export interface RequestTemplate {
  method: HttpMethod;
  /** Path and query; may contain {{A.name}} / {{B.name}} placeholders. */
  path: string;
  /** Non-auth headers from the report (auth headers are stripped and replaced). */
  headers: Record<string, string>;
  body: string | null;
  role: Role;
}

export type Assertion =
  | { kind: "body_contains_marker"; of: "A" | "B" }
  | { kind: "unencoded_reflection"; canary: string }
  | { kind: "offsite_redirect"; canaryHost: string };

export interface ReproPlan {
  vulnClass: VulnClass;
  exploit: RequestTemplate;
  control: RequestTemplate;
  assertion: Assertion;
  /**
   * What the assertion must evaluate to on the control for the exploit to count.
   * false: the control shows the bug is specific (A reading A's own invoice has no B data).
   * true: the control shows the check is meaningful (the owner does see the marker).
   */
  controlExpect: boolean;
  /** Where the plan came from: deterministic parsing or model extraction. */
  origin: "parser" | "model";
}

export interface RecordedExchange {
  label: "smoke-A" | "smoke-B" | "exploit" | "control";
  /** Which session sent it: a test account, or none. */
  role: Role;
  request: { method: HttpMethod; url: string; headers: Record<string, string>; body: string | null };
  response: { status: number; headers: Record<string, string>; body: string; truncated: boolean } | null;
  error: string | null;
  ms: number;
}

export type VerdictKind =
  | "reproduced"
  | "did_not_reproduce"
  | "inconclusive_environment"
  | "not_auto_reproducible"
  | "needs_input"
  | "awaiting_approval";

export interface Verdict {
  kind: VerdictKind;
  /** One plain sentence a triager can paste. */
  summary: string;
  exchanges: RecordedExchange[];
}
