export const DOCUMENT_CANVAS_KINDS = [
  { id: "official-red-header", label: "公文红头", outline: ["发文机关", "标题", "主送", "正文", "落款"] },
  { id: "briefing", label: "简报", outline: ["期次", "要闻", "分项", "编者按"] },
  { id: "research-report", label: "研究报告", outline: ["摘要", "背景", "发现", "建议", "参考文献"] },
  { id: "one-pager", label: "一页纸", outline: ["主题", "要点", "数据", "行动"] }
] as const;

export type DocumentCanvasKindId = (typeof DOCUMENT_CANVAS_KINDS)[number]["id"];

export function isDocumentCanvasKindId(value: unknown): value is DocumentCanvasKindId {
  return DOCUMENT_CANVAS_KINDS.some((item) => item.id === value);
}

export function documentKindMarkdownStub(kindId: DocumentCanvasKindId, title = "") {
  const kind = DOCUMENT_CANVAS_KINDS.find((item) => item.id === kindId);
  if (!kind) return `# ${title || "文稿"}\n\n`;
  const heading = title.trim() || kind.label;
  const sections = kind.outline.map((name) => `## ${name}\n\n`).join("");
  return `# ${heading}\n\n${sections}`;
}
