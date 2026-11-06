import { access, mkdir, readFile, rename, rm, stat } from "node:fs/promises";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import {
  canvasThemeForTemplate,
  normalizePptSkillHubTemplateId,
  PPT_SKILLHUB_GALLERY_SLUG,
  type PptSkillHubCatalog,
  type PptSkillHubTemplate
} from "../shared/ppt-skillhub-templates.ts";
import { getSkillHubDesktopRuntime } from "./skillhub-desktop-client.ts";

const bundledRoot = fileURLToPath(new URL("../../resources/garden/ppt/skillhub-ppt-templates/", import.meta.url));
const REMOTE_TTL_MS = 6 * 60 * 60 * 1000;
const REMOTE_TIMEOUT_MS = 20_000;

function catalogRoots(skillRoot?: string, remoteRoot?: string) {
  const roots: string[] = [];
  if (remoteRoot) roots.push(remoteRoot);
  const skill = String(skillRoot || "").trim();
  if (skill) roots.push(join(skill, "ppt-writing-team", "skillhub"));
  if (process.resourcesPath) roots.push(join(process.resourcesPath, "garden", "ppt", "skillhub-ppt-templates"));
  roots.push(bundledRoot);
  return roots;
}

function svgDataUrl(svg: string) {
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
}

function normalizeTemplate(raw: unknown): PptSkillHubTemplate | null {
  if (!raw || typeof raw !== "object") return null;
  const input = raw as Record<string, unknown>;
  const id = normalizePptSkillHubTemplateId(input.id);
  if (!id) return null;
  const previews = Array.isArray(input.previews)
    ? input.previews.flatMap((item) => {
      if (!item || typeof item !== "object") return [];
      const preview = item as Record<string, unknown>;
      const file = String(preview.file || "").replace(/\\/g, "/");
      if (!file || file.includes("..") || file.startsWith("/")) return [];
      return [{
        role: String(preview.role || "cover"),
        file,
        label: String(preview.label || preview.role || "预览")
      }];
    })
    : [];
  return {
    id,
    pack: String(input.pack || "").trim(),
    packLabel: String(input.packLabel || input.pack || "").trim(),
    slug: String(input.slug || "").trim(),
    name: String(input.name || id).trim(),
    mood: String(input.mood || "").trim(),
    audience: String(input.audience || "").trim(),
    scenario: String(input.scenario || "").trim(),
    canvasThemeId: canvasThemeForTemplate({ canvasThemeId: String(input.canvasThemeId || "") as never }),
    skillHint: String(input.skillHint || "").trim(),
    surface: String(input.surface || "#F8FAFC"),
    ink: String(input.ink || "#111111"),
    accent: String(input.accent || "#2563EB"),
    previews,
    promptFile: String(input.promptFile || "").replace(/\\/g, "/")
  };
}

async function readCatalogFile(root: string): Promise<{ root: string; catalog: PptSkillHubCatalog } | null> {
  try {
    const raw = JSON.parse(await readFile(join(root, "catalog.json"), "utf8")) as Record<string, unknown>;
    const templates = Array.isArray(raw.templates)
      ? raw.templates.map(normalizeTemplate).filter((item): item is PptSkillHubTemplate => Boolean(item))
      : [];
    if (!templates.length) return null;
    return {
      root,
      catalog: {
        version: Number(raw.version) || 1,
        skillhub: String(raw.skillhub || PPT_SKILLHUB_GALLERY_SLUG),
        skillName: String(raw.skillName || "ppt-writing-team"),
        templates
      }
    };
  } catch {
    return null;
  }
}

async function catalogExists(root: string) {
  try {
    await access(join(root, "catalog.json"));
    return true;
  } catch {
    return false;
  }
}

async function catalogIsFresh(root: string) {
  try {
    const info = await stat(join(root, "catalog.json"));
    return Date.now() - info.mtimeMs < REMOTE_TTL_MS;
  } catch {
    return false;
  }
}

async function withTimeout<T>(work: Promise<T>, ms: number): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    return await Promise.race([
      work,
      new Promise<T>((_, reject) => {
        timer = setTimeout(() => reject(new Error("SkillHub 模板墙下载超时")), ms);
      })
    ]);
  } finally {
    if (timer) clearTimeout(timer);
  }
}

async function ensureRemoteGalleryRoot(): Promise<string | null> {
  const runtime = getSkillHubDesktopRuntime();
  if (!runtime?.cacheDir) return null;
  let cacheRoot = "";
  try {
    cacheRoot = runtime.cacheDir();
  } catch {
    return null;
  }
  if (!cacheRoot.trim()) return null;
  const dest = join(cacheRoot, PPT_SKILLHUB_GALLERY_SLUG);
  if (await catalogIsFresh(dest)) return dest;
  try {
    const staging = `${dest}.download`;
    await rm(staging, { recursive: true, force: true });
    await mkdir(staging, { recursive: true });
    await withTimeout(
      runtime.client.installAndDownload({ slug: PPT_SKILLHUB_GALLERY_SLUG, destDir: staging }),
      REMOTE_TIMEOUT_MS
    );
    if (!await catalogExists(staging)) {
      throw new Error("SkillHub 模板墙缺少 catalog.json");
    }
    await rm(dest, { recursive: true, force: true });
    await rename(staging, dest);
    return dest;
  } catch (error) {
    const detail = error instanceof Error ? error.message : String(error || "");
    console.warn(`[skillhub] ppt template gallery unavailable: ${detail}`);
    return await catalogExists(dest) ? dest : null;
  }
}

export async function resolvePptSkillHubCatalog(skillRoot?: string) {
  const remoteRoot = await ensureRemoteGalleryRoot();
  for (const root of catalogRoots(skillRoot, remoteRoot || undefined)) {
    const hit = await readCatalogFile(root);
    if (hit) return hit;
  }
  return { root: bundledRoot, catalog: { version: 1, skillhub: PPT_SKILLHUB_GALLERY_SLUG, skillName: "ppt-writing-team", templates: [] } };
}

export async function listPptSkillHubTemplates(skillRoot?: string): Promise<PptSkillHubTemplate[]> {
  const { root, catalog } = await resolvePptSkillHubCatalog(skillRoot);
  return Promise.all(catalog.templates.map(async (template) => {
    const previews = await Promise.all(template.previews.map(async (preview) => {
      try {
        const svg = await readFile(join(root, preview.file), "utf8");
        return { ...preview, dataUrl: svgDataUrl(svg) };
      } catch {
        return preview;
      }
    }));
    let prompt = "";
    if (template.promptFile && !template.promptFile.includes("..")) {
      try {
        prompt = await readFile(join(root, template.promptFile), "utf8");
      } catch {
        prompt = "";
      }
    }
    return { ...template, previews, prompt };
  }));
}

export async function readPptSkillHubTemplate(id: string, skillRoot?: string) {
  const wanted = normalizePptSkillHubTemplateId(id);
  if (!wanted) return null;
  const { root, catalog } = await resolvePptSkillHubCatalog(skillRoot);
  const template = catalog.templates.find((item) => item.id === wanted);
  if (!template) return null;
  let prompt = "";
  if (template.promptFile && !template.promptFile.includes("..")) {
    try {
      prompt = await readFile(join(root, template.promptFile), "utf8");
    } catch {
      prompt = "";
    }
  }
  return { ...template, prompt };
}
