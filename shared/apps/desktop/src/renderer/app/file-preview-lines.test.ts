import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { splitFilePreviewLines } from "./file-preview-lines.ts";

test("file preview lines drop CRLF so Windows files do not overlay glyphs", () => {
  assert.deepEqual(splitFilePreviewLines("第一行\r\n第二行\r\n"), ["第一行", "第二行", ""]);
  assert.deepEqual(splitFilePreviewLines("only\r"), ["only", ""]);
  assert.deepEqual(splitFilePreviewLines("unix\nline"), ["unix", "line"]);
});

test("text file preview uses splitFilePreviewLines and block rows without extra newlines", () => {
  const source = readFileSync(new URL("./WorkspaceModules.tsx", import.meta.url), "utf8");
  const styles = readFileSync(new URL("../styles.css", import.meta.url), "utf8");
  const block = source.slice(source.indexOf("workspace-artifact-text-shell"), source.indexOf("workspace-artifact-text-shell") + 1800);
  assert.match(source, /splitFilePreviewLines/);
  assert.match(block, /splitFilePreviewLines\(/);
  assert.doesNotMatch(block, /\{line\}\{index < contentLines\.length - 1 \? "\\n" : ""\}/);
  assert.match(styles, /\.search-file-preview \.preview-line\s*\{[^}]*line-height:\s*1\.75/s);
});
