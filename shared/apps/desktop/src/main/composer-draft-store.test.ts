import assert from "node:assert/strict";
import { mkdtemp, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";
import {
  COMPOSER_DRAFTS_FILE,
  getComposerDraft,
  saveComposerDraft
} from "./composer-draft-store.ts";

test("composer draft store writes, isolates keys, and deletes empty buckets", async () => {
  const root = await mkdtemp(join(tmpdir(), "nb-composer-draft-"));
  try {
    await saveComposerDraft(root, "thread:one", "hello thread");
    await saveComposerDraft(root, "project:ws-2", "project home");
    assert.equal((await getComposerDraft(root, "thread:one"))?.content, "hello thread");
    assert.equal((await getComposerDraft(root, "project:ws-2"))?.content, "project home");
    await saveComposerDraft(root, "thread:one", "");
    assert.equal(await getComposerDraft(root, "thread:one"), null);
    assert.equal((await getComposerDraft(root, "project:ws-2"))?.content, "project home");
    const raw = JSON.parse(await readFile(join(root, COMPOSER_DRAFTS_FILE), "utf8")) as {
      drafts: Record<string, { content: string }>;
    };
    assert.equal(raw.drafts["thread:one"], undefined);
    assert.equal(raw.drafts["project:ws-2"].content, "project home");
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});
