// Jira descriptions arrive as Atlassian Document Format. The request parser
// needs plain text with the line breaks of code blocks intact, because a raw
// HTTP request is one header per line.

type Node = { type?: string; text?: string; content?: Node[]; attrs?: Record<string, unknown> };

const BLOCKS = new Set(["paragraph", "heading", "codeBlock", "blockquote", "listItem", "panel", "rule", "mediaSingle", "table", "tableRow"]);

export function adfToText(doc: unknown): string {
  const out: string[] = [];
  const walk = (n: Node, inCode: boolean) => {
    if (!n || typeof n !== "object") return;
    if (n.type === "text" && typeof n.text === "string") out.push(n.text);
    else if (n.type === "hardBreak") out.push("\n");
    else if (n.type === "mention") out.push(String(n.attrs?.text ?? ""));
    else if (n.type === "inlineCard") out.push(String(n.attrs?.url ?? ""));
    for (const c of n.content ?? []) walk(c, inCode || n.type === "codeBlock");
    if (n.type && BLOCKS.has(n.type)) out.push("\n\n");
    else if (n.type === "tableCell" || n.type === "tableHeader") out.push(" | ");
  };
  walk(doc as Node, false);
  return out.join("").replace(/\n{3,}/g, "\n\n").trim();
}
