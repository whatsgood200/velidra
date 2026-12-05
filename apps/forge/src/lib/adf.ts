// Minimal Markdown-to-ADF conversion for sample reports: headings, paragraphs,
// fenced code blocks and bare code lines. Jira's REST v3 needs ADF documents.

type Node = Record<string, unknown>;

export function toAdf(markdown: string): Node {
  const lines = markdown.replace(/\r\n?/g, "\n").split("\n");
  const content: Node[] = [];
  let para: string[] = [];
  const flush = () => {
    if (para.length === 0) return;
    content.push({ type: "paragraph", content: [{ type: "text", text: para.join(" ") }] });
    para = [];
  };
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i]!;
    if (line.trim().startsWith("```")) {
      flush();
      const lang = line.trim().slice(3).trim();
      const code: string[] = [];
      for (i++; i < lines.length && !lines[i]!.trim().startsWith("```"); i++) code.push(lines[i]!);
      content.push(codeBlock(code.join("\n"), lang));
      continue;
    }
    const h = /^(#{1,6})\s+(.*)$/.exec(line);
    if (h) {
      flush();
      content.push({ type: "heading", attrs: { level: Math.min(h[1]!.length + 1, 6) }, content: [{ type: "text", text: h[2]! }] });
      continue;
    }
    if (line.trim() === "") {
      flush();
      continue;
    }
    // Requests and commands pasted without fences still render as code.
    if (/^(curl\s|(GET|POST|PUT|PATCH|DELETE|HEAD|OPTIONS)\s+\S+\s+HTTP\/)/.test(line.trim())) {
      flush();
      const code = [line];
      while (i + 1 < lines.length && lines[i + 1]!.trim() !== "" && !lines[i + 1]!.trim().startsWith("```")) code.push(lines[++i]!);
      content.push(codeBlock(code.join("\n"), ""));
      continue;
    }
    para.push(line.trim());
  }
  flush();
  return { type: "doc", version: 1, content };
}

function codeBlock(text: string, language: string): Node {
  const node: Node = { type: "codeBlock", content: text ? [{ type: "text", text }] : [] };
  if (language) node["attrs"] = { language };
  return node;
}

/** Plain-text ADF paragraphs, for comments. */
export function textToAdf(text: string): Node {
  const paras = text.split(/\n{2,}/).map((p) => p.trim()).filter(Boolean);
  return { type: "doc", version: 1, content: paras.map((p) => ({ type: "paragraph", content: [{ type: "text", text: p }] })) };
}
