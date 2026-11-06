/**
 * SkillHub desktop catalog: search, pin-install, and download skill packs.
 */
import { inflateRawSync } from "node:zlib";
import { mkdir, writeFile } from "node:fs/promises";
import { dirname, join, resolve, sep } from "node:path";

export interface SkillHubSearchHit {
  score: number;
  slug: string;
  ownerHandle: string;
  displayName: string;
  summary: string;
  version: string;
  kind: "skill" | "expert" | "plugin" | "tool" | string;
  scene: string;
  expertName: string;
  expertDuty: string;
  pluginName: string;
  tools: string[];
}

export interface SkillHubInstallResolution {
  ok: boolean;
  slug: string;
  ownerHandle: string;
  installKind: string;
  archive: { version: string; downloadUrl: string };
}

export interface SkillHubDesktopClientDependencies {
  readOrigin: () => Promise<string>;
  readAccessToken: () => Promise<string>;
  fetchImpl?: typeof fetch;
}

export class SkillHubDesktopError extends Error {
  readonly code: string;
  constructor(code: string, message: string) {
    super(message);
    this.name = "SkillHubDesktopError";
    this.code = code;
  }
}

const SCENE_CATEGORY: Record<string, string> = {
  product: "01-ProductDesign",
  engineering: "02-Engineering",
  game: "03-GameSpatial",
  data: "04-DataAI",
  content: "06-ContentCreative",
  finance: "08-FinanceInvestment",
  research: "12-IndustryConsultant",
  ops: "09-OperationsHR",
  inspect: "09-OperationsHR",
  release: "02-Engineering",
  test: "02-Engineering",
  duty: "09-OperationsHR",
  incident: "09-OperationsHR",
  security: "11-SecurityCompliance",
  ui: "13-UIDesign",
  frontend: "14-Frontend",
  image: "15-Image",
  video: "16-Video",
  audio: "17-Audio",
  motion: "18-Motion",
  slides: "19-Slides",
  docs: "20-Docs",
  viz: "21-DataViz",
  marketing: "22-Marketing",
  automation: "23-Automation",
  integration: "24-Integration",
  a11y: "25-Accessibility",
  landing: "26-Landing",
  dashboard: "27-Dashboard",
  general: "28-General",
  enterprise: "29-Enterprise",
  design_prod: "30-DesignProduction",
  infra: "31-InfraCloud",
  devtools: "32-DevTools",
  ai: "33-AiStyle"
};

const SCENE_WORKSPACES: Record<string, string[]> = {
  product: ["software"],
  engineering: ["software"],
  game: ["game"],
  data: ["data"],
  content: ["document", "video", "music"],
  finance: ["quant", "data"],
  research: ["data", "document"],
  ops: ["software"],
  inspect: ["software"],
  release: ["software"],
  test: ["software"],
  duty: ["software"],
  incident: ["software"],
  security: ["software"],
  ui: ["software"],
  frontend: ["software"],
  image: ["video"],
  video: ["video"],
  audio: ["music"],
  motion: ["video", "software"],
  slides: ["document"],
  docs: ["document"],
  viz: ["data"],
  marketing: ["document"],
  automation: ["software"],
  integration: ["software"],
  a11y: ["software"],
  landing: ["software"],
  dashboard: ["data"],
  general: ["software"],
  enterprise: ["software", "document"],
  design_prod: ["software"],
  infra: ["software"],
  devtools: ["software"],
  ai: ["software"]
};

/** Maps a SkillHub scene onto the Expert Marketplace category id. */
export function skillHubSceneCategory(scene: string): string {
  return SCENE_CATEGORY[String(scene || "").trim()] || "02-Engineering";
}

/** Maps a SkillHub scene onto NewBrain workspace keys. */
export function skillHubSceneWorkspaces(scene: string): string[] {
  return SCENE_WORKSPACES[String(scene || "").trim()] || [];
}

function unwrapData<T>(payload: { code?: number; message?: string; data?: T }, fallback: string): T {
  if (payload?.code && payload.code !== 0) {
    throw new SkillHubDesktopError(`SKILLHUB_${payload.code}`, payload.message || fallback);
  }
  if (payload?.data === undefined || payload.data === null) {
    throw new SkillHubDesktopError("SKILLHUB_EMPTY", fallback);
  }
  return payload.data;
}

/** Calls SkillHub desktop catalog APIs with the sinnauze desktop bearer. */
export class SkillHubDesktopClient {
  private readonly dependencies: SkillHubDesktopClientDependencies;
  private readonly fetchImpl: typeof fetch;

  constructor(dependencies: SkillHubDesktopClientDependencies) {
    this.dependencies = dependencies;
    this.fetchImpl = dependencies.fetchImpl ?? fetch;
  }

  /**
   * Search live SkillHub skills / experts / plugins / tools.
   */
  async search(input: { q?: string; kind?: string; limit?: number } = {}): Promise<SkillHubSearchHit[]> {
    const token = (await this.dependencies.readAccessToken()).trim();
    if (!token) throw new SkillHubDesktopError("SKILLHUB_LOGIN", "需要先登录 sinnauze，才能查询 SkillHub。");
    const origin = (await this.dependencies.readOrigin()).replace(/\/+$/u, "");
    const query = new URLSearchParams();
    if (input.q?.trim()) query.set("q", input.q.trim());
    if (input.kind?.trim()) query.set("kind", input.kind.trim());
    query.set("limit", String(Math.min(2000, Math.max(1, input.limit ?? 2000))));
    const response = await this.fetchImpl(`${origin}/api/desktop/catalog?${query.toString()}`, {
      headers: { Authorization: `Bearer ${token}` }
    });
    await throwIfHttpError(response, "SkillHub 目录暂时不可用");
    const payload = await response.json() as { code?: number; message?: string; data?: SkillHubSearchHit[] };
    return unwrapData(payload, "SkillHub 目录为空");
  }

  /**
   * Pin the live version and download the skill zip onto disk.
   */
  async installAndDownload(input: { slug: string; destDir: string }): Promise<{
    resolution: SkillHubInstallResolution;
    files: string[];
  }> {
    const slug = input.slug.trim();
    const token = (await this.dependencies.readAccessToken()).trim();
    if (!token) throw new SkillHubDesktopError("SKILLHUB_LOGIN", "需要先登录 sinnauze，才能安装 SkillHub 技能。");
    const origin = (await this.dependencies.readOrigin()).replace(/\/+$/u, "");
    const installResponse = await this.fetchImpl(`${origin}/api/desktop/skills/${encodeURIComponent(slug)}/install`, {
      method: "POST",
      headers: { Authorization: `Bearer ${token}` }
    });
    await throwIfHttpError(installResponse, "SkillHub 安装失败");
    const payload = await installResponse.json() as { code?: number; message?: string; data?: SkillHubInstallResolution };
    const resolution = unwrapData(payload, "SkillHub 没有返回安装地址");
    const downloadUrl = resolution.archive?.downloadUrl?.trim()
      || `${origin}/api/desktop/skills/${encodeURIComponent(slug)}/archive`;
    const archiveResponse = await this.fetchImpl(downloadUrl, {
      headers: { Authorization: `Bearer ${token}` }
    });
    await throwIfHttpError(archiveResponse, "SkillHub 技能包下载失败");
    const bytes = Buffer.from(await archiveResponse.arrayBuffer());
    const files = await extractZipToDir(bytes, input.destDir);
    return { resolution, files };
  }
}

async function throwIfHttpError(response: Response, fallback: string): Promise<void> {
  if (response.ok) return;
  let message = fallback;
  try {
    const payload = await response.json() as { message?: string };
    if (payload?.message) message = payload.message;
  } catch {
    // Keep fallback when the body is not JSON.
  }
  throw new SkillHubDesktopError(`SKILLHUB_HTTP_${response.status}`, message);
}

/** Inflate a SkillHub zip into destDir. Rejects entries that would leave destDir. */
export async function extractZipToDir(buffer: Buffer, destDir: string): Promise<string[]> {
  const destRoot = resolve(destDir);
  const files: string[] = [];
  let offset = 0;
  while (offset + 30 <= buffer.length) {
    const signature = buffer.readUInt32LE(offset);
    if (signature === 0x02014b50 || signature === 0x06054b50) break;
    if (signature !== 0x04034b50) break;
    const method = buffer.readUInt16LE(offset + 8);
    const flags = buffer.readUInt16LE(offset + 6);
    if (flags & 0x8) {
      throw new SkillHubDesktopError("SKILLHUB_ZIP", "技能包使用了不支持的 zip 数据描述符。");
    }
    const compressedSize = buffer.readUInt32LE(offset + 18);
    const nameLength = buffer.readUInt16LE(offset + 26);
    const extraLength = buffer.readUInt16LE(offset + 28);
    const nameStart = offset + 30;
    const name = buffer.subarray(nameStart, nameStart + nameLength).toString("utf8");
    const dataStart = nameStart + nameLength + extraLength;
    const dataEnd = dataStart + compressedSize;
    if (dataEnd > buffer.length) {
      throw new SkillHubDesktopError("SKILLHUB_ZIP", "技能包不完整。");
    }
    if (name && !name.endsWith("/")) {
      const target = resolve(destRoot, name);
      const boundary = destRoot.endsWith(sep) ? destRoot : `${destRoot}${sep}`;
      if (target !== destRoot && !target.startsWith(boundary)) {
        throw new SkillHubDesktopError("SKILLHUB_ZIP", "技能包路径不合法。");
      }
      let payload = buffer.subarray(dataStart, dataEnd);
      if (method === 8) payload = inflateRawSync(payload);
      else if (method !== 0) throw new SkillHubDesktopError("SKILLHUB_ZIP", `不支持的压缩方式：${method}`);
      await mkdir(dirname(target), { recursive: true });
      await writeFile(target, payload);
      files.push(name.replace(/\\/g, "/"));
    }
    offset = dataEnd;
  }
  if (!files.length) throw new SkillHubDesktopError("SKILLHUB_ZIP", "技能包是空的。");
  return files;
}

export type SkillHubDesktopRuntime = {
  client: SkillHubDesktopClient;
  cacheDir?: () => string;
};

let skillHubDesktopRuntime: SkillHubDesktopRuntime | null = null;

/** Remember the live SkillHub client and local cache directory for catalog downloads. */
export function configureSkillHubDesktop(runtime: SkillHubDesktopRuntime | null) {
  skillHubDesktopRuntime = runtime;
}

/** Return the configured SkillHub runtime, or null when the desktop has not wired it. */
export function getSkillHubDesktopRuntime(): SkillHubDesktopRuntime | null {
  return skillHubDesktopRuntime;
}

/** Default SkillHub origin; desktop can override with NEWBRAIN_SKILLHUB_URL. */
export function defaultSkillHubOrigin(): string {
  return process.env.NEWBRAIN_SKILLHUB_URL?.trim() || "https://skillhub.sinnauze.cn";
}

/** Join destDir with a relative zip path using the host separator. */
export function skillHubJoin(destDir: string, relative: string): string {
  return join(destDir, ...relative.split("/").filter(Boolean));
}
