import assert from "node:assert/strict";
import test from "node:test";
import {
  readThreadComposerSkills,
  skillForThread,
  upsertThreadComposerSkill,
  writeThreadComposerSkills
} from "./thread-composer-skill.ts";

function memoryStorage(seed = {}) {
  const store = new Map(Object.entries(seed));
  return {
    getItem: (key) => (store.has(key) ? store.get(key) : null),
    setItem: (key, value) => { store.set(key, String(value)); },
    store
  };
}

test("upsert binds a skill to one thread without touching others", () => {
  const first = upsertThreadComposerSkill({}, "thread-a", { name: "政务研究写作", id: "gov" });
  const second = upsertThreadComposerSkill(first, "thread-b", { name: "visualize", id: "viz" });
  assert.equal(skillForThread(second, "thread-a")?.name, "政务研究写作");
  assert.equal(skillForThread(second, "thread-b")?.name, "visualize");
  assert.equal(skillForThread(second, "thread-c"), null);

  const cleared = upsertThreadComposerSkill(second, "thread-a", null);
  assert.equal(skillForThread(cleared, "thread-a"), null);
  assert.equal(skillForThread(cleared, "thread-b")?.name, "visualize");
});

test("thread composer skills round-trip through storage", () => {
  const storage = memoryStorage();
  const skills = upsertThreadComposerSkill({}, "thread-a", { name: "政务研究写作" });
  writeThreadComposerSkills(skills, storage);
  assert.deepEqual(readThreadComposerSkills(storage), {
    "thread-a": { name: "政务研究写作" }
  });
});

test("rejects speech/video specialty model ids as thread skills", () => {
  const bound = upsertThreadComposerSkill({}, "thread-a", { name: "minimax-speech-2.8-turbo" });
  assert.equal(skillForThread(bound, "thread-a"), null);
  const storage = memoryStorage({
    "newbrain.threadComposerSkills.v1": JSON.stringify({
      "thread-b": { name: "minimax-speech-2.8-hd" },
      "thread-c": { name: "政务研究写作" }
    })
  });
  const loaded = readThreadComposerSkills(storage);
  assert.equal(loaded["thread-b"], undefined);
  assert.equal(loaded["thread-c"]?.name, "政务研究写作");
});
