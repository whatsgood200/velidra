// Deterministic extraction of HTTP requests from report text. Most real reports
// paste a raw request (from Burp or DevTools) or a curl command; when they do,
// no model is needed.

import type { HttpMethod, ParsedRequest } from "./types";

const METHODS: readonly HttpMethod[] = ["GET", "HEAD", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"];
const REQUEST_LINE = /^(GET|HEAD|POST|PUT|PATCH|DELETE|OPTIONS)\s+(\S+)\s+HTTP\/\d(?:\.\d)?\s*$/;
const MAX_BODY = 64 * 1024;

export function extractRequests(text: string): ParsedRequest[] {
  const normalized = text.replace(/\r\n?/g, "\n");
  return [...parseRawHttp(normalized), ...parseCurl(normalized)];
}

function parseRawHttp(text: string): ParsedRequest[] {
  const lines = text.split("\n");
  const out: ParsedRequest[] = [];
  for (let i = 0; i < lines.length; i++) {
    const m = REQUEST_LINE.exec(lines[i]!.trim());
    if (!m) continue;
    const method = m[1] as HttpMethod;
    const target = m[2]!;
    const headers: Record<string, string> = {};
    let j = i + 1;
    for (; j < lines.length; j++) {
      const line = lines[j]!;
      if (line.trim() === "" || line.trim().startsWith("```")) break;
      const idx = line.indexOf(":");
      if (idx <= 0) break;
      headers[line.slice(0, idx).trim().toLowerCase()] = line.slice(idx + 1).trim();
    }
    let body: string | null = null;
    if (j < lines.length && lines[j]!.trim() === "") {
      const bodyLines: string[] = [];
      for (let k = j + 1; k < lines.length; k++) {
        const line = lines[k]!;
        if (line.trim() === "" || line.trim().startsWith("```") || REQUEST_LINE.test(line.trim())) break;
        bodyLines.push(line);
      }
      if (bodyLines.length > 0) body = bodyLines.join("\n").slice(0, MAX_BODY);
    }
    const loc = locate(target, headers["host"] ?? null);
    if (!loc) continue;
    out.push({ method, ...loc, headers: withoutHost(headers), body, source: "raw-http" });
    i = j;
  }
  return out;
}

/** Split a shell command line into words, honouring single and double quotes. */
export function shellWords(input: string): string[] {
  const words: string[] = [];
  let cur = "";
  let inWord = false;
  let quote: "'" | '"' | null = null;
  for (let i = 0; i < input.length; i++) {
    const c = input[i]!;
    if (quote === "'") {
      if (c === "'") quote = null;
      else cur += c;
      continue;
    }
    if (quote === '"') {
      if (c === '"') quote = null;
      else if (c === "\\" && i + 1 < input.length && '"\\$`'.includes(input[i + 1]!)) cur += input[++i];
      else cur += c;
      continue;
    }
    if (c === "'" || c === '"') {
      quote = c;
      inWord = true;
      continue;
    }
    if (c === "\\" && i + 1 < input.length) {
      const next = input[i + 1]!;
      if (next === "\n") {
        i++;
        continue;
      }
      cur += next;
      inWord = true;
      i++;
      continue;
    }
    if (/\s/.test(c)) {
      if (inWord) words.push(cur);
      cur = "";
      inWord = false;
      continue;
    }
    cur += c;
    inWord = true;
  }
  if (inWord) words.push(cur);
  return words;
}

function curlCommands(text: string): string[] {
  const lines = text.split("\n");
  const out: string[] = [];
  for (let i = 0; i < lines.length; i++) {
    const trimmed = lines[i]!.trim().replace(/^\$\s+/, "");
    if (!/^curl\s/.test(trimmed)) continue;
    let cmd = trimmed;
    while (/\\\s*$/.test(cmd) && i + 1 < lines.length) {
      cmd = cmd.replace(/\\\s*$/, " ") + lines[++i]!.trim();
    }
    out.push(cmd);
  }
  return out;
}

const CURL_IGNORED_WITH_ARG = new Set(["-o", "--output", "-m", "--max-time", "--connect-timeout", "-A", "--user-agent", "-e", "--referer", "-w", "--write-out", "-x", "--proxy"]);

function parseCurl(text: string): ParsedRequest[] {
  const out: ParsedRequest[] = [];
  for (const cmd of curlCommands(text)) {
    const words = shellWords(cmd).slice(1);
    let method: HttpMethod | null = null;
    let url: string | null = null;
    const headers: Record<string, string> = {};
    const data: string[] = [];
    for (let i = 0; i < words.length; i++) {
      const w = words[i]!;
      const arg = () => words[++i] ?? "";
      if (w === "-X" || w === "--request") {
        const m = arg().toUpperCase() as HttpMethod;
        if (METHODS.includes(m)) method = m;
      } else if (w.startsWith("-X") && w.length > 2) {
        const m = w.slice(2).toUpperCase() as HttpMethod;
        if (METHODS.includes(m)) method = m;
      } else if (w === "-H" || w === "--header") {
        const h = arg();
        const idx = h.indexOf(":");
        if (idx > 0) headers[h.slice(0, idx).trim().toLowerCase()] = h.slice(idx + 1).trim();
      } else if (["-d", "--data", "--data-raw", "--data-binary", "--data-ascii", "--data-urlencode"].includes(w)) {
        data.push(arg());
      } else if (w === "-b" || w === "--cookie") {
        headers["cookie"] = arg();
      } else if (w === "-u" || w === "--user") {
        headers["authorization"] = "Basic " + btoa(arg());
      } else if (w === "--url") {
        url = arg();
      } else if (w === "-I" || w === "--head") {
        method = "HEAD";
      } else if (CURL_IGNORED_WITH_ARG.has(w)) {
        i++;
      } else if (w.startsWith("-")) {
        // flags without arguments (-i, -k, -s, -L, --compressed, ...)
      } else if (!url) {
        url = w;
      }
    }
    if (!url) continue;
    const body = data.length > 0 ? data.join("&").slice(0, MAX_BODY) : null;
    const loc = locate(url, headers["host"] ?? null);
    if (!loc) continue;
    out.push({
      method: method ?? (body !== null ? "POST" : "GET"),
      ...loc,
      headers: withoutHost(headers),
      body,
      source: "curl",
    });
  }
  return out;
}

function locate(target: string, hostHeader: string | null): Pick<ParsedRequest, "host" | "scheme" | "path"> | null {
  if (/^https?:\/\//i.test(target)) {
    let u: URL;
    try {
      u = new URL(target);
    } catch {
      return null;
    }
    return { host: u.host.toLowerCase(), scheme: u.protocol === "http:" ? "http" : "https", path: (u.pathname || "/") + u.search };
  }
  if (!target.startsWith("/")) return null;
  return { host: hostHeader ? hostHeader.toLowerCase() : null, scheme: "https", path: target };
}

function withoutHost(headers: Record<string, string>): Record<string, string> {
  const { host: _host, ...rest } = headers;
  return rest;
}
