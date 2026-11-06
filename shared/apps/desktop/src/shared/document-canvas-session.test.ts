import assert from "node:assert/strict";
import test from "node:test";
import { documentKindMarkdownStub } from "./document-canvas-kinds.ts";
import { documentStylePreviewCss, normalizeDocumentCanvasSession } from "./document-canvas-session.ts";

test("kind stub lists official red-header sections", () => {
  const md = documentKindMarkdownStub("official-red-header", "通知");
  assert.match(md, /^# 通知/m);
  assert.match(md, /^## 发文机关/m);
  assert.match(md, /^## 正文/m);
});

test("style preview css maps font size spacing and heading weight", () => {
  const css = documentStylePreviewCss({
    fontFamily: "FangSong",
    fontSizePt: 16,
    lineSpacing: 1.5,
    headingBold: true,
    titleFontSizePt: 22,
    marginsMm: { top: 25, right: 20, bottom: 25, left: 30 }
  });
  assert.match(String(css.fontFamily), /FangSong/);
  assert.equal(css.fontSize, "16pt");
  assert.equal(css.lineHeight, 1.5);
  assert.equal(css.paddingTop, "25mm");
  assert.equal(css["--doc-heading-weight"], 700);
  assert.equal(css["--doc-title-size"], "22pt");
});

test("normalizes unknown kind and theme away", () => {
  const session = normalizeDocumentCanvasSession({ kindId: "nope", themeId: "swiss", styleCard: null });
  assert.equal(session.kindId, "");
  assert.equal(session.themeId, "swiss");
  assert.equal(session.templateId, "");
});

test("keeps a SkillHub PPT template id", () => {
  const session = normalizeDocumentCanvasSession({
    themeId: "magazine",
    templateId: "dashi-ppt/theme01"
  });
  assert.equal(session.templateId, "dashi-ppt/theme01");
  assert.equal(session.themeId, "magazine");
});
