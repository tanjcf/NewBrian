import assert from "node:assert/strict";
import { mkdtemp, readFile, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import test from "node:test";
import {
  DEFAULT_COMPANION_NAME,
  applyCompanionMemoryUpdate,
  ensureCompanionMemorySkill,
  extractCompanionMemoryUpdate,
  parseCompanionMemory,
  updateCompanionMemoryFromExchange
} from "./companion-memory.js";

test("default companion name is 小新", () => {
  assert.equal(DEFAULT_COMPANION_NAME, "小新");
});

test("a greeting does not fill the long-term archive", () => {
  const update = extractCompanionMemoryUpdate("你好", "哦～先把长期设定定下来的说。我叫「小新」。你在哪个城市？");
  assert.deepEqual(update.explicit, {});
  assert.deepEqual(update.inferred, {});
});

test("one reply can fill the address, city, and current work", () => {
  const update = extractCompanionMemoryUpdate(
    "叫我老周，我在杭州，最近在做 BRAIN。记住：不要半夜打扰。你就叫小新。",
    "好，我记下了。"
  );
  assert.equal(update.explicit["用户称呼"], "老周");
  assert.equal(update.explicit["城市"], "杭州");
  assert.equal(update.explicit["近期在忙"], "BRAIN");
  assert.equal(update.explicit["要记住的事"], "不要半夜打扰");
  assert.equal(update.explicit["助手名字"], "小新");
});

test("a hedged aside and a secret do not enter the long-term archive", () => {
  const hedged = extractCompanionMemoryUpdate("也许我在杭州，先看看。", "好。");
  assert.deepEqual(hedged.explicit, {});
  const secret = extractCompanionMemoryUpdate("记住密码: hunter2-secret", "好。");
  assert.equal(secret.explicit["要记住的事"], undefined);
});

test("an existing archive is updated in place and is not recreated over user text", async () => {
  const root = await mkdtemp(path.join(os.tmpdir(), "companion-memory-"));
  const dir = await ensureCompanionMemorySkill(root);
  const memoryPath = path.join(dir, "references", "memory.md");
  const original = await readFile(memoryPath, "utf8");
  assert.match(original, /助手名字:/);
  assert.match(await readFile(path.join(dir, "SKILL.md"), "utf8"), /小新/);
  assert.match(await readFile(path.join(dir, "SKILL.md"), "utf8"), /蜡笔小新/);

  await updateCompanionMemoryFromExchange([root], {
    user: "叫我老周，我在杭州",
    assistant: "好。"
  });
  const filled = parseCompanionMemory(await readFile(memoryPath, "utf8"));
  assert.equal(filled["用户称呼"], "老周");
  assert.equal(filled["城市"], "杭州");

  await ensureCompanionMemorySkill(root);
  const kept = parseCompanionMemory(await readFile(memoryPath, "utf8"));
  assert.equal(kept["用户称呼"], "老周");
});

test("ensureCompanionMemorySkill refreshes old 小满 skill text without wiping memory", async () => {
  const root = await mkdtemp(path.join(os.tmpdir(), "companion-memory-old-"));
  const dir = await ensureCompanionMemorySkill(root);
  const skillPath = path.join(dir, "SKILL.md");
  const memoryPath = path.join(dir, "references", "memory.md");
  await writeFile(skillPath, "# old\n偏向「小满」\n", "utf8");
  await writeFile(memoryPath, "# 长期设定\n\n- 助手名字: \n- 用户称呼: 老周\n- 城市: 杭州\n- 近期在忙: \n- 要记住的事: \n", "utf8");
  await ensureCompanionMemorySkill(root);
  assert.match(await readFile(skillPath, "utf8"), /小新/);
  assert.doesNotMatch(await readFile(skillPath, "utf8"), /小满/);
  assert.equal(parseCompanionMemory(await readFile(memoryPath, "utf8"))["用户称呼"], "老周");
});

test("a later explicit rename replaces the assistant name without dropping other fields", () => {
  const applied = applyCompanionMemoryUpdate(
    { "助手名字": "小新", "用户称呼": "老周", "城市": "杭州", "近期在忙": "", "要记住的事": "不要半夜打扰" },
    extractCompanionMemoryUpdate("你就叫阿满", "好。")
  );
  assert.equal(applied.changed, true);
  assert.equal(applied.values["助手名字"], "阿满");
  assert.equal(applied.values["用户称呼"], "老周");
  assert.equal(applied.values["要记住的事"], "不要半夜打扰");
});
