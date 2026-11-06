import { mkdir, readFile, writeFile } from "node:fs/promises";
import { dirname, join } from "node:path";

export const COMPOSER_DRAFTS_FILE = "composer-drafts.v1.json";
export const COMPOSER_DRAFT_MAX_CHARS = 256 * 1024;
const COMPOSER_DRAFT_KEY_MAX = 640;
const COMPOSER_DRAFT_KEY_PATTERN = /^(thread|brain-conversation|new-chat|project):.+$/;

export interface ComposerDraftRecord {
  content: string;
  updatedAt: string;
}

export interface ComposerDraftFile {
  version: 1;
  drafts: Record<string, ComposerDraftRecord>;
  updatedAt: string;
}

const writeChains = new Map<string, Promise<unknown>>();

export function composerDraftsPath(rootDir: string) {
  return join(rootDir, COMPOSER_DRAFTS_FILE);
}

function enqueue<T>(rootDir: string, task: () => Promise<T>): Promise<T> {
  const previous = writeChains.get(rootDir) ?? Promise.resolve();
  const next = previous.then(task, task);
  writeChains.set(rootDir, next.then(() => undefined, () => undefined));
  return next;
}

function normalizeKey(value: unknown): string {
  if (typeof value !== "string") throw new TypeError("Composer draft key must be a string.");
  const key = value.trim();
  if (!key) throw new TypeError("Composer draft key is required.");
  if (key.length > COMPOSER_DRAFT_KEY_MAX) throw new TypeError("Composer draft key is too long.");
  if (!COMPOSER_DRAFT_KEY_PATTERN.test(key)) throw new TypeError("Composer draft key is invalid.");
  return key;
}

function normalizeContent(value: unknown): string {
  const text = typeof value === "string" ? value : "";
  return text.length > COMPOSER_DRAFT_MAX_CHARS ? text.slice(0, COMPOSER_DRAFT_MAX_CHARS) : text;
}

function record(value: unknown, label: string): Record<string, unknown> {
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    throw new TypeError(`${label} must be an object.`);
  }
  return value as Record<string, unknown>;
}

export function parseComposerDraftKey(input: unknown): string {
  if (typeof input === "string") return normalizeKey(input);
  return normalizeKey(record(input, "Composer draft input").key);
}

export function parseComposerDraftSaveInput(input: unknown): { key: string; content: string } {
  const payload = record(input, "Composer draft save input");
  return {
    key: normalizeKey(payload.key),
    content: normalizeContent(payload.content)
  };
}

function emptyFile(updatedAt = new Date().toISOString()): ComposerDraftFile {
  return { version: 1, drafts: {}, updatedAt };
}

function parseFile(raw: string): ComposerDraftFile {
  try {
    const parsed = JSON.parse(raw) as { drafts?: unknown; updatedAt?: unknown };
    const drafts: Record<string, ComposerDraftRecord> = {};
    if (parsed && typeof parsed === "object" && parsed.drafts && typeof parsed.drafts === "object" && !Array.isArray(parsed.drafts)) {
      for (const [key, value] of Object.entries(parsed.drafts as Record<string, unknown>)) {
        try {
          const normalizedKey = normalizeKey(key);
          const entry = value && typeof value === "object" && !Array.isArray(value)
            ? value as { content?: unknown; updatedAt?: unknown }
            : null;
          const content = normalizeContent(entry?.content);
          if (!content.trim()) continue;
          drafts[normalizedKey] = {
            content,
            updatedAt: typeof entry?.updatedAt === "string" ? entry.updatedAt : new Date().toISOString()
          };
        } catch {
          // Skip malformed keys rather than failing the whole file.
        }
      }
    }
    return {
      version: 1,
      drafts,
      updatedAt: typeof parsed?.updatedAt === "string" ? parsed.updatedAt : new Date().toISOString()
    };
  } catch {
    return emptyFile();
  }
}

async function readDraftFile(rootDir: string): Promise<ComposerDraftFile> {
  try {
    const raw = await readFile(composerDraftsPath(rootDir), "utf8");
    return parseFile(raw);
  } catch {
    return emptyFile();
  }
}

async function writeDraftFile(rootDir: string, file: ComposerDraftFile): Promise<void> {
  const path = composerDraftsPath(rootDir);
  await mkdir(dirname(path), { recursive: true });
  await writeFile(path, `${JSON.stringify(file)}\n`, "utf8");
}

export async function getComposerDraft(
  rootDir: string,
  key: string
): Promise<ComposerDraftRecord | null> {
  const normalizedKey = normalizeKey(key);
  const file = await readDraftFile(rootDir);
  return file.drafts[normalizedKey] ?? null;
}

export async function saveComposerDraft(
  rootDir: string,
  key: string,
  content: string
): Promise<{ ok: true; deleted: boolean; content: string }> {
  const normalizedKey = normalizeKey(key);
  const normalizedContent = normalizeContent(content);
  const deleted = !normalizedContent.trim();
  return enqueue(rootDir, async () => {
    const file = await readDraftFile(rootDir);
    const updatedAt = new Date().toISOString();
    if (deleted) {
      delete file.drafts[normalizedKey];
    } else {
      file.drafts[normalizedKey] = { content: normalizedContent, updatedAt };
    }
    file.updatedAt = updatedAt;
    await writeDraftFile(rootDir, file);
    return { ok: true as const, deleted, content: deleted ? "" : normalizedContent };
  });
}
