import { describe, expect, it } from "vitest";
import { adfToText, extractRequests } from "../src";

const doc = {
  type: "doc",
  version: 1,
  content: [
    { type: "paragraph", content: [{ type: "text", text: "Hi team," }] },
    { type: "paragraph", content: [{ type: "text", text: "Request:" }] },
    { type: "codeBlock", content: [{ type: "text", text: "GET /t/x/api/invoices/1042 HTTP/1.1\nHost: ledgerly-demo.velidra.workers.dev\nAuthorization: Bearer abc" }] },
    { type: "paragraph", content: [{ type: "text", text: "Line one" }, { type: "hardBreak" }, { type: "text", text: "line two" }] },
  ],
};

describe("adfToText", () => {
  it("keeps code block lines so the request still parses", () => {
    const text = adfToText(doc);
    expect(text).toContain("GET /t/x/api/invoices/1042 HTTP/1.1\nHost: ledgerly-demo.velidra.workers.dev");
    const reqs = extractRequests(text);
    expect(reqs[0]?.path).toBe("/t/x/api/invoices/1042");
    expect(reqs[0]?.host).toBe("ledgerly-demo.velidra.workers.dev");
  });
  it("separates paragraphs and honours hard breaks", () => {
    expect(adfToText(doc)).toMatch(/^Hi team,\n\nRequest:\n\n/);
    expect(adfToText(doc)).toContain("Line one\nline two");
  });
  it("survives junk", () => {
    expect(adfToText(null)).toBe("");
    expect(adfToText({ type: "doc", content: [{ type: "weird", content: "no" }] })).toBe("");
  });
});
