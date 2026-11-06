import { composerDraftKey, type ComposerDraftBucketInput } from "./composer-draft-policy.ts";

function threadIdFromSidebarRow(row: string) {
  if (row.startsWith("chat:") || row.startsWith("project-thread:")) {
    const parts = row.split(":");
    return parts.slice(2).join(":") || "";
  }
  return "";
}

function brainIdFromSidebarRow(row: string) {
  if (!row.startsWith("brain-conversation:")) return "";
  return row.slice("brain-conversation:".length).trim();
}

/**
 * Map a sidebar selection onto its composer draft bucket. Project home is its
 * own bucket; switching rows must not wipe other surfaces.
 */
export function composerDraftKeyForSidebarSelection(input: {
  sidebarRow?: string | null;
  threadId?: string | null;
  sceneKey?: string | null;
  projectId?: string | null;
  isComposingNewThread?: boolean;
  brainConversationId?: string | null;
}): string {
  const row = String(input.sidebarRow || "");
  const inferred: ComposerDraftBucketInput = {
    sidebarRow: row,
    threadId: input.threadId || threadIdFromSidebarRow(row),
    brainConversationId: input.brainConversationId || brainIdFromSidebarRow(row),
    isComposingNewThread: input.isComposingNewThread
      ?? (row === "feature:new-chat" || (row.startsWith("project:") && !row.startsWith("project-thread:"))),
    sceneKey: input.sceneKey,
    projectId: input.projectId
  };
  return composerDraftKey(inferred);
}

/** Project home no longer clears unsent drafts; each surface keeps its own bucket. */
export function shouldClearComposerOnProjectSelect(_input: {
  previousRow?: string | null;
  nextRow?: string | null;
}): boolean {
  return false;
}
