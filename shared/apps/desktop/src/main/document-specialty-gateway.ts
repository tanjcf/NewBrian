/**
 * Client for spring-app SCNet OCR / document-convert APIs.
 * These models must not go through chat/completions — they need multipart + ocrType/ocr_type.
 */

export type DocumentSpecialtyKind = "ocr" | "doc_convert";

export type DocumentSpecialtyFile = {
  bytes: Uint8Array;
  filename: string;
  contentType?: string;
};

export class DocumentSpecialtyHttpError extends Error {
  readonly status: number;
  readonly payload: unknown;

  constructor(status: number, message: string, payload: unknown) {
    super(message);
    this.name = "DocumentSpecialtyHttpError";
    this.status = status;
    this.payload = payload;
  }
}

function resolveBase(gatewayBaseUrl: string) {
  return String(gatewayBaseUrl || "").trim().replace(/\/+$/u, "");
}

function guessContentType(filename: string, fallback = "application/octet-stream") {
  const lower = String(filename || "").toLowerCase();
  if (/\.png$/u.test(lower)) return "image/png";
  if (/\.jpe?g$/u.test(lower)) return "image/jpeg";
  if (/\.webp$/u.test(lower)) return "image/webp";
  if (/\.gif$/u.test(lower)) return "image/gif";
  if (/\.bmp$/u.test(lower)) return "image/bmp";
  if (/\.pdf$/u.test(lower)) return "application/pdf";
  if (/\.docx?$/u.test(lower)) return "application/vnd.openxmlformats-officedocument.wordprocessingml.document";
  if (/\.pptx?$/u.test(lower)) return "application/vnd.openxmlformats-officedocument.presentationml.presentation";
  return fallback;
}

function appendTextField(form: FormData, name: string, value: string | undefined) {
  if (value == null || !String(value).trim()) return;
  form.append(name, String(value));
}

export function defaultOcrTypeForModel(model: string) {
  // Never send model labels like "brain-OCR" as ocrType — upstream requires official enums.
  void model;
  return "GENERAL";
}

export function defaultDocConvertOcrTypeForModel(model: string) {
  const haystack = String(model || "");
  if (/IMAGE[_-]?TO[_-]?PPT|图片转\s*PPT|图转\s*PPT/i.test(haystack)) return "IMAGE_TO_PPT";
  if (/IMAGE[_-]?TO[_-]?WORD|图片转\s*Word|图转\s*Word/i.test(haystack)) return "IMAGE_TO_WORD";
  return "PDF_TO_WORD";
}

export async function recognizeOcrDocument(input: {
  gatewayBaseUrl: string;
  bearerToken: string;
  model?: string;
  ocrType?: string;
  file: DocumentSpecialtyFile;
  signal?: AbortSignal;
  fetchImpl?: typeof fetch;
}): Promise<{ text: string; raw: unknown }> {
  const base = resolveBase(input.gatewayBaseUrl);
  const fetchImpl = input.fetchImpl ?? fetch;
  const ocrType = String(input.ocrType || defaultOcrTypeForModel(String(input.model || ""))).trim() || "GENERAL";
  const form = new FormData();
  const filename = input.file.filename || "upload.bin";
  const type = input.file.contentType || guessContentType(filename, "image/png");
  form.append("file", new Blob([input.file.bytes], { type }), filename);
  form.append("ocrType", ocrType);
  appendTextField(form, "model", input.model);

  const response = await fetchImpl(`${base}/v1/ocr/recognize`, {
    method: "POST",
    headers: { Authorization: `Bearer ${input.bearerToken}` },
    body: form,
    signal: input.signal
  });
  const rawText = await response.text();
  let raw: unknown = rawText;
  try {
    raw = rawText ? JSON.parse(rawText) : {};
  } catch {
    raw = rawText;
  }
  if (!response.ok) {
    throw new DocumentSpecialtyHttpError(
      response.status,
      String(rawText || `HTTP ${response.status}`).slice(0, 800),
      raw
    );
  }
  const text = formatOcrReply(raw, ocrType);
  return { text, raw };
}

export async function submitDocConvertTask(input: {
  gatewayBaseUrl: string;
  bearerToken: string;
  model?: string;
  ocrType?: string;
  file?: DocumentSpecialtyFile;
  fileUrl?: string;
  signal?: AbortSignal;
  fetchImpl?: typeof fetch;
}): Promise<{ taskId: string; raw: unknown }> {
  const base = resolveBase(input.gatewayBaseUrl);
  const fetchImpl = input.fetchImpl ?? fetch;
  const ocrType = String(input.ocrType || defaultDocConvertOcrTypeForModel(String(input.model || ""))).trim() || "PDF_TO_WORD";
  const form = new FormData();
  form.append("ocr_type", ocrType);
  appendTextField(form, "model", input.model);
  if (input.file?.bytes?.length) {
    const filename = input.file.filename || "upload.bin";
    const type = input.file.contentType || guessContentType(filename);
    form.append("file", new Blob([input.file.bytes], { type }), filename);
  } else if (input.fileUrl) {
    form.append("file_url", input.fileUrl);
  } else {
    throw new Error("文档格式转化需要本地文件或公网 file_url。");
  }

  const response = await fetchImpl(`${base}/v1/doc/convert/task`, {
    method: "POST",
    headers: { Authorization: `Bearer ${input.bearerToken}` },
    body: form,
    signal: input.signal
  });
  const rawText = await response.text();
  let raw: unknown = rawText;
  try {
    raw = rawText ? JSON.parse(rawText) : {};
  } catch {
    raw = rawText;
  }
  if (!response.ok) {
    throw new DocumentSpecialtyHttpError(response.status, String(rawText || `HTTP ${response.status}`).slice(0, 800), raw);
  }
  const taskId = extractTaskId(raw);
  if (!taskId) {
    throw new Error("文档格式转化已提交，但未返回 task_id。");
  }
  return { taskId, raw };
}

export async function pollDocConvertResult(input: {
  gatewayBaseUrl: string;
  bearerToken: string;
  taskId: string;
  model?: string;
  signal?: AbortSignal;
  fetchImpl?: typeof fetch;
  pollIntervalMs?: number;
  maxAttempts?: number;
  onProgress?: (detail: string) => void;
}): Promise<{ results: string[]; raw: unknown }> {
  const base = resolveBase(input.gatewayBaseUrl);
  const fetchImpl = input.fetchImpl ?? fetch;
  const interval = Math.max(800, Number(input.pollIntervalMs) || 1_500);
  const maxAttempts = Math.max(1, Number(input.maxAttempts) || 90);

  for (let attempt = 1; attempt <= maxAttempts; attempt += 1) {
    input.onProgress?.(`查询转化结果（${attempt}/${maxAttempts}）…`);
    const response = await fetchImpl(`${base}/v1/ocrdoc/result`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${input.bearerToken}`,
        "Content-Type": "application/json"
      },
      body: JSON.stringify({
        task_ids: [input.taskId],
        ...(input.model ? { model: input.model } : {})
      }),
      signal: input.signal
    });
    const rawText = await response.text();
    let raw: unknown = rawText;
    try {
      raw = rawText ? JSON.parse(rawText) : {};
    } catch {
      raw = rawText;
    }
    if (!response.ok) {
      throw new DocumentSpecialtyHttpError(response.status, String(rawText || `HTTP ${response.status}`).slice(0, 800), raw);
    }
    const status = extractTaskStatus(raw, input.taskId);
    const results = extractResultUrls(raw, input.taskId);
    if (results.length) {
      return { results, raw };
    }
    if (/fail|error|cancel/i.test(status)) {
      throw new Error(`文档格式转化失败：${status || "unknown"}`);
    }
    if (attempt < maxAttempts) {
      await new Promise((resolve) => setTimeout(resolve, interval));
    }
  }
  throw new Error("文档格式转化超时，请稍后在任务结果中重试查询。");
}

export function extractTaskId(payload: unknown): string {
  if (!payload || typeof payload !== "object") return "";
  const record = payload as Record<string, unknown>;
  for (const key of ["task_id", "taskId", "id"]) {
    const value = record[key];
    if (typeof value === "string" && value.trim()) return value.trim();
  }
  const data = record.data;
  if (data && typeof data === "object") {
    const nested = data as Record<string, unknown>;
    for (const key of ["task_id", "taskId", "id"]) {
      const value = nested[key];
      if (typeof value === "string" && value.trim()) return value.trim();
    }
  }
  const taskIds = record.task_ids;
  if (Array.isArray(taskIds) && typeof taskIds[0] === "string") return taskIds[0].trim();
  return "";
}

export function extractTaskStatus(payload: unknown, taskId: string): string {
  if (!payload || typeof payload !== "object") return "";
  const record = payload as Record<string, unknown>;
  const direct = record.task_status ?? record.status;
  if (typeof direct === "string") return direct;
  const list = record.tasks ?? record.data;
  if (Array.isArray(list)) {
    for (const item of list) {
      if (!item || typeof item !== "object") continue;
      const row = item as Record<string, unknown>;
      const id = String(row.task_id ?? row.taskId ?? row.id ?? "");
      if (id && id !== taskId) continue;
      const status = row.task_status ?? row.status;
      if (typeof status === "string") return status;
    }
  }
  return "";
}

export function extractResultUrls(payload: unknown, taskId: string): string[] {
  if (!payload || typeof payload !== "object") return [];
  const record = payload as Record<string, unknown>;
  const collect = (value: unknown): string[] => {
    if (typeof value === "string" && /^https?:\/\//i.test(value.trim())) return [value.trim()];
    if (Array.isArray(value)) {
      return value.flatMap((item) => {
        if (typeof item === "string" && /^https?:\/\//i.test(item.trim())) return [item.trim()];
        if (item && typeof item === "object") {
          const row = item as Record<string, unknown>;
          const url = row.url ?? row.result_url ?? row.download_url;
          if (typeof url === "string" && /^https?:\/\//i.test(url.trim())) return [url.trim()];
        }
        return [];
      });
    }
    return [];
  };
  const top = collect(record.results);
  if (top.length) return top;
  const list = record.tasks ?? record.data;
  if (Array.isArray(list)) {
    for (const item of list) {
      if (!item || typeof item !== "object") continue;
      const row = item as Record<string, unknown>;
      const id = String(row.task_id ?? row.taskId ?? row.id ?? "");
      if (id && id !== taskId) continue;
      const found = collect(row.results);
      if (found.length) return found;
    }
  }
  return [];
}

export function formatOcrReply(payload: unknown, ocrType: string): string {
  if (typeof payload === "string" && payload.trim()) {
    return `OCR 识别完成（ocrType=${ocrType}）：\n\n${payload.trim()}`;
  }
  if (!payload || typeof payload !== "object") {
    return `OCR 识别完成（ocrType=${ocrType}），但未返回可读文本。`;
  }
  const record = payload as Record<string, unknown>;
  const candidates = [
    record.text,
    record.result,
    record.content,
    typeof record.data === "string" ? record.data : undefined
  ];
  for (const item of candidates) {
    if (typeof item === "string" && item.trim()) {
      return `OCR 识别完成（ocrType=${ocrType}）：\n\n${item.trim()}`;
    }
  }
  if (record.data && typeof record.data === "object") {
    const data = record.data as Record<string, unknown>;
    for (const key of ["text", "result", "content", "ocr_text"]) {
      const value = data[key];
      if (typeof value === "string" && value.trim()) {
        return `OCR 识别完成（ocrType=${ocrType}）：\n\n${value.trim()}`;
      }
    }
  }
  return `OCR 识别完成（ocrType=${ocrType}）：\n\n\`\`\`json\n${JSON.stringify(payload, null, 2).slice(0, 6000)}\n\`\`\``;
}

export function formatDocConvertReply(input: {
  ocrType: string;
  results: string[];
  filename?: string;
}): string {
  const lines = [
    `文档格式转化完成（ocr_type=${input.ocrType}）。`,
    input.filename ? `源文件：${input.filename}` : "",
    "下载链接（临时有效）：",
    ...input.results.map((url, index) => `${index + 1}. ${url}`)
  ].filter(Boolean);
  return lines.join("\n");
}

export async function runDocumentSpecialtyJob(input: {
  kind: DocumentSpecialtyKind;
  gatewayBaseUrl: string;
  bearerToken: string;
  model: string;
  file?: DocumentSpecialtyFile;
  fileUrl?: string;
  ocrType?: string;
  signal?: AbortSignal;
  fetchImpl?: typeof fetch;
  onProgress?: (detail: string) => void;
}): Promise<{ content: string }> {
  if (input.kind === "ocr") {
    if (!input.file?.bytes?.length) {
      throw new Error("OCR 需要图片附件（png/jpg/webp 等，≤10MB）。");
    }
    input.onProgress?.("正在调用 OCR 识别…");
    const ocrType = String(input.ocrType || defaultOcrTypeForModel(input.model)).trim() || "GENERAL";
    const result = await recognizeOcrDocument({
      gatewayBaseUrl: input.gatewayBaseUrl,
      bearerToken: input.bearerToken,
      model: input.model,
      ocrType,
      file: input.file,
      signal: input.signal,
      fetchImpl: input.fetchImpl
    });
    return { content: result.text };
  }

  const ocrType = String(input.ocrType || defaultDocConvertOcrTypeForModel(input.model)).trim() || "PDF_TO_WORD";
  input.onProgress?.("正在提交文档格式转化任务…");
  const submitted = await submitDocConvertTask({
    gatewayBaseUrl: input.gatewayBaseUrl,
    bearerToken: input.bearerToken,
    model: input.model,
    ocrType,
    file: input.file,
    fileUrl: input.fileUrl,
    signal: input.signal,
    fetchImpl: input.fetchImpl
  });
  input.onProgress?.(`任务已提交：${submitted.taskId}`);
  const polled = await pollDocConvertResult({
    gatewayBaseUrl: input.gatewayBaseUrl,
    bearerToken: input.bearerToken,
    taskId: submitted.taskId,
    model: input.model,
    signal: input.signal,
    fetchImpl: input.fetchImpl,
    onProgress: input.onProgress
  });
  return {
    content: formatDocConvertReply({
      ocrType,
      results: polled.results,
      filename: input.file?.filename
    })
  };
}
