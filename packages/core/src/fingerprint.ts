// Duplicate detection: two reports describe the same bug when they hit the same
// method and path template with the same parameter names and class.

import type { ParsedRequest, VulnClass } from "./types";

const ID_SEGMENT = /^(\d+|[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}|[0-9a-f]{16,}|[A-Za-z0-9_-]{20,})$/i;

export function pathTemplate(path: string): string {
  const [p] = path.split("?");
  return (p ?? "/")
    .split("/")
    .map((seg) => (ID_SEGMENT.test(seg) ? ":id" : seg.toLowerCase()))
    .join("/")
    .replace(/\/+$/, "") || "/";
}

function paramNames(path: string, body: string | null): string[] {
  const names = new Set<string>();
  const q = path.includes("?") ? path.slice(path.indexOf("?") + 1) : "";
  for (const part of q.split("&")) if (part.includes("=")) names.add(part.slice(0, part.indexOf("=")).toLowerCase());
  if (body && !body.trimStart().startsWith("{")) {
    for (const part of body.split("&")) if (part.includes("=")) names.add(part.slice(0, part.indexOf("=")).toLowerCase());
  }
  if (body && body.trimStart().startsWith("{")) {
    try {
      const parsed: unknown = JSON.parse(body);
      if (parsed && typeof parsed === "object") for (const k of Object.keys(parsed)) names.add(k.toLowerCase());
    } catch {
      // not JSON; ignore
    }
  }
  return [...names].sort();
}

/** Stable, human-readable key. Hash it if a shorter key is needed. */
export function fingerprint(vulnClass: VulnClass, req: ParsedRequest): string {
  return [vulnClass, req.method, pathTemplate(req.path), paramNames(req.path, req.body).join(",")].join(" ");
}
