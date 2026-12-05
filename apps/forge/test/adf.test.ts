import { describe, expect, it } from "vitest";
import { textToAdf, toAdf } from "../src/lib/adf";

describe("toAdf", () => {
  it("keeps fenced and bare requests as code blocks so the parser can read them back", () => {
    const doc = toAdf("# Title\n\nSome text\nmore text\n\n```bash\ncurl https://h.test/a\n```\n\nGET /x HTTP/1.1\nHost: h.test\n\nend") as { content: { type: string; attrs?: unknown; content?: { text: string }[] }[] };
    expect(doc.content.map((n) => n.type)).toEqual(["heading", "paragraph", "codeBlock", "codeBlock", "paragraph"]);
    expect(doc.content[1]!.content![0]!.text).toBe("Some text more text");
    expect(doc.content[2]!.attrs).toEqual({ language: "bash" });
    expect(doc.content[3]!.content![0]!.text).toBe("GET /x HTTP/1.1\nHost: h.test");
  });

  it("makes one paragraph per blank-line block for comments", () => {
    expect((textToAdf("a\n\nb") as { content: unknown[] }).content).toHaveLength(2);
  });
});
