/**
 * COMPOSER-PROJECT-DRAFT-CLEAR-SMOKE-001
 * Packaging must run this case and stop when it fails.
 * Selecting a project home after a chat/thread must keep isolated buckets
 * and must not wipe the unsent composer draft of the previous surface.
 */
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import {
  composerDraftKeyForSidebarSelection,
  shouldClearComposerOnProjectSelect
} from "./composer-project-select.ts";

export const CASE_ID = "COMPOSER-PROJECT-DRAFT-CLEAR-SMOKE-001";

test(`${CASE_ID} keeps isolated buckets when leaving chat for a project home`, () => {
  const chatKey = composerDraftKeyForSidebarSelection({
    sidebarRow: "chat:ws-1:thread-1",
    threadId: "thread-1",
    sceneKey: "video"
  });
  const projectKey = composerDraftKeyForSidebarSelection({
    sidebarRow: "project:ws-2",
    projectId: "ws-2",
    sceneKey: "video"
  });
  assert.equal(chatKey, "thread:thread-1");
  assert.equal(projectKey, "project:ws-2");
  assert.notEqual(chatKey, projectKey);
  assert.equal(
    shouldClearComposerOnProjectSelect({
      previousRow: "chat:ws-1:thread-1",
      nextRow: "project:ws-2"
    }),
    false
  );
});

test(`${CASE_ID} keeps isolated buckets when leaving a project thread for project home`, () => {
  assert.equal(
    composerDraftKeyForSidebarSelection({
      sidebarRow: "project-thread:ws-1:thread-1",
      threadId: "thread-1"
    }),
    "thread:thread-1"
  );
  assert.equal(
    composerDraftKeyForSidebarSelection({
      sidebarRow: "project:ws-1",
      projectId: "ws-1"
    }),
    "project:ws-1"
  );
  assert.equal(
    shouldClearComposerOnProjectSelect({
      previousRow: "project-thread:ws-1:thread-1",
      nextRow: "project:ws-1"
    }),
    false
  );
});

test(`${CASE_ID} isolates drafts across projects and new-chat`, () => {
  assert.notEqual(
    composerDraftKeyForSidebarSelection({ sidebarRow: "project:ws-a", projectId: "ws-a" }),
    composerDraftKeyForSidebarSelection({ sidebarRow: "project:ws-b", projectId: "ws-b" })
  );
  assert.equal(
    composerDraftKeyForSidebarSelection({
      sidebarRow: "feature:new-chat",
      isComposingNewThread: true,
      sceneKey: "software"
    }),
    "new-chat:software"
  );
  assert.equal(
    shouldClearComposerOnProjectSelect({
      previousRow: "feature:new-chat",
      nextRow: "project:ws-2"
    }),
    false
  );
});

test(`${CASE_ID} keeps draft on same-project re-click`, () => {
  assert.equal(
    composerDraftKeyForSidebarSelection({ sidebarRow: "project:ws-a", projectId: "ws-a" }),
    composerDraftKeyForSidebarSelection({ sidebarRow: "project:ws-a", projectId: "ws-a" })
  );
  assert.equal(
    shouldClearComposerOnProjectSelect({
      previousRow: "project:ws-a",
      nextRow: "project:ws-a"
    }),
    false
  );
});

test(`${CASE_ID} project header selection no longer wipes the composer`, () => {
  const source = readFileSync(new URL("./WorkspaceModules.tsx", import.meta.url), "utf8");
  assert.match(source, /composerDraftKey\(/);
  assert.match(source, /persistComposerDraftBucket/);
  assert.doesNotMatch(source, /clearComposerDraftOnProjectSelect/);
  const headerClick = source.slice(
    source.indexOf('data-testid="sidebar-project-header"'),
    source.indexOf('data-testid="project-new-thread-button"')
  );
  assert.match(headerClick, /setSelectedSidebarRow\(`project:\$\{workspace\.id\}`\)/);
  assert.doesNotMatch(headerClick, /setQuestion\(""\)/);
});
