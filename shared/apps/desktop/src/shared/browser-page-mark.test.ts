import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import {
  BROWSER_PAGE_MARK_OVERLAY_SCRIPT,
  formatBrowserPageMarkPrompt,
  parseBrowserPageMarkPrompt,
  roundBrowserPreviewBounds,
  sanitizeBrowserPageMark
} from "./browser-page-mark.ts";

test("sanitizes a page mark and drops screenshot fields", () => {
  const mark = sanitizeBrowserPageMark({
    instruction: "把表头人数改成转化人数",
    url: "http://localhost:5173/hospital",
    title: "ConversionView",
    tag: "HEADER",
    selector: "header.page-head",
    component: "ConversionView",
    stack: ["ConversionView", "App"],
    text: "人数",
    styles: { color: "rgb(17, 24, 39)", fontSize: "20px" },
    screenshot: "data:image/png;base64,aaaa",
    dataUrl: "data:image/png;base64,aaaa",
    path: "C:\\\\secret\\\\shot.png"
  });
  assert.ok(mark);
  assert.equal(mark.instruction, "把表头人数改成转化人数");
  assert.equal(mark.tag, "header");
  assert.equal(mark.component, "ConversionView");
  assert.equal("screenshot" in mark, false);
  assert.equal("dataUrl" in mark, false);
  assert.equal("path" in mark, false);
  const prompt = formatBrowserPageMarkPrompt(mark);
  assert.match(prompt, /改法：把表头人数改成转化人数/);
  assert.match(prompt, /组件：ConversionView · header/);
  assert.match(prompt, /选择器：header\.page-head/);
  assert.doesNotMatch(prompt, /screenshot|data:image|截图/);
  const parsed = parseBrowserPageMarkPrompt(prompt);
  assert.equal(parsed?.instruction, "把表头人数改成转化人数");
  assert.equal(parsed?.component, "ConversionView");
  assert.equal(parsed?.tag, "header");
});

test("rejects empty instructions and tiny preview bounds", () => {
  assert.equal(sanitizeBrowserPageMark({ instruction: "   " }), null);
  assert.equal(roundBrowserPreviewBounds({ x: 10, y: 10, width: 12, height: 400 }), null);
  assert.deepEqual(roundBrowserPreviewBounds({ x: 10.6, y: 20.2, width: 320.4, height: 480.8 }), {
    x: 11,
    y: 20,
    width: 320,
    height: 481
  });
});

test("overlay is always-on click/drag note without a screenshot control", () => {
  assert.match(BROWSER_PAGE_MARK_OVERLAY_SCRIPT, /发送到对话/);
  assert.match(BROWSER_PAGE_MARK_OVERLAY_SCRIPT, /也可直接打字/);
  assert.match(BROWSER_PAGE_MARK_OVERLAY_SCRIPT, /描述你想要的修改/);
  assert.match(BROWSER_PAGE_MARK_OVERLAY_SCRIPT, /__newbrainPageMark/);
  assert.match(BROWSER_PAGE_MARK_OVERLAY_SCRIPT, /mousedown/);
  assert.match(BROWSER_PAGE_MARK_OVERLAY_SCRIPT, /data-component/);
  assert.match(BROWSER_PAGE_MARK_OVERLAY_SCRIPT, /data-file/);
  assert.match(BROWSER_PAGE_MARK_OVERLAY_SCRIPT, /_debugSource/);
  assert.doesNotMatch(BROWSER_PAGE_MARK_OVERLAY_SCRIPT, /captureScreenshot|popShot|截图/);
});

test("guest page-mark preload stays a single file and uses the protocol channel", () => {
  const preload = readFileSync(new URL("../preload/browser-page-mark.ts", import.meta.url), "utf8");
  const config = readFileSync(new URL("../../electron.vite.config.ts", import.meta.url), "utf8");
  assert.match(preload, /phase1:guest-browser-page-mark/);
  assert.doesNotMatch(preload, /from ["']@codex-forge\/protocol["']/);
  assert.match(config, /reject-preload-code-splitting/);
});
