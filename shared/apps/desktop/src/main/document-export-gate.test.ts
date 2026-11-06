import assert from "node:assert/strict";
import { mkdtemp, readFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";
import {
  consumeDocumentExportToken,
  deferredExportMessage,
  draftPathsForFormat,
  issueDocumentExportToken,
  resolveCreateGate,
  structuredDocumentToMarkdown,
  writeCanvasSidecar
} from "./document-export-gate.ts";

test("gated pptx and docx rewrite to drafts without a token", () => {
  const pptx = resolveCreateGate({ format: "pptx", targetPath: "outputs/汇报.pptx", title: "汇报" }, { projectId: "p1" });
  assert.equal(pptx.gated, true);
  if (pptx.gated) {
    assert.equal(pptx.draftPath, "outputs/drafts/汇报.slides.html");
    assert.equal(pptx.draftFormat, "html");
    assert.equal(pptx.sidecar.kind, "presentation");
  }

  const docx = resolveCreateGate({ format: "docx", targetPath: "outputs/通知.docx", title: "通知", content: "正文" }, { projectId: "p1" });
  assert.equal(docx.gated, true);
  if (docx.gated) {
    assert.equal(docx.draftPath, "outputs/drafts/通知.md");
    assert.equal(docx.sidecar.kind, "document");
  }

  const html = resolveCreateGate({ format: "html", targetPath: "outputs/drafts/a.slides.html" }, { projectId: "p1" });
  assert.equal(html.gated, false);
});

test("export token allows the requested office format once", () => {
  const token = issueDocumentExportToken("p1", "pdf");
  const first = resolveCreateGate({ format: "pdf", targetPath: "outputs/a.pdf" }, { projectId: "p1", exportToken: token });
  assert.equal(first.gated, false);
  const second = resolveCreateGate({ format: "pdf", targetPath: "outputs/a.pdf" }, { projectId: "p1", exportToken: token });
  assert.equal(second.gated, true);
  assert.equal(consumeDocumentExportToken("missing", "p1", "pdf"), false);
});

test("markdown draft preserves title sections and bullets", () => {
  const md = structuredDocumentToMarkdown({
    title: "工作简报",
    sections: [{ heading: "要闻", body: "园区巡检。", bullets: ["覆盖率", "办结率"] }]
  });
  assert.match(md, /^# 工作简报/m);
  assert.match(md, /^## 要闻/m);
  assert.match(md, /园区巡检/);
  assert.match(md, /- 覆盖率/);
});

test("writes sidecar json next to the draft", async () => {
  const root = await mkdtemp(join(tmpdir(), "brain-canvas-"));
  const paths = draftPathsForFormat("outputs/汇报.pptx", "pptx");
  await writeCanvasSidecar(root, paths.sidecarPath, {
    kind: "presentation",
    requestedFormat: "pptx",
    originalTargetPath: "outputs/汇报.pptx",
    input: { title: "汇报", format: "pptx" }
  });
  const raw = JSON.parse(await readFile(join(root, paths.sidecarPath), "utf8"));
  assert.equal(raw.kind, "presentation");
  assert.match(deferredExportMessage(paths.draftPath, "pptx"), /确认导出/);
});
