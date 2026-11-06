import { randomUUID } from "node:crypto";
import { mkdir, readdir, readFile, writeFile } from "node:fs/promises";
import { basename, dirname, join } from "node:path";

export const GATED_ARTIFACT_FORMATS = new Set(["pptx", "docx", "pdf"]);
export const DRAFT_DIR = "outputs/drafts";

export type CanvasSidecar = {
  kind: "presentation" | "document";
  requestedFormat: string;
  originalTargetPath: string;
  input: Record<string, unknown>;
};

const exportTokens = new Map<string, { projectId: string; format: string; expiresAt: number }>();

function posix(value: string) {
  return String(value || "").replace(/\\/g, "/");
}

function stemFromTarget(targetPath: string) {
  return basename(posix(targetPath)).replace(/\.[^.]+$/, "") || "draft";
}

export function issueDocumentExportToken(projectId: string, format: string) {
  const token = randomUUID();
  exportTokens.set(token, {
    projectId: String(projectId || "").trim(),
    format: String(format || "").trim().toLowerCase(),
    expiresAt: Date.now() + 5 * 60_000
  });
  return token;
}

export function consumeDocumentExportToken(token: unknown, projectId: string, format: string) {
  const key = String(token || "").trim();
  if (!key) return false;
  const row = exportTokens.get(key);
  if (!row) return false;
  exportTokens.delete(key);
  if (row.expiresAt < Date.now()) return false;
  return row.projectId === projectId && row.format === String(format || "").toLowerCase();
}

export function draftPathsForFormat(targetPath: string, format: string) {
  const stem = stemFromTarget(targetPath);
  if (format === "pptx") {
    return {
      draftPath: `${DRAFT_DIR}/${stem}.slides.html`,
      sidecarPath: `${DRAFT_DIR}/${stem}.slides.json`,
      draftFormat: "html" as const
    };
  }
  return {
    draftPath: `${DRAFT_DIR}/${stem}.md`,
    sidecarPath: `${DRAFT_DIR}/${stem}.doc.json`,
    draftFormat: "md" as const
  };
}

export function structuredDocumentToMarkdown(input: Record<string, unknown>) {
  const lines: string[] = [];
  const title = String(input.title || "").trim();
  if (title) lines.push(`# ${title}`, "");
  const content = String(input.content || "").trim();
  if (content) lines.push(content, "");
  const sections = Array.isArray(input.sections) ? input.sections : [];
  for (const raw of sections) {
    const section = raw && typeof raw === "object" ? raw as Record<string, unknown> : {};
    const heading = String(section.heading || "").trim();
    const body = String(section.body || "").trim();
    const bullets = Array.isArray(section.bullets) ? section.bullets.map((item) => String(item || "").trim()).filter(Boolean) : [];
    if (heading) lines.push(`## ${heading}`, "");
    if (body) lines.push(body, "");
    for (const bullet of bullets) lines.push(`- ${bullet}`);
    if (bullets.length) lines.push("");
  }
  return `${lines.join("\n").trim()}\n`;
}

export function resolveCreateGate(input: Record<string, unknown>, options: {
  projectId: string;
  exportToken?: unknown;
}) {
  const format = String(input.format || "").trim().toLowerCase();
  if (!GATED_ARTIFACT_FORMATS.has(format)) {
    return { gated: false as const, format, input };
  }
  if (consumeDocumentExportToken(options.exportToken, options.projectId, format)) {
    return { gated: false as const, format, input };
  }
  const targetPath = String(input.targetPath || `outputs/draft.${format}`);
  const paths = draftPathsForFormat(targetPath, format);
  return {
    gated: true as const,
    format,
    originalTargetPath: posix(targetPath),
    ...paths,
    sidecar: {
      kind: format === "pptx" ? "presentation" as const : "document" as const,
      requestedFormat: format,
      originalTargetPath: posix(targetPath),
      input: { ...input }
    }
  };
}

export async function writeCanvasSidecar(projectRoot: string, relativePath: string, sidecar: CanvasSidecar) {
  const target = join(projectRoot, relativePath);
  await mkdir(dirname(target), { recursive: true });
  await writeFile(target, `${JSON.stringify(sidecar, null, 2)}\n`, "utf8");
  return posix(relativePath);
}

export async function readCanvasSidecar(projectRoot: string, relativePath: string): Promise<CanvasSidecar | null> {
  try {
    const raw = JSON.parse(await readFile(join(projectRoot, relativePath), "utf8"));
    if (!raw || typeof raw !== "object") return null;
    const requestedFormat = String(raw.requestedFormat || "").toLowerCase();
    const kind = raw.kind === "presentation" || requestedFormat === "pptx" ? "presentation" : "document";
    return {
      kind,
      requestedFormat,
      originalTargetPath: posix(String(raw.originalTargetPath || "")),
      input: raw.input && typeof raw.input === "object" ? raw.input as Record<string, unknown> : {}
    };
  } catch {
    return null;
  }
}

export async function listCanvasSidecars(projectRoot: string) {
  const dir = join(projectRoot, DRAFT_DIR);
  let names: string[] = [];
  try {
    names = await readdir(dir);
  } catch {
    return [];
  }
  const found: Array<{ sidecarPath: string; sidecar: CanvasSidecar }> = [];
  for (const name of names) {
    if (!/\.(?:slides|doc)\.json$/i.test(name)) continue;
    const sidecarPath = `${DRAFT_DIR}/${name}`;
    const sidecar = await readCanvasSidecar(projectRoot, sidecarPath);
    if (sidecar) found.push({ sidecarPath, sidecar });
  }
  return found;
}

export function deferredExportMessage(draftPath: string, format: string) {
  const label = format === "pptx" ? "PPTX" : format.toUpperCase();
  return `已写入网页/Markdown 草稿 ${draftPath}。请用户在右侧 Tools 点「确认导出」后再生成 ${label}。`;
}
