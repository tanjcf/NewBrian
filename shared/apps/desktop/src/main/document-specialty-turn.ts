import type { AutoDecision, AuthorizedModelOption } from "./model-auto-router.ts";
import {
  isDocConvertCapableModel,
  isOcrCapableModel,
  isSpecializedNonChatModel
} from "./model-auto-router.ts";
import {
  defaultDocConvertOcrTypeForModel,
  defaultOcrTypeForModel,
  runDocumentSpecialtyJob,
  type DocumentSpecialtyFile,
  type DocumentSpecialtyKind
} from "./document-specialty-gateway.ts";

export type DocumentSpecialtyAttachment = {
  name?: string;
  path?: string;
  url?: string;
  sourcePath?: string;
};

export function resolveDocumentSpecialtyKind(input: {
  selectedModel?: string;
  availableModels?: AuthorizedModelOption[];
  autoDecision?: AutoDecision;
}): DocumentSpecialtyKind | null {
  const reasons = input.autoDecision?.model.reason_codes ?? [];
  const has = (...needles: string[]) =>
    reasons.some((code) => needles.includes(String(code || "").trim()));
  const channel = String(input.autoDecision?.orchestrator?.primary_channel || "").trim();
  const selected = String(
    input.selectedModel
      || input.autoDecision?.model.selected
      || ""
  ).trim();
  const option = (input.availableModels ?? []).find(
    (item) => String(item.model || "").trim().toLowerCase() === selected.toLowerCase()
  ) ?? {
    model: selected,
    label: selected,
    provider: "",
    capabilities: []
  };

  if (
    has("requires_ocr", "ocr_capable")
    || channel === "ocr"
    || isOcrCapableModel(option)
  ) {
    // Doc-convert models also carry "document"; prefer convert when both match.
    if (isDocConvertCapableModel(option)) return "doc_convert";
    return "ocr";
  }
  if (
    has("requires_doc_convert", "doc_convert_capable")
    || channel === "doc_convert"
    || isDocConvertCapableModel(option)
  ) {
    return "doc_convert";
  }
  return null;
}

export function shouldRunDocumentSpecialtyTurn(input: {
  selectedModel?: string;
  availableModels?: AuthorizedModelOption[];
  autoDecision?: AutoDecision;
}): boolean {
  return resolveDocumentSpecialtyKind(input) != null;
}

/**
 * Prefer any pinned/requested identity that is OCR/doc-convert specialty.
 * Prevents chat fallthrough when `selected` was rewritten but the user still
 * pinned `图片转PPT` / `brain-OCR` / `PDF转Word` on the request.
 */
export function pickDocumentSpecialtyModel(input: {
  inputModel?: string;
  requestedModel?: string;
  selectedModel?: string;
  availableModels?: AuthorizedModelOption[];
  autoDecision?: AutoDecision;
}): { model: string; kind: DocumentSpecialtyKind } | null {
  const candidates = [
    input.inputModel,
    input.requestedModel,
    input.autoDecision?.model?.requested,
    input.selectedModel,
    input.autoDecision?.model?.selected
  ]
    .map((value) => String(value || "").trim())
    .filter(Boolean)
    .filter((value, index, list) => list.indexOf(value) === index)
    .filter((value) => !/^auto$/i.test(value));

  for (const model of candidates) {
    const kind = resolveDocumentSpecialtyKind({
      selectedModel: model,
      availableModels: input.availableModels,
      autoDecision: input.autoDecision
    });
    if (kind) return { model, kind };
  }
  return null;
}

/** Last-line guard: never POST specialty models to /v1/responses as chat. */
export function assertModelAllowsChatCompletions(
  model: string,
  availableModels?: AuthorizedModelOption[]
): void {
  const name = String(model || "").trim();
  if (!name || /^auto$/i.test(name)) return;
  const catalog = availableModels ?? [];
  const option = catalog.find((item) => String(item.model || "").trim().toLowerCase() === name.toLowerCase())
    ?? { model: name, label: name, provider: "", capabilities: [] as string[] };
  const kind = resolveDocumentSpecialtyKind({
    selectedModel: name,
    availableModels: catalog
  });
  if (kind) {
    throw new Error(
      [
        buildDocumentSpecialtyGuidance({ kind, model: name }),
        "（已拦截：专项模型不会再以空 ocrType 打到对话网关。）"
      ].join("\n")
    );
  }
  // Video/music/image-gen/TTS etc. also reject chat+tools; Chinese ids like「MiniMax 视频 H3」must match by name.
  if (isSpecializedNonChatModel(option)) {
    throw new Error(
      [
        `「${name}」是专项能力模型（视频/音乐/生图/TTS 等），不能作为普通对话模型使用。`,
        "请点「新对话」，改选普通对话模型（如 5.6 luna / DeepSeek）后重发；不要对旧失败卡片点「重试并从断点继续」。",
        "视频请用视频场景/Tools；不要把专项模型钉在对话下拉里。"
      ].join("\n")
    );
  }
}

export function pickDocumentSpecialtyAttachment(
  attachments: DocumentSpecialtyAttachment[] | null | undefined,
  kind: DocumentSpecialtyKind
): DocumentSpecialtyAttachment | null {
  const list = attachments ?? [];
  if (!list.length) return null;
  const scored = list.map((item, index) => {
    const basename = String(item.name || item.path || item.sourcePath || item.url || "")
      .split(/[\\/]/u)
      .pop() || "";
    let score = 0;
    if (kind === "ocr") {
      if (/\.(png|jpe?g|webp|gif|bmp)$/i.test(basename)) score += 5;
      if (/^data:image\//i.test(String(item.url || ""))) score += 4;
    } else {
      if (/\.pdf$/i.test(basename)) score += 5;
      if (/\.(png|jpe?g|webp|gif|bmp)$/i.test(basename)) score += 3;
    }
    if (item.path || item.sourcePath) score += 1;
    return { item, score, index };
  });
  scored.sort((a, b) => b.score - a.score || a.index - b.index);
  return scored[0]?.item ?? null;
}

export function buildDocumentSpecialtyGuidance(input: {
  kind: DocumentSpecialtyKind;
  model: string;
}): string {
  if (input.kind === "ocr") {
    return [
      `「${input.model}」是 OCR 专用能力，不能当普通对话模型。`,
      "请在本条消息附上待识别图片（png/jpg/webp 等，单文件 ≤10MB），我会走 `/v1/ocr/recognize`，并默认使用 `ocrType=GENERAL`。",
      "若只是闲聊，请先切回 Auto 或任意对话模型。"
    ].join("\n");
  }
  const ocrType = defaultDocConvertOcrTypeForModel(input.model);
  return [
    `「${input.model}」是文档格式转化专用能力，不能当普通对话模型。`,
    `请在本条消息附上待转化文件（PDF/图片，单文件 ≤10MB），我会走 \`/v1/doc/convert/task\`，并使用 \`ocr_type=${ocrType}\`。`,
    "若只是闲聊，请先切回 Auto 或任意对话模型。"
  ].join("\n");
}

export async function executeDocumentSpecialtyTurn(input: {
  kind: DocumentSpecialtyKind;
  gatewayBaseUrl: string;
  bearerToken: string;
  model: string;
  attachments?: DocumentSpecialtyAttachment[];
  readFileBytes?: (filePath: string) => Promise<Uint8Array>;
  signal?: AbortSignal;
  fetchImpl?: typeof fetch;
  onProgress?: (detail: string) => void;
}): Promise<{ content: string; via: "guidance" | "gateway" }> {
  const attachment = pickDocumentSpecialtyAttachment(input.attachments, input.kind);
  const localPath = String(attachment?.path || attachment?.sourcePath || "").trim();
  const remoteUrl = String(attachment?.url || "").trim();
  const httpUrl = /^https?:\/\//i.test(remoteUrl) ? remoteUrl : "";

  if (!localPath && !(input.kind === "doc_convert" && httpUrl)) {
    return {
      via: "guidance",
      content: buildDocumentSpecialtyGuidance({ kind: input.kind, model: input.model })
    };
  }

  let file: DocumentSpecialtyFile | undefined;
  if (localPath) {
    if (!input.readFileBytes) {
      throw new Error("文档专项任务缺少本地文件读取能力。");
    }
    const bytes = await input.readFileBytes(localPath);
    if (!bytes?.length) {
      throw new Error("附件文件为空，无法提交文档专项任务。");
    }
    file = {
      bytes,
      filename: String(attachment?.name || localPath.split(/[\\/]/u).pop() || "upload.bin"),
      contentType: undefined
    };
  }

  const ocrType = input.kind === "ocr"
    ? defaultOcrTypeForModel(input.model)
    : defaultDocConvertOcrTypeForModel(input.model);

  const result = await runDocumentSpecialtyJob({
    kind: input.kind,
    gatewayBaseUrl: input.gatewayBaseUrl,
    bearerToken: input.bearerToken,
    model: input.model,
    file,
    fileUrl: file ? undefined : httpUrl || undefined,
    ocrType,
    signal: input.signal,
    fetchImpl: input.fetchImpl,
    onProgress: input.onProgress
  });
  return { via: "gateway", content: result.content };
}
