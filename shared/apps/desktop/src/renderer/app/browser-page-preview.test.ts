import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

test("software Tools mounts a docked page preview without screenshot send", () => {
  const modules = readFileSync(new URL("./WorkspaceModules.tsx", import.meta.url), "utf8");
  const panel = readFileSync(new URL("./BrowserPagePreviewPanel.tsx", import.meta.url), "utf8");
  const card = readFileSync(new URL("./PageMarkChatCard.tsx", import.meta.url), "utf8");
  assert.match(modules, /key: "preview", label: "预览"/);
  assert.match(modules, /<BrowserPagePreviewPanel/);
  assert.match(modules, /onBrowserPageMark/);
  assert.match(modules, /formatBrowserPageMarkPrompt/);
  assert.match(modules, /<PageMarkChatCard mark=\{pageMark\} \/>/);
  assert.match(modules, /说得清就直接打。对不准再去右侧预览点一下。/);
  assert.match(modules, /submitComposerRequest\(\{[\s\S]*question: instruction[\s\S]*images: \[\][\s\S]*keepComposer:\s*true/);
  assert.doesNotMatch(modules, /onBrowserPageMark[\s\S]{0,800}images:\s*\[\{/);
  assert.match(panel, /dockBrowserPreview/);
  assert.match(panel, /打开就能改/);
  assert.doesNotMatch(panel, /截图|captureBrowserPreview/);
  assert.match(card, />组件</);
  assert.match(card, />选择器</);
  assert.match(card, />组件栈</);
  assert.match(card, />源码</);
  assert.doesNotMatch(card, /img |screenshot|截图/);
});
