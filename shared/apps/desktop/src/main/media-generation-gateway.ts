/**
 * Client for spring-app media generation APIs.
 *
 * Preferred path for image/video/music: Auto tools `/v1/auto/tools/invoke`
 * (`image_generate` / `video_generate` / `music_generate`, server-owned).
 * Legacy specialty paths remain for music/3d and fallback.
 */

import {
  collectSpringCorrelationMismatches,
  formatSpringCorrelationDiagnostics,
  withSpringCorrelationBody,
  withSpringCorrelationHeaders,
  type SpringCorrelationMismatch
} from "./spring-correlation.ts";

export type MediaGenerationKind = "image" | "video" | "music" | "3d";

export type GenerationJobProgress = {
  state?: string;
  done?: boolean;
  percent?: number;
  bytes_generated?: number;
  message?: string;
  poll_attempts?: number;
  updated_at?: string;
};

export type GenerationJobSnapshot = {
  id: string;
  kind?: string;
  provider?: string;
  state: string;
  resultJson?: string;
  errorCode?: string;
  errorMessage?: string;
  progress?: GenerationJobProgress;
};

export type MediaCorrelationIds = {
  workspaceId?: string;
  threadId?: string;
  requestId?: string;
};

type MediaCorrelationHooks = {
  workspaceId?: string;
  threadId?: string;
  requestId?: string;
  onCorrelationMismatch?: (message: string, mismatches: SpringCorrelationMismatch[]) => void;
};

export type CreateMediaGenerationInput = {
  gatewayBaseUrl: string;
  bearerToken: string;
  kind: MediaGenerationKind;
  model: string;
  prompt: string;
  /** Optional first-frame / reference image URL (image-to-video). */
  imageUrl?: string;
  /** Optional last-frame image URL (MiniMax H3 first+last I2V). */
  lastFrameImageUrl?: string;
  idempotencyKey?: string;
  signal?: AbortSignal;
  fetchImpl?: typeof fetch;
} & MediaCorrelationHooks;

export type PollMediaGenerationInput = {
  gatewayBaseUrl: string;
  bearerToken: string;
  kind: MediaGenerationKind;
  jobId: string;
  model?: string;
  signal?: AbortSignal;
  fetchImpl?: typeof fetch;
} & MediaCorrelationHooks;

export type RunMediaGenerationInput = CreateMediaGenerationInput & {
  pollIntervalMs?: number;
  onProgress?: (job: GenerationJobSnapshot) => void;
};

export type AutoMediaToolName = "image_generate" | "video_generate" | "music_generate";

export const DEFAULT_AUTO_MEDIA_POLL_INTERVAL_MS = 1_500;
/** Transient Cloudflare/origin wait timeouts on long video jobs. */
export const MEDIA_GATEWAY_TIMEOUT_RETRY_LIMIT = 2;
export const MEDIA_GATEWAY_TIMEOUT_RETRY_BASE_MS = 3_000;

export class MediaGenerationHttpError extends Error {
  readonly status: number;
  readonly payload: unknown;

  constructor(status: number, message: string, payload: unknown) {
    super(message);
    this.name = "MediaGenerationHttpError";
    this.status = status;
    this.payload = payload;
  }
}

export function isMediaGenerationAuthenticationError(error: unknown): boolean {
  return error instanceof MediaGenerationHttpError
    && (error.status === 401 || error.status === 403);
}

/** Clear Chinese guidance when media/image tools refuse with HTTP 401/403. */
export const MEDIA_GENERATION_AUTH_USER_MESSAGE =
  "媒体生成认证失败（登录态/网关凭证无效）。请重新登录后再试；不要去「模型配置」找混元生图——401 不是缺模型。若刚登录仍失败，请联系管理员检查网关鉴权。";

/** Clear Chinese guidance when spring-app has no authorised image/video/music model (HTTP 404). */
export const MEDIA_GENERATION_MISSING_MODEL_USER_MESSAGE =
  "当前套餐没有可用的媒体生成模型。请管理员在「模型配置」启用对应能力（图片：混元生图 hy-image-v3；视频/音乐：已开通的 TokenHub 模型），并确认套餐已授权该模型。";

/**
 * Cloudflare/origin wait timeout while a long media (especially video) job runs.
 * Must not be mistaken for missing model or login failure.
 */
export const MEDIA_GENERATION_GATEWAY_TIMEOUT_USER_MESSAGE =
  "视频/媒体生成网关等待上游超时（HTTP 524/504，常见于视频大模型长任务）。不是登录失效，也不是缺少视频模型。脚本与分镜进度已保留；请稍后重试本镜，或先用静态字卡占位后再补动态镜头。";

const MEDIA_GENERATION_GATEWAY_TIMEOUT_RE =
  /Auto\s*媒体工具失败[（(]\s*(?:504|524)\s*[）)]|查询 Auto 媒体任务失败[（(]\s*(?:504|524)\s*[）)]|提交.*生成任务失败[（(]\s*(?:504|524)\s*[）)]|HTTP\s*(?:504|524)\b|cloudflare.*524|a timeout occurred|gateway.?timeout|模型网关等待上游响应超时/i;

export function isMediaGenerationGatewayTimeoutError(error: unknown): boolean {
  if (error instanceof MediaGenerationHttpError && (error.status === 504 || error.status === 524)) {
    return true;
  }
  const message = error instanceof Error ? error.message : String(error ?? "");
  return MEDIA_GENERATION_GATEWAY_TIMEOUT_RE.test(message);
}

export function mapMediaGenerationGatewayTimeoutUserMessage(error: unknown): string | null {
  return isMediaGenerationGatewayTimeoutError(error)
    ? MEDIA_GENERATION_GATEWAY_TIMEOUT_USER_MESSAGE
    : null;
}

/**
 * Map media gateway auth refusals to a user-facing Chinese message.
 * Accepts MediaGenerationHttpError or already-stringified tool/output text.
 */
export function mapMediaGenerationAuthUserMessage(error: unknown): string | null {
  if (isMediaGenerationAuthenticationError(error)) return MEDIA_GENERATION_AUTH_USER_MESSAGE;
  const message = error instanceof Error ? error.message : String(error ?? "");
  if (/Auto\s*媒体工具失败[（(]\s*40[13]\s*[）)]|媒体生成需要已登录|HTTP\s*40[13]\b|^\s*Unauthorized\s*$|invalid desktop access token|desktop login session or local api key required/i.test(message)) {
    return MEDIA_GENERATION_AUTH_USER_MESSAGE;
  }
  return null;
}

/**
 * Map “no authorised media model” refusals (typically HTTP 404 from GenerationJobFacade).
 */
export function mapMediaGenerationMissingModelUserMessage(error: unknown): string | null {
  if (error instanceof MediaGenerationHttpError && error.status === 404) {
    const detail = String(
      (error.payload && typeof error.payload === "object" && !Array.isArray(error.payload)
        ? (error.payload as Record<string, unknown>).message
          ?? (error.payload as Record<string, unknown>).detail
          ?? (error.payload as Record<string, unknown>).error
          : null)
        ?? error.message
        ?? ""
    );
    if (/generation model is not available|model .* is not available|not available for this credential or plan|AUTO_MEDIA_TOOL_UNAVAILABLE/i.test(detail)) {
      return MEDIA_GENERATION_MISSING_MODEL_USER_MESSAGE;
    }
  }
  const message = error instanceof Error ? error.message : String(error ?? "");
  if (/Auto\s*媒体工具失败[（(]\s*404\s*[）)].*(?:generation model is not available|model .* is not available|not available for this credential)|套餐没有可用的文生图|没有可用的.*(?:出图|生图|视频|音乐).*模型/i.test(message)) {
    return MEDIA_GENERATION_MISSING_MODEL_USER_MESSAGE;
  }
  return null;
}

export type RunAutoMediaToolInput = {
  gatewayBaseUrl: string;
  bearerToken: string;
  toolName: AutoMediaToolName;
  prompt: string;
  model?: string;
  imageUrl?: string;
  /** Optional last-frame image URL for MiniMax H3 first+last I2V. */
  lastFrameImageUrl?: string;
  style?: string;
  duration?: number;
  /** Output size for image/video tools, e.g. 1920x1080 or 16:9 (forwarded to spring-app). */
  size?: string;
  idempotencyKey?: string;
  wait?: boolean;
  /** Client poll interval when wait=false (OpenClaw-style). */
  pollIntervalMs?: number;
  signal?: AbortSignal;
  fetchImpl?: typeof fetch;
  onProgress?: (job: GenerationJobSnapshot) => void;
} & MediaCorrelationHooks;

function reportCorrelation(
  source: string,
  expected: MediaCorrelationIds,
  payload: unknown,
  onCorrelationMismatch?: MediaCorrelationHooks["onCorrelationMismatch"]
) {
  const mismatches = collectSpringCorrelationMismatches(expected, payload);
  if (!mismatches.length) return;
  const message = formatSpringCorrelationDiagnostics(source, mismatches);
  onCorrelationMismatch?.(message, mismatches);
}

export function toolNameForMediaKind(kind: MediaGenerationKind): AutoMediaToolName | null {
  if (kind === "image") return "image_generate";
  if (kind === "video") return "video_generate";
  if (kind === "music") return "music_generate";
  return null;
}

function resolveBase(baseUrl: string): string {
  const trimmed = baseUrl.trim().replace(/\/+$/, "");
  if (!trimmed) throw new Error("Model base URL is required.");
  // Accept either https://host/v1 or https://host
  return /\/v1$/i.test(trimmed) ? trimmed : `${trimmed}/v1`;
}

function createPath(kind: MediaGenerationKind): string {
  if (kind === "image") return "/images/generations";
  if (kind === "video") return "/videos";
  if (kind === "music") return "/music/generations";
  return "/3d/generations";
}

function queryPath(kind: MediaGenerationKind, jobId: string): string {
  if (kind === "image") return `/images/generations/${encodeURIComponent(jobId)}`;
  if (kind === "video") return `/videos/${encodeURIComponent(jobId)}`;
  if (kind === "music") return `/music/generations/${encodeURIComponent(jobId)}`;
  return `/3d/generations/${encodeURIComponent(jobId)}`;
}

function asRecord(value: unknown): Record<string, unknown> | null {
  return value && typeof value === "object" && !Array.isArray(value)
    ? value as Record<string, unknown>
    : null;
}

function parseProgress(value: unknown): GenerationJobProgress | undefined {
  const record = asRecord(value);
  if (!record) return undefined;
  const progress: GenerationJobProgress = {};
  if (record.state != null) progress.state = String(record.state);
  if (record.done != null) progress.done = Boolean(record.done);
  if (record.percent != null && Number.isFinite(Number(record.percent))) {
    progress.percent = Math.max(0, Math.min(100, Math.round(Number(record.percent))));
  }
  if (record.bytes_generated != null && Number.isFinite(Number(record.bytes_generated))) {
    const bytes = Math.max(0, Math.floor(Number(record.bytes_generated)));
    if (bytes > 0) progress.bytes_generated = bytes;
  }
  if (record.message != null) progress.message = String(record.message).trim();
  if (record.poll_attempts != null && Number.isFinite(Number(record.poll_attempts))) {
    progress.poll_attempts = Math.max(0, Math.floor(Number(record.poll_attempts)));
  }
  if (record.updated_at != null) progress.updated_at = String(record.updated_at);
  return Object.keys(progress).length ? progress : undefined;
}

export function formatGenerationJobProgress(progress: GenerationJobProgress | undefined, state: string): string {
  if (progress?.message) {
    const parts = [progress.message];
    if (progress.percent != null) parts.push(`${progress.percent}%`);
    if (progress.bytes_generated != null) parts.push(formatByteSize(progress.bytes_generated));
    return parts.join(" · ");
  }
  if (progress?.percent != null) {
    return `进度 ${progress.percent}%`;
  }
  return `任务 ${state}`;
}

function formatByteSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  if (bytes < 1024 * 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  return `${(bytes / (1024 * 1024 * 1024)).toFixed(2)} GB`;
}

export function parseGenerationJobSnapshot(payload: unknown): GenerationJobSnapshot {
  const body = asRecord(payload) ?? {};
  const id = String(body.id ?? body.platformJobId ?? body.task_id ?? "").trim();
  if (!id) throw new Error("媒体生成任务未返回任务 ID。");
  return {
    id,
    kind: body.kind == null ? undefined : String(body.kind),
    provider: body.provider == null ? undefined : String(body.provider),
    state: String(body.state ?? body.status ?? "queued").trim() || "queued",
    resultJson: body.resultJson == null && body.result_json == null
      ? undefined
      : String(body.resultJson ?? body.result_json ?? ""),
    errorCode: body.errorCode == null && body.error_code == null
      ? undefined
      : String(body.errorCode ?? body.error_code ?? ""),
    errorMessage: body.errorMessage == null && body.error_message == null
      ? undefined
      : String(body.errorMessage ?? body.error_message ?? ""),
    progress: parseProgress(body.progress)
  };
}

export function isTerminalGenerationState(state: string): boolean {
  return /^(succeeded|success|completed|failed|error|failure|cancelled|canceled)$/i.test(state.trim());
}

export function isSuccessfulGenerationState(state: string): boolean {
  return /^(succeeded|success|completed)$/i.test(state.trim());
}

/** Recursively collect http(s) URLs that look like media assets. */
export function extractMediaUrlsFromResult(resultJson: string | undefined | null): string[] {
  if (!resultJson || !String(resultJson).trim()) return [];
  let parsed: unknown;
  try {
    parsed = JSON.parse(String(resultJson));
  } catch {
    const loose = String(resultJson).match(/https?:\/\/[^\s"'<>]+/g) ?? [];
    return [...new Set(loose)];
  }
  const found: string[] = [];
  const visit = (value: unknown, depth: number) => {
    if (depth > 8 || value == null) return;
    if (typeof value === "string") {
      const text = value.trim();
      if (/^https?:\/\//i.test(text)) found.push(text);
      return;
    }
    if (Array.isArray(value)) {
      for (const item of value) visit(item, depth + 1);
      return;
    }
    const record = asRecord(value);
    if (!record) return;
    for (const [key, child] of Object.entries(record)) {
      if (/url|uri|href|video|audio|file|download|output/i.test(key) || typeof child === "object") {
        visit(child, depth + 1);
      }
    }
  };
  visit(parsed, 0);
  return [...new Set(found)];
}

export function formatMediaGenerationReply(input: {
  kind: MediaGenerationKind;
  model: string;
  job: GenerationJobSnapshot;
}): string {
  const urls = extractMediaUrlsFromResult(input.job.resultJson);
  const kindLabel = input.kind === "image" ? "图片" : input.kind === "video" ? "视频" : input.kind === "music" ? "音乐" : "3D";
  if (!isSuccessfulGenerationState(input.job.state)) {
    const detail = input.job.errorMessage || input.job.errorCode || input.job.state;
    return `${kindLabel}生成失败（模型 ${input.model}）：${detail}`;
  }
  if (!urls.length) {
    return `${kindLabel}生成已完成（模型 ${input.model}，任务 ${input.job.id}），但响应中未找到可下载地址。`;
  }
  const lines = [
    `${kindLabel}已生成完成（模型 \`${input.model}\`）。`,
    "",
    ...urls.map((url, index) => (urls.length === 1 ? url : `${index + 1}. ${url}`))
  ];
  return lines.join("\n");
}

async function readJson(response: Response): Promise<unknown> {
  const text = await response.text();
  if (!text) return null;
  try {
    return JSON.parse(text);
  } catch {
    return { raw_body: text };
  }
}

export async function createMediaGenerationJob(
  input: CreateMediaGenerationInput
): Promise<GenerationJobSnapshot> {
  const base = resolveBase(input.gatewayBaseUrl);
  const fetchImpl = input.fetchImpl ?? fetch;
  const correlation = {
    workspaceId: input.workspaceId,
    threadId: input.threadId,
    requestId: input.requestId
  };
  const body = withSpringCorrelationBody({
    model: input.model,
    prompt: input.prompt
  }, correlation);
  if (input.imageUrl) {
    body.image_url = input.imageUrl;
    body.image = { url: input.imageUrl };
    body.first_frame = input.imageUrl;
  }
  if (input.lastFrameImageUrl) {
    body.last_frame = input.lastFrameImageUrl;
    body.last_frame_image = input.lastFrameImageUrl;
  }
  const headers = withSpringCorrelationHeaders({
    "Content-Type": "application/json",
    Authorization: `Bearer ${input.bearerToken}`,
    Accept: "application/json"
  }, correlation);
  if (input.idempotencyKey) headers["Idempotency-Key"] = input.idempotencyKey;
  let response: Response;
  try {
    response = await fetchImpl(`${base}${createPath(input.kind)}`, {
      method: "POST",
      headers,
      signal: input.signal,
      body: JSON.stringify(body)
    });
  } catch (error) {
    const detail = error instanceof Error ? error.message : String(error);
    throw new Error(`提交${input.kind}生成任务失败：${detail}`);
  }
  const payload = await readJson(response);
  if (!response.ok && response.status !== 202) {
    const record = asRecord(payload);
    const message = String(record?.message ?? record?.error ?? `HTTP ${response.status}`);
    throw new Error(`提交${input.kind}生成任务失败（${response.status}）：${message}`);
  }
  reportCorrelation(`media/${input.kind}/create`, correlation, payload, input.onCorrelationMismatch);
  return parseGenerationJobSnapshot(payload);
}

export async function getMediaGenerationJob(
  input: PollMediaGenerationInput
): Promise<GenerationJobSnapshot> {
  const base = resolveBase(input.gatewayBaseUrl);
  const fetchImpl = input.fetchImpl ?? fetch;
  const correlation = {
    workspaceId: input.workspaceId,
    threadId: input.threadId,
    requestId: input.requestId
  };
  const query = input.model ? `?model=${encodeURIComponent(input.model)}` : "";
  let response: Response;
  try {
    response = await fetchImpl(`${base}${queryPath(input.kind, input.jobId)}${query}`, {
      method: "GET",
      headers: withSpringCorrelationHeaders({
        Authorization: `Bearer ${input.bearerToken}`,
        Accept: "application/json"
      }, correlation),
      signal: input.signal
    });
  } catch (error) {
    const detail = error instanceof Error ? error.message : String(error);
    throw new Error(`查询${input.kind}生成任务失败：${detail}`);
  }
  const payload = await readJson(response);
  if (!response.ok) {
    const record = asRecord(payload);
    const message = String(record?.message ?? record?.error ?? `HTTP ${response.status}`);
    throw new Error(`查询${input.kind}生成任务失败（${response.status}）：${message}`);
  }
  reportCorrelation(`media/${input.kind}/poll`, correlation, payload, input.onCorrelationMismatch);
  return parseGenerationJobSnapshot(payload);
}

function sleep(ms: number, signal?: AbortSignal): Promise<void> {
  return new Promise((resolve, reject) => {
    if (signal?.aborted) {
      reject(signal.reason ?? new Error("aborted"));
      return;
    }
    const timer = setTimeout(resolve, ms);
    signal?.addEventListener("abort", () => {
      clearTimeout(timer);
      reject(signal.reason ?? new Error("aborted"));
    }, { once: true });
  });
}

function isGatewayTimeoutHttpStatus(status: number): boolean {
  return status === 504 || status === 524;
}

async function withGatewayTimeoutRetries<T>(
  label: string,
  signal: AbortSignal | undefined,
  run: () => Promise<T>
): Promise<T> {
  let lastError: unknown;
  for (let attempt = 0; attempt <= MEDIA_GATEWAY_TIMEOUT_RETRY_LIMIT; attempt += 1) {
    try {
      return await run();
    } catch (error) {
      lastError = error;
      const retryable = isMediaGenerationGatewayTimeoutError(error);
      if (!retryable || attempt >= MEDIA_GATEWAY_TIMEOUT_RETRY_LIMIT) throw error;
      const delayMs = MEDIA_GATEWAY_TIMEOUT_RETRY_BASE_MS * (attempt + 1);
      await sleep(delayMs, signal);
    }
  }
  throw lastError instanceof Error ? lastError : new Error(`${label} failed`);
}

/**
 * Query spring-app Auto media tool job snapshot (`/v1/auto/tools/jobs/{id}`).
 */
export async function getAutoMediaToolJob(input: {
  gatewayBaseUrl: string;
  bearerToken: string;
  jobId: string;
  signal?: AbortSignal;
  fetchImpl?: typeof fetch;
} & MediaCorrelationHooks): Promise<{ job: GenerationJobSnapshot; reply: string; tool: string }> {
  const base = resolveBase(input.gatewayBaseUrl);
  const fetchImpl = input.fetchImpl ?? fetch;
  const correlation = {
    workspaceId: input.workspaceId,
    threadId: input.threadId,
    requestId: input.requestId
  };
  const payload = await withGatewayTimeoutRetries(
    "auto/tools/jobs",
    input.signal,
    async () => {
      const next = await fetchImpl(`${base}/auto/tools/jobs/${encodeURIComponent(input.jobId)}`, {
        method: "GET",
        headers: withSpringCorrelationHeaders({
          Authorization: `Bearer ${input.bearerToken}`,
          Accept: "application/json"
        }, correlation),
        signal: input.signal
      });
      const body = await readJson(next);
      if (!next.ok) {
        const record = asRecord(body);
        const message = String(record?.message ?? record?.error ?? `HTTP ${next.status}`);
        if (isGatewayTimeoutHttpStatus(next.status)) {
          throw new MediaGenerationHttpError(
            next.status,
            `查询 Auto 媒体任务失败（${next.status}）：${message}`,
            body
          );
        }
        throw new Error(`查询 Auto 媒体任务失败（${next.status}）：${message}`);
      }
      return body;
    }
  );
  reportCorrelation("auto/tools/jobs", correlation, payload, input.onCorrelationMismatch);
  const record = asRecord(payload) ?? {};
  const job = parseGenerationJobSnapshot({
    id: record.job_id ?? record.id ?? input.jobId,
    kind: record.kind,
    provider: record.provider,
    state: record.state ?? record.status ?? "queued",
    resultJson: record.result_json ?? record.resultJson,
    errorCode: record.error_code ?? record.errorCode,
    errorMessage: record.error ?? record.errorMessage,
    progress: record.progress
  });
  return {
    job,
    tool: String(record.tool || ""),
    reply: String(record.reply || "").trim()
  };
}

/**
 * Invoke spring-app Auto media tool (image_generate / video_generate / music_generate).
 *
 * OpenClaw-style default: submit with {@code wait=false}, return task id, then
 * poll `/auto/tools/jobs/{id}` with progress callbacks. Server still owns keys
 * and provider adapters. Pass {@code wait:true} only when a single blocking
 * HTTP round-trip is explicitly required.
 */
export async function runAutoMediaTool(
  input: RunAutoMediaToolInput
): Promise<{ job: GenerationJobSnapshot; reply: string; tool: string }> {
  const base = resolveBase(input.gatewayBaseUrl);
  const fetchImpl = input.fetchImpl ?? fetch;
  const waitOnServer = input.wait === true;
  const correlation = {
    workspaceId: input.workspaceId,
    threadId: input.threadId,
    requestId: input.requestId
  };
  const argumentsBody: Record<string, unknown> = {
    prompt: input.prompt
  };
  if (input.model) argumentsBody.model = input.model;
  if (input.imageUrl) argumentsBody.image_url = input.imageUrl;
  if (input.lastFrameImageUrl) argumentsBody.last_frame = input.lastFrameImageUrl;
  if (input.style) argumentsBody.style = input.style;
  if (input.duration != null && Number.isFinite(input.duration)) {
    argumentsBody.duration = input.duration;
  }
  if (input.size && String(input.size).trim()) {
    argumentsBody.size = String(input.size).trim();
  }
  const headers = withSpringCorrelationHeaders({
    "Content-Type": "application/json",
    Authorization: `Bearer ${input.bearerToken}`,
    Accept: "application/json"
  }, correlation);
  if (input.idempotencyKey) headers["Idempotency-Key"] = input.idempotencyKey;
  let response: Response;
  let payload: unknown;
  try {
    ({ response, payload } = await withGatewayTimeoutRetries(
      "auto/tools/invoke",
      input.signal,
      async () => {
        let next: Response;
        try {
          next = await fetchImpl(`${base}/auto/tools/invoke`, {
            method: "POST",
            headers,
            signal: input.signal,
            body: JSON.stringify(withSpringCorrelationBody({
              name: input.toolName,
              arguments: argumentsBody,
              idempotency_key: input.idempotencyKey,
              wait: waitOnServer
            }, correlation))
          });
        } catch (error) {
          const detail = error instanceof Error ? error.message : String(error);
          throw new Error(`调用 Auto 媒体工具失败：${detail}`);
        }
        const body = await readJson(next);
        if (!next.ok && next.status !== 202 && isGatewayTimeoutHttpStatus(next.status)) {
          const record = asRecord(body);
          const message = String(record?.message ?? record?.error ?? `HTTP ${next.status}`);
          throw new MediaGenerationHttpError(
            next.status,
            `Auto 媒体工具失败（${next.status}）：${message}`,
            body
          );
        }
        return { response: next, payload: body };
      }
    ));
  } catch (error) {
    if (error instanceof MediaGenerationHttpError) throw error;
    const detail = error instanceof Error ? error.message : String(error);
    throw new Error(`调用 Auto 媒体工具失败：${detail}`);
  }
  if (response.status === 404) {
    // A domain 404 (for example, no authorised video model) must not be
    // mistaken for an old Spring build without Auto tools. Probe the tool
    // catalogue to distinguish those cases before considering legacy routes.
    const routeProbe = await fetchImpl(`${base}/auto/tools`, {
      method: "GET",
      headers: withSpringCorrelationHeaders({
        Authorization: `Bearer ${input.bearerToken}`,
        Accept: "application/json"
      }, correlation),
      signal: input.signal
    }).catch(() => null);
    if (!routeProbe || routeProbe.status === 404) {
      const err = new Error("AUTO_MEDIA_TOOL_UNAVAILABLE");
      (err as Error & { code?: string }).code = "AUTO_MEDIA_TOOL_UNAVAILABLE";
      throw err;
    }
    const record = asRecord(payload);
    const message = String(record?.message ?? record?.detail ?? record?.error ?? "Not Found");
    throw new MediaGenerationHttpError(404, `Auto 媒体工具失败（404）：${message}`, payload);
  }
  if (!response.ok && response.status !== 202) {
    const record = asRecord(payload);
    const message = String(record?.message ?? record?.error ?? `HTTP ${response.status}`);
    throw new MediaGenerationHttpError(
      response.status,
      `Auto 媒体工具失败（${response.status}）：${message}`,
      payload
    );
  }
  reportCorrelation("auto/tools/invoke", correlation, payload, input.onCorrelationMismatch);
  const record = asRecord(payload) ?? {};
  let job = parseGenerationJobSnapshot({
    id: record.job_id ?? record.id,
    kind: record.kind,
    provider: record.provider,
    state: record.state ?? record.status ?? "queued",
    resultJson: record.result_json ?? record.resultJson,
    errorCode: record.error_code ?? record.errorCode,
    errorMessage: record.error ?? record.errorMessage,
    progress: record.progress
  });
  input.onProgress?.(job);
  let reply = String(record.reply || "").trim();
  let tool = String(record.tool || input.toolName);

  // OpenClaw path: client polls while the provider runs (progress stays visible).
  if (!waitOnServer && job.id && !isTerminalGenerationState(job.state)
    && extractMediaUrlsFromResult(job.resultJson).length === 0) {
    const pollIntervalMs = Math.max(1, input.pollIntervalMs ?? DEFAULT_AUTO_MEDIA_POLL_INTERVAL_MS);
    while (!isTerminalGenerationState(job.state)
      && extractMediaUrlsFromResult(job.resultJson).length === 0) {
      await sleep(pollIntervalMs, input.signal);
      const polled = await getAutoMediaToolJob({
        gatewayBaseUrl: input.gatewayBaseUrl,
        bearerToken: input.bearerToken,
        jobId: job.id,
        signal: input.signal,
        fetchImpl,
        workspaceId: input.workspaceId,
        threadId: input.threadId,
        requestId: input.requestId,
        onCorrelationMismatch: input.onCorrelationMismatch
      });
      job = polled.job;
      if (polled.reply) reply = polled.reply;
      if (polled.tool) tool = polled.tool;
      input.onProgress?.(job);
    }
  }

  if (!isTerminalGenerationState(job.state) && extractMediaUrlsFromResult(job.resultJson).length > 0) {
    job = { ...job, state: "SUCCEEDED" };
  }
  if (/failed|cancelled|expired/i.test(job.state)) {
    const detail = reply
      || job.errorMessage
      || job.errorCode
      || `${input.toolName} 失败（${job.state}）`;
    throw new Error(detail);
  }
  return {
    job,
    tool,
    reply: reply || formatMediaGenerationReply({
      kind: input.toolName === "video_generate"
        ? "video"
        : input.toolName === "music_generate"
          ? "music"
          : "image",
      model: input.model || "",
      job
    })
  };
}

/**
 * Submit a media job to spring-app and poll until terminal state.
 */
export async function runMediaGenerationJob(
  input: RunMediaGenerationInput
): Promise<GenerationJobSnapshot> {
  let job = await createMediaGenerationJob(input);
  input.onProgress?.(job);
  // Sync providers (e.g. hy-image-v3) may return the asset on POST; skip poll
  // when we already have a terminal state OR usable media URLs in resultJson.
  if (isTerminalGenerationState(job.state) || extractMediaUrlsFromResult(job.resultJson).length > 0) {
    if (!isTerminalGenerationState(job.state) && extractMediaUrlsFromResult(job.resultJson).length > 0) {
      job = { ...job, state: "SUCCEEDED" };
    }
    return job;
  }

  const pollIntervalMs = Math.max(1_000, input.pollIntervalMs ?? DEFAULT_AUTO_MEDIA_POLL_INTERVAL_MS);
  while (!isTerminalGenerationState(job.state)) {
    await sleep(pollIntervalMs, input.signal);
    job = await getMediaGenerationJob({
      gatewayBaseUrl: input.gatewayBaseUrl,
      bearerToken: input.bearerToken,
      kind: input.kind,
      jobId: job.id,
      model: input.model,
      signal: input.signal,
      fetchImpl: input.fetchImpl,
      workspaceId: input.workspaceId,
      threadId: input.threadId,
      requestId: input.requestId,
      onCorrelationMismatch: input.onCorrelationMismatch
    });
    input.onProgress?.(job);
  }
  return job;
}

export function mediaKindFromOrchestratorChannel(
  channel: string | undefined | null
): MediaGenerationKind | null {
  const value = String(channel || "").trim();
  if (value === "image_gen") return "image";
  if (value === "video_gen") return "video";
  if (value === "music_gen") return "music";
  if (value === "three_d_gen") return "3d";
  return null;
}
