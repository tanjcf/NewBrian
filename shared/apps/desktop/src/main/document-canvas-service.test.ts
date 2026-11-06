import assert from "node:assert/strict";
import { mkdir, mkdtemp, readFile, stat } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";
import { confirmCanvasExport, writeDocumentCanvasSession } from "./document-canvas-service.ts";
import { draftPathsForFormat, writeCanvasSidecar } from "./document-export-gate.ts";

test("confirm export writes pptx from a presentation sidecar after theme apply", async () => {
  const root = await mkdtemp(join(tmpdir(), "brain-canvas-export-"));
  await mkdir(join(root, "outputs", "drafts"), { recursive: true });
  const paths = draftPathsForFormat("outputs/汇报.pptx", "pptx");
  await writeCanvasSidecar(root, paths.sidecarPath, {
    kind: "presentation",
    requestedFormat: "pptx",
    originalTargetPath: "outputs/汇报.pptx",
    input: {
      format: "html",
      title: "汇报",
      theme: { id: "swiss", name: "瑞士网格", accent: "#002FA7" },
      slides: [{ title: "要点", bullets: ["一", "二"], layout: "bullets" }]
    }
  });
  await writeDocumentCanvasSession(root, {
    kindId: "",
    themeId: "swiss",
    templateId: "",
    styleCard: null,
    draftHtmlPath: "",
    draftMarkdownPath: ""
  });
  const html = await readFile(join(root, paths.draftPath), "utf8");
  assert.match(html, /data-element-id/);
  assert.match(html, /data-theme="swiss"/);

  const result = await confirmCanvasExport({
    projectId: "p1",
    projectRoot: root,
    format: "pptx"
  });
  assert.equal(result.ok, true);
  assert.equal(result.relativePath, "outputs/汇报.pptx");
  const file = await stat(join(root, result.relativePath));
  assert.ok(file.size > 1000);
});
