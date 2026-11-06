import assert from "node:assert/strict";
import test from "node:test";
import {
  COMPOSER_DRAFT_MAX_CHARS,
  composerDraftKey,
  nextComposerDraftRecord,
  normalizeComposerDraftContent,
  shouldClearComposerDraftAfterSend
} from "./composer-draft-policy.ts";

test("composer drafts bucket by thread, brain conversation, new-chat scene, and project", () => {
  assert.equal(
    composerDraftKey({ threadId: "thread-1", isComposingNewThread: false }),
    "thread:thread-1"
  );
  assert.equal(
    composerDraftKey({
      sidebarRow: "brain-conversation:conv-9",
      brainConversationId: "conv-9"
    }),
    "brain-conversation:conv-9"
  );
  assert.equal(
    composerDraftKey({
      sidebarRow: "feature:new-chat",
      isComposingNewThread: true,
      sceneKey: "video"
    }),
    "new-chat:video"
  );
  assert.equal(
    composerDraftKey({
      sidebarRow: "project:ws-2",
      threadId: "thread-1",
      isComposingNewThread: true,
      sceneKey: "video"
    }),
    "project:ws-2"
  );
});

test("project home and chat thread keep isolated buckets", () => {
  const chatKey = composerDraftKey({
    sidebarRow: "chat:ws-1:thread-1",
    threadId: "thread-1",
    isComposingNewThread: false,
    sceneKey: "video"
  });
  const projectKey = composerDraftKey({
    sidebarRow: "project:ws-2",
    projectId: "ws-2",
    threadId: "thread-1",
    isComposingNewThread: true,
    sceneKey: "video"
  });
  const otherProjectKey = composerDraftKey({
    sidebarRow: "project:ws-b",
    projectId: "ws-b",
    sceneKey: "video"
  });
  assert.equal(chatKey, "thread:thread-1");
  assert.equal(projectKey, "project:ws-2");
  assert.equal(otherProjectKey, "project:ws-b");
  assert.notEqual(chatKey, projectKey);
  assert.notEqual(projectKey, otherProjectKey);
});

test("empty content deletes the bucket key", () => {
  assert.deepEqual(nextComposerDraftRecord(""), { content: "", delete: true });
  assert.deepEqual(nextComposerDraftRecord("   \n"), { content: "", delete: true });
  assert.deepEqual(nextComposerDraftRecord("keep me"), { content: "keep me", delete: false });
});

test("draft content is truncated at 256KB", () => {
  const oversized = "a".repeat(COMPOSER_DRAFT_MAX_CHARS + 24);
  const normalized = normalizeComposerDraftContent(oversized);
  assert.equal(normalized.length, COMPOSER_DRAFT_MAX_CHARS);
  assert.equal(nextComposerDraftRecord(oversized).content.length, COMPOSER_DRAFT_MAX_CHARS);
  assert.equal(nextComposerDraftRecord(oversized).delete, false);
});

test("send clears the current bucket unless keepComposer is set", () => {
  assert.equal(shouldClearComposerDraftAfterSend({ sendAccepted: true }), true);
  assert.equal(shouldClearComposerDraftAfterSend({ sendAccepted: true, keepComposer: true }), false);
  assert.equal(shouldClearComposerDraftAfterSend({ sendAccepted: false }), false);
  assert.equal(shouldClearComposerDraftAfterSend({ keepComposer: false }), true);
});
