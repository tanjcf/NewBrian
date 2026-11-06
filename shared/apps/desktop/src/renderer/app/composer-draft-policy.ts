/** Per-surface composer draft buckets. Undo history is never persisted. */

export const COMPOSER_DRAFT_MAX_CHARS = 256 * 1024;

export type ComposerDraftBucketInput = {
  sidebarRow?: string | null;
  threadId?: string | null;
  brainConversationId?: string | null;
  isComposingNewThread?: boolean;
  sceneKey?: string | null;
  projectId?: string | null;
};

export type ComposerDraftRecordDecision = {
  content: string;
  delete: boolean;
};

export function composerDraftKey(input: ComposerDraftBucketInput): string {
  const row = String(input.sidebarRow || "");
  if (row.startsWith("brain-conversation:")) {
    const fromRow = row.slice("brain-conversation:".length).trim();
    const id = fromRow || String(input.brainConversationId || "").trim();
    if (id) return `brain-conversation:${id}`;
  }

  if (row.startsWith("project:") && !row.startsWith("project-thread:")) {
    const id = row.slice("project:".length).trim() || String(input.projectId || "").trim();
    if (id) return `project:${id}`;
  }

  const threadId = String(input.threadId || "").trim();
  const composingNew = Boolean(input.isComposingNewThread) || row === "feature:new-chat";
  if (!composingNew && threadId) return `thread:${threadId}`;

  const scene = String(input.sceneKey || "default").trim() || "default";
  return `new-chat:${scene}`;
}

export function normalizeComposerDraftContent(value: unknown): string {
  const text = typeof value === "string" ? value : "";
  if (text.length <= COMPOSER_DRAFT_MAX_CHARS) return text;
  return text.slice(0, COMPOSER_DRAFT_MAX_CHARS);
}

/** Empty (or whitespace-only) content deletes that bucket. */
export function nextComposerDraftRecord(value: unknown): ComposerDraftRecordDecision {
  const content = normalizeComposerDraftContent(value);
  if (!content.trim()) return { content: "", delete: true };
  return { content, delete: false };
}

export function shouldClearComposerDraftAfterSend(input?: {
  keepComposer?: boolean;
  sendAccepted?: boolean;
}): boolean {
  if (input?.keepComposer) return false;
  return input?.sendAccepted !== false;
}
