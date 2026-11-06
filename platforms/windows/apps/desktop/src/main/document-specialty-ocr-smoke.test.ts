import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import test from "node:test";
import {
  defaultDocConvertOcrTypeForModel,
  defaultOcrTypeForModel,
  recognizeOcrDocument,
  submitDocConvertTask
} from "../../../../../../shared/apps/desktop/src/main/document-specialty-gateway.ts";
import {
  assertModelAllowsChatCompletions,
  executeDocumentSpecialtyTurn,
  pickDocumentSpecialtyModel,
  resolveDocumentSpecialtyKind,
  shouldRunDocumentSpecialtyTurn
} from "../../../../../../shared/apps/desktop/src/main/document-specialty-turn.ts";
import {
  filterComposerMenuModels,
  isComposerMenuSelectableModel,
  isDocConvertCapableModel,
  isSpecializedNonChatModel,
  projectComposerVisibleModelSelection
} from "../../../../../../shared/apps/desktop/src/main/model-auto-router.ts";
import {
  MODEL_GATEWAY_OCR_TYPE_USER_MESSAGE,
  isModelGatewayOcrTypeError,
  mapModelGatewayOcrTypeUserMessage
} from "../../../../../../shared/apps/desktop/src/shared/model-user-facing-error.ts";

export const CASE_ID = "DOCUMENT-SPECIALTY-OCR-SMOKE-001";
export const IMAGE_TO_PPT_CASE_ID = "DOCUMENT-SPECIALTY-IMAGE-TO-PPT-SMOKE-001";
export const COMPOSER_HIDE_SPECIALTY_CASE_ID = "COMPOSER-HIDE-SPECIALTY-MODELS-SMOKE-001";

function readFirstExisting(candidates: string[]) {
  const found = candidates.find((path) => existsSync(path));
  if (!found) throw new Error(`Missing source for ${CASE_ID}: ${candidates.join(" | ")}`);
  return readFileSync(found, "utf8");
}

const here = dirname(fileURLToPath(import.meta.url));
const repoRoot = resolve(here, "../../../../../../");
const chat = readFirstExisting([
  resolve(here, "../../../../../../shared/apps/desktop/src/main/model-chat-service.ts"),
  resolve(here, "./model-chat-service.ts")
]);
const turn = readFirstExisting([
  resolve(here, "../../../../../../shared/apps/desktop/src/main/document-specialty-turn.ts"),
  resolve(here, "./document-specialty-turn.ts")
]);
const gateway = readFirstExisting([
  resolve(here, "../../../../../../shared/apps/desktop/src/main/document-specialty-gateway.ts"),
  resolve(here, "./document-specialty-gateway.ts")
]);
const router = readFirstExisting([
  resolve(here, "../../../../../../shared/apps/desktop/src/main/model-auto-router.ts"),
  resolve(here, "./model-auto-router.ts")
]);
const userFacing = readFirstExisting([
  resolve(here, "../../../../../../shared/apps/desktop/src/shared/model-user-facing-error.ts"),
  resolve(here, "../shared/model-user-facing-error.ts")
]);
const main = readFileSync(new URL("./index.ts", import.meta.url), "utf8");

test(`${CASE_ID} pins OCR/PDF转Word off chat and always sends ocrType`, () => {
  assert.match(router, /isDocConvertCapableModel/);
  assert.match(router, /brain\[-_\]\?ocr/);
  assert.match(gateway, /form\.append\("ocrType", ocrType\)/);
  assert.match(gateway, /defaultOcrTypeForModel/);
  assert.match(gateway, /return "GENERAL"/);
  assert.match(gateway, /IMAGE_TO_WORD/);
  assert.match(gateway, /IMAGE_TO_PPT/);
  assert.match(gateway, /图片转/);
  assert.match(gateway, /\/v1\/ocr\/recognize/);
  assert.match(gateway, /\/v1\/doc\/convert\/task/);
  assert.match(gateway, /ocr_type/);
  assert.match(turn, /不能当普通对话模型/);
  assert.match(turn, /ocrType=GENERAL/);
  assert.match(turn, /assertModelAllowsChatCompletions/);
  assert.match(turn, /pickDocumentSpecialtyModel/);
  assert.match(router, /图片转/);
  assert.match(router, /DOC_CONVERT_MODEL_NAME_RE/);
  assert.match(chat, /runDocumentSpecialty/);
  assert.match(chat, /pickDocumentSpecialtyModel/);
  assert.match(chat, /不走对话接口/);
  assert.match(chat, /Field 'ocrType' cannot be null/);
  assert.match(main, /executeDocumentSpecialtyTurn/);
  assert.match(main, /runDocumentSpecialty:/);
  assert.match(main, /assertModelAllowsChatCompletions/);
  assert.match(main, /projectComposerVisibleModelSelection/);
  assert.match(userFacing, /MODEL_GATEWAY_OCR_TYPE_USER_MESSAGE/);
  assert.ok(existsSync(resolve(repoRoot, "shared/apps/desktop/src/main/document-specialty-gateway.ts")));
});

test(`${COMPOSER_HIDE_SPECIALTY_CASE_ID} keeps OCR/图片转PPT out of the composer model menu`, () => {
  assert.match(router, /filterComposerMenuModels/);
  assert.match(router, /isComposerMenuSelectableModel/);
  assert.match(router, /projectComposerVisibleModelSelection/);
  assert.match(main, /projectComposerVisibleModelSelection/);
  const specialtyIds = readFileSync(
    resolve(repoRoot, "shared/apps/desktop/src/shared/composer-specialty-model-ids.ts"),
    "utf8"
  );
  const settings = readFileSync(
    resolve(repoRoot, "shared/apps/desktop/src/renderer/app/SettingsWorkspace.tsx"),
    "utf8"
  );
  const workspace = readFileSync(
    resolve(repoRoot, "shared/apps/desktop/src/renderer/app/WorkspaceModules.tsx"),
    "utf8"
  );
  assert.match(specialtyIds, /isComposerHiddenModelOption/);
  assert.match(specialtyIds, /filterComposerVisibleModelIds/);
  assert.match(specialtyIds, /COMPOSER_HIDDEN_CAPABILITY_RE/);
  assert.match(specialtyIds, /web\[_-\]\?search/);
  assert.match(settings, /filterComposerVisibleModelIds/);
  assert.match(workspace, /filterComposerVisibleModelIds/);
  assert.equal(isComposerMenuSelectableModel({
    model: "图片转PPT",
    label: "图片转PPT",
    capabilities: ["doc-convert"]
  }), false);
  assert.equal(isComposerMenuSelectableModel({
    model: "zhipu-web-search-a",
    label: "标注搜索",
    capabilities: []
  }), false);
  assert.equal(isComposerMenuSelectableModel({
    model: "zhipu-engine-search",
    label: "引擎搜索",
    capabilities: ["web-search"]
  }), false);
  assert.equal(isComposerMenuSelectableModel({
    model: "brain-OCR",
    capabilities: ["ocr"]
  }), false);
  assert.equal(isComposerMenuSelectableModel({
    model: "GPT-5.6 sol",
    capabilities: ["chat"]
  }), true);
  assert.equal(isComposerMenuSelectableModel({
    model: "MiniMax 视频 H3",
    label: "MiniMax 视频 H3",
    capabilities: []
  }), false);
  assert.equal(isComposerMenuSelectableModel({
    model: "MiniMax 音乐",
    label: "MiniMax 音乐",
    capabilities: []
  }), false);
  assert.equal(isComposerMenuSelectableModel({
    model: "标注搜索",
    label: "标注搜索",
    capabilities: ["web-search"]
  }), false);
  assert.equal(isComposerMenuSelectableModel({
    model: "deepseek-ocr",
    capabilities: []
  }), false);
  const menu = filterComposerMenuModels([
    { model: "GPT-5.6 sol", capabilities: ["chat"] },
    { model: "图片转PPT", capabilities: ["doc-convert"] },
    { model: "deepseek-ocr", capabilities: ["ocr"] },
    { model: "MiniMax 视频 H3", label: "MiniMax 视频 H3", capabilities: [] },
    { model: "MiniMax 音乐", label: "MiniMax 音乐", capabilities: [] },
    { model: "标注搜索", label: "标注搜索", capabilities: ["web-search"] },
    { model: "夸克搜索", label: "夸克搜索", capabilities: [] }
  ]);
  assert.deepEqual(menu.map((item) => item.model), ["GPT-5.6 sol"]);
  const projected = projectComposerVisibleModelSelection({
    availableModels: [
      { model: "GPT-5.6 sol", capabilities: ["chat"] },
      { model: "图片转PPT", capabilities: ["doc-convert"] },
      { model: "MiniMax 视频 H3", label: "MiniMax 视频 H3", capabilities: [] },
      { model: "deepseek-ocr", capabilities: [] }
    ],
    model: "deepseek-ocr"
  });
  assert.equal(projected.model, "auto");
  assert.ok(!projected.menuModels.some((item) => /ocr|图片转|PDF转|视频|音乐|搜索|网页阅读/i.test(item.model)));
});

test(`${COMPOSER_HIDE_SPECIALTY_CASE_ID} does not double-render a CSS-hidden legacy model picker`, () => {
  const workspace = readFileSync(resolve(repoRoot, "shared/apps/desktop/src/renderer/app/WorkspaceModules.tsx"), "utf8");
  assert.match(workspace, /composer-reasoning-menu-fixed/);
  assert.match(workspace, /useMemo\(\(\) => \(\[/);
  assert.equal((workspace.match(/legacy-model-/g) || []).length, 0);
  assert.equal((workspace.match(/composerModelOptions\.map/g) || []).length, 1);
});

test(`${IMAGE_TO_PPT_CASE_ID} never chats 图片转PPT without ocr_type=IMAGE_TO_PPT`, async () => {
  assert.equal(isDocConvertCapableModel({
    model: "图片转PPT",
    label: "图片转PPT",
    provider: "超算互联网",
    capabilities: ["document", "convert", "image", "ppt", "doc-convert", "async"]
  }), true);
  assert.equal(isSpecializedNonChatModel({ model: "图片转PPT", capabilities: ["doc-convert"] }), true);
  assert.equal(defaultDocConvertOcrTypeForModel("图片转PPT"), "IMAGE_TO_PPT");
  assert.equal(defaultOcrTypeForModel("brain-OCR"), "GENERAL");
  assert.notEqual(defaultOcrTypeForModel("brain-OCR"), "brain-OCR");

  assert.equal(resolveDocumentSpecialtyKind({ selectedModel: "图片转PPT" }), "doc_convert");
  assert.equal(shouldRunDocumentSpecialtyTurn({ selectedModel: "图片转PPT" }), true);
  assert.deepEqual(
    pickDocumentSpecialtyModel({
      inputModel: "图片转PPT",
      selectedModel: "deepseek-v4-flash",
      requestedModel: "auto"
    }),
    { model: "图片转PPT", kind: "doc_convert" }
  );

  assert.throws(
    () => assertModelAllowsChatCompletions("图片转PPT"),
    /文档格式转化专用能力|ocr_type=IMAGE_TO_PPT|已拦截/
  );
  assert.throws(
    () => assertModelAllowsChatCompletions("brain-OCR"),
    /OCR 专用能力|ocrType=GENERAL|已拦截/
  );

  const ocrCalls: Array<{ url: string; body: FormData }> = [];
  await recognizeOcrDocument({
    gatewayBaseUrl: "https://gateway.example",
    bearerToken: "token",
    model: "brain-OCR",
    file: { bytes: new Uint8Array([1, 2, 3]), filename: "a.png", contentType: "image/png" },
    fetchImpl: (async (url: string, init?: RequestInit) => {
      ocrCalls.push({ url: String(url), body: init?.body as FormData });
      return new Response(JSON.stringify({ text: "ok" }), { status: 200 });
    }) as typeof fetch
  });
  assert.equal(ocrCalls[0]?.url, "https://gateway.example/v1/ocr/recognize");
  assert.equal(ocrCalls[0]?.body.get("ocrType"), "GENERAL");
  assert.notEqual(ocrCalls[0]?.body.get("ocrType"), null);
  assert.notEqual(String(ocrCalls[0]?.body.get("ocrType") || "").trim(), "");

  const convertCalls: Array<{ url: string; body: FormData }> = [];
  await submitDocConvertTask({
    gatewayBaseUrl: "https://gateway.example",
    bearerToken: "token",
    model: "图片转PPT",
    file: { bytes: new Uint8Array([1, 2, 3]), filename: "slide.png", contentType: "image/png" },
    fetchImpl: (async (url: string, init?: RequestInit) => {
      convertCalls.push({ url: String(url), body: init?.body as FormData });
      return new Response(JSON.stringify({ task_id: "task-1" }), { status: 200 });
    }) as typeof fetch
  });
  assert.equal(convertCalls[0]?.url, "https://gateway.example/v1/doc/convert/task");
  assert.equal(convertCalls[0]?.body.get("ocr_type"), "IMAGE_TO_PPT");
  assert.notEqual(convertCalls[0]?.body.get("ocr_type"), null);

  const guided = await executeDocumentSpecialtyTurn({
    kind: "doc_convert",
    gatewayBaseUrl: "https://gateway.example",
    bearerToken: "token",
    model: "图片转PPT",
    attachments: [],
    fetchImpl: (async () => {
      throw new Error("specialty turn must not hit the network without an attachment");
    }) as typeof fetch
  });
  assert.equal(guided.via, "guidance");
  assert.match(guided.content, /ocr_type=IMAGE_TO_PPT/);
  assert.match(guided.content, /\/v1\/doc\/convert\/task/);
  assert.doesNotMatch(guided.content, /\/v1\/responses/);

  const rawOcrTypeError =
    "模型网关请求失败（HTTP 400）；Field 'ocrType' cannot be null. (request_id: 4d301a123f6521b2-20261103213733751)；request_id=51866f79-5b26-4c8c-a54e-7190fa85d1c3";
  assert.equal(isModelGatewayOcrTypeError(rawOcrTypeError), true);
  assert.equal(mapModelGatewayOcrTypeUserMessage(rawOcrTypeError), MODEL_GATEWAY_OCR_TYPE_USER_MESSAGE);
  assert.match(MODEL_GATEWAY_OCR_TYPE_USER_MESSAGE, /DeepSeek|新对话|ocrType|fallback|网关/i);
});
