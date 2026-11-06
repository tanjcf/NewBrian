/**
 * CHAT-TEXT-OVERLAP-SMOKE-001
 * Live answer text must not stack grey thinking / KaTeX glyphs on top of itself.
 */
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import test from "node:test";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { closeOpenMath, normalizeStreamingMarkdown } from "./streaming-markdown.ts";

export const CASE_ID = "CHAT-TEXT-OVERLAP-SMOKE-001";

const here = dirname(fileURLToPath(import.meta.url));
const repoRoot = resolve(here, "../../../../../../");

function readFirst(candidates: string[]) {
  const found = candidates.find((path) => existsSync(path));
  if (!found) throw new Error(`Missing source for ${CASE_ID}: ${candidates.join(" | ")}`);
  return readFileSync(found, "utf8");
}

const styles = readFileSync(new URL("../styles.css", import.meta.url), "utf8");
const modules = readFileSync(new URL("./WorkspaceModules.tsx", import.meta.url), "utf8");
const markdown = readFirst([
  resolve(here, "MarkdownMessage.tsx"),
  resolve(repoRoot, "platforms/windows/apps/desktop/src/renderer/app/MarkdownMessage.tsx"),
  resolve(repoRoot, "platforms/macos/common/apps/desktop/src/renderer/app/MarkdownMessage.tsx")
]);

test(`${CASE_ID} neutralizes dangling math so KaTeX cannot absolute-stack glyphs`, () => {
  assert.equal(closeOpenMath("价格约 $128"), "价格约 &#36;128");
  assert.equal(closeOpenMath("面积 $$x^2"), "面积 &#36;&#36;x^2");
  assert.equal(closeOpenMath("公式 $a+b$ 正常"), "公式 $a+b$ 正常");
  assert.match(normalizeStreamingMarkdown("县域 $未闭合", true), /&#36;未闭合/);
  assert.equal(normalizeStreamingMarkdown("县域 $未闭合", false), "县域 $未闭合");
});

test(`${CASE_ID} disables KaTeX while streaming and isolates paint layers`, () => {
  assert.match(markdown, /isStreaming \? \[remarkGfm\] : \[remarkGfm, remarkMath\]/);
  assert.match(markdown, /isStreaming \? \[\] : \[rehypeKatex\]/);
  assert.match(styles, /\.markdown-message-streaming\s*\{[^}]*isolation:\s*isolate;/s);
  assert.match(styles, /\.markdown-message-streaming\s*\{[^}]*transform:\s*translateZ\(0\);/s);
  assert.match(styles, /\.answer-group\.streaming \.assistant-block\s*\{[^}]*isolation:\s*isolate;/s);
  assert.match(styles, /\.answer-group\.streaming \.assistant-live-progress\s*\{[^}]*isolation:\s*isolate;/s);
});

test(`${CASE_ID} keeps raw stream out of the grey thinking panel once answers exist`, () => {
  assert.match(modules, /const planningFallback = ""/);
  assert.doesNotMatch(
    modules,
    /planningFallback = activeStreamContent\.trim\(\) && !liveAnswer\s*\?\s*activeStreamContent\.trim\(\)/
  );
});
