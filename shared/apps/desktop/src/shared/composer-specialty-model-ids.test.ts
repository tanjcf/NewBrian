import assert from "node:assert/strict";
import test from "node:test";
import {
  filterComposerVisibleModelIds,
  filterComposerVisibleSkills,
  isComposerHiddenModelId,
  isComposerHiddenSkillName
} from "./composer-specialty-model-ids.ts";

test("hides video/image/ocr/search/speech specialty ids from composer", () => {
  assert.equal(isComposerHiddenModelId("kling-video-v3"), true);
  assert.equal(isComposerHiddenModelId("minimax-video-h3-max"), true);
  assert.equal(isComposerHiddenModelId("hy-image-v3"), true);
  assert.equal(isComposerHiddenModelId("deepseek-ocr"), true);
  assert.equal(isComposerHiddenModelId("标注搜索"), true);
  assert.equal(isComposerHiddenModelId("doubao-seed-character"), true);
  assert.equal(isComposerHiddenModelId("minimax-speech-2.8-hd"), true);
  assert.equal(isComposerHiddenSkillName("minimax-speech-2.8-hd"), true);
  assert.equal(isComposerHiddenModelId("TokenHub Hy-ASR-3.0-preview"), true);
  assert.equal(isComposerHiddenSkillName("TokenHub Hy-ASR-3.0-preview"), true);
  assert.equal(isComposerHiddenModelId("MiniMax 音乐"), true);
  assert.equal(isComposerHiddenSkillName("MiniMax 音乐"), true);
  assert.equal(isComposerHiddenModelId("deepseek-v4.1-flash"), false);
  assert.equal(isComposerHiddenModelId("GPT-5.6 luna"), false);
  assert.equal(isComposerHiddenModelId("auto"), false);
  assert.equal(isComposerHiddenSkillName("government-research-writing"), false);
});

test("filters menu rows by specialty id", () => {
  const menu = filterComposerVisibleModelIds([
    { model: "deepseek-v4.1-flash" },
    { model: "kling-video-v3" },
    { model: "hy-image-v3" },
    { id: "minimax-video-h3-max" }
  ]);
  assert.deepEqual(menu.map((item) => item.model || item.id), ["deepseek-v4.1-flash"]);
});

test("filters search specialty by Chinese label or web-search capability", () => {
  const menu = filterComposerVisibleModelIds([
    { model: "GLM-5.3 FlashX", label: "GLM-5.3 FlashX", capabilities: ["chat"] },
    { model: "zhipu-web-search-a", label: "标注搜索", capabilities: [] },
    { model: "zhipu-engine-search", label: "引擎搜索", capabilities: ["web-search", "search"] },
    { model: "reader-1", label: "智谱 网页阅读", capabilities: ["web-reader"] }
  ]);
  assert.deepEqual(menu.map((item) => item.model), ["GLM-5.3 FlashX"]);
});

test("filters specialty model ids out of the skill picker", () => {
  const skills = filterComposerVisibleSkills([
    { name: "government-research-writing" },
    { name: "minimax-speech-2.8-hd" },
    { name: "pixverse-video" },
    { name: "TokenHub Hy-ASR-3.0-preview" },
    { id: "companion-memory", name: "companion-memory" }
  ]);
  assert.deepEqual(
    skills.map((item) => item.name || item.id),
    ["government-research-writing", "companion-memory"]
  );
});
