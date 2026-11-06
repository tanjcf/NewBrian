import assert from "node:assert/strict";
import test from "node:test";
import {
  defaultDocConvertOcrTypeForModel,
  defaultOcrTypeForModel,
  formatDocConvertReply,
  formatOcrReply,
  recognizeOcrDocument,
  submitDocConvertTask
} from "./document-specialty-gateway.ts";
import {
  assertModelAllowsChatCompletions,
  buildDocumentSpecialtyGuidance,
  executeDocumentSpecialtyTurn,
  pickDocumentSpecialtyAttachment,
  pickDocumentSpecialtyModel,
  resolveDocumentSpecialtyKind,
  shouldRunDocumentSpecialtyTurn
} from "./document-specialty-turn.ts";
import {
  isDocConvertCapableModel,
  isOcrCapableModel,
  isSpecializedNonChatModel
} from "./model-auto-router.ts";

test("classifies brain-OCR and PDF/图片转Word/PPT as specialized non-chat models", () => {
  assert.equal(isOcrCapableModel({
    model: "brain-OCR",
    label: "brain-OCR",
    provider: "超算互联网",
    capabilities: ["ocr", "document", "image-to-text"]
  }), true);
  assert.equal(isDocConvertCapableModel({
    model: "PDF转Word",
    label: "PDF转Word",
    provider: "超算互联网",
    capabilities: ["document", "convert", "pdf", "doc-convert", "async"]
  }), true);
  assert.equal(isDocConvertCapableModel({
    model: "图片转Word",
    label: "图片转Word",
    provider: "超算互联网",
    capabilities: ["document", "convert", "image", "doc-convert", "async"]
  }), true);
  assert.equal(isDocConvertCapableModel({
    model: "图片转PPT",
    label: "图片转PPT",
    provider: "超算互联网",
    capabilities: ["document", "convert", "image", "ppt", "doc-convert", "async"]
  }), true);
  assert.equal(isOcrCapableModel({
    model: "图片转Word",
    label: "图片转Word",
    provider: "超算互联网",
    capabilities: ["document", "convert", "image", "doc-convert"]
  }), false);
  assert.equal(isSpecializedNonChatModel({
    model: "图片转Word",
    capabilities: ["doc-convert"]
  }), true);
});

test("defaults ocrType to GENERAL and never uses brain-OCR as ocrType", () => {
  assert.equal(defaultOcrTypeForModel("brain-OCR"), "GENERAL");
  assert.equal(defaultOcrTypeForModel(""), "GENERAL");
  assert.equal(defaultDocConvertOcrTypeForModel("PDF转Word"), "PDF_TO_WORD");
  assert.equal(defaultDocConvertOcrTypeForModel("图片转Word"), "IMAGE_TO_WORD");
  assert.equal(defaultDocConvertOcrTypeForModel("图片转PPT"), "IMAGE_TO_PPT");
  assert.equal(defaultDocConvertOcrTypeForModel("IMAGE_TO_PPT"), "IMAGE_TO_PPT");
});

test("resolves document specialty kind from pinned model catalog", () => {
  const available = [
    {
      model: "brain-OCR",
      label: "brain-OCR",
      provider: "超算互联网",
      capabilities: ["ocr", "document", "image-to-text"]
    },
    {
      model: "PDF转Word",
      label: "PDF转Word",
      provider: "超算互联网",
      capabilities: ["document", "convert", "doc-convert"]
    },
    {
      model: "图片转Word",
      label: "图片转Word",
      provider: "超算互联网",
      capabilities: ["document", "convert", "image", "doc-convert", "async"]
    },
    {
      model: "图片转PPT",
      label: "图片转PPT",
      provider: "超算互联网",
      capabilities: ["document", "convert", "image", "ppt", "doc-convert", "async"]
    },
    {
      model: "deepseek-v4-flash",
      label: "flash",
      provider: "DeepSeek",
      capabilities: ["chat"]
    }
  ];
  assert.equal(resolveDocumentSpecialtyKind({
    selectedModel: "brain-OCR",
    availableModels: available
  }), "ocr");
  assert.equal(resolveDocumentSpecialtyKind({
    selectedModel: "PDF转Word",
    availableModels: available
  }), "doc_convert");
  assert.equal(resolveDocumentSpecialtyKind({
    selectedModel: "图片转Word",
    availableModels: available
  }), "doc_convert");
  assert.equal(resolveDocumentSpecialtyKind({
    selectedModel: "图片转PPT",
    availableModels: available
  }), "doc_convert");
  assert.equal(shouldRunDocumentSpecialtyTurn({
    selectedModel: "deepseek-v4-flash",
    availableModels: available
  }), false);
  assert.deepEqual(
    pickDocumentSpecialtyModel({
      inputModel: "图片转PPT",
      selectedModel: "deepseek-v4-flash",
      availableModels: available
    }),
    { model: "图片转PPT", kind: "doc_convert" }
  );
  assert.throws(
    () => assertModelAllowsChatCompletions("图片转PPT"),
    /ocr_type=IMAGE_TO_PPT|已拦截/
  );
  assert.throws(
    () => assertModelAllowsChatCompletions("MiniMax 视频 H3"),
    /专项能力模型|视频|新对话/
  );
  assert.throws(
    () => assertModelAllowsChatCompletions("deepseek-ocr"),
    /ocrType=GENERAL|已拦截|OCR/
  );
  assert.throws(
    () => assertModelAllowsChatCompletions("标注搜索"),
    /专项能力模型|新对话/
  );
  assert.throws(
    () => assertModelAllowsChatCompletions("doubao-seed-character"),
    /专项能力模型|新对话/
  );
  assert.throws(
    () => assertModelAllowsChatCompletions("hy-image-v3"),
    /专项能力模型|生图|新对话/
  );
  assert.throws(
    () => assertModelAllowsChatCompletions("minimax-video-h3-max"),
    /专项能力模型|视频|新对话/
  );
  assert.throws(
    () => assertModelAllowsChatCompletions("minimax-speech-2.8-hd"),
    /专项能力模型|TTS|语音|新对话/
  );
});

test("guides the user when PDF/图片转Word is pinned without an attachment", async () => {
  const pdf = await executeDocumentSpecialtyTurn({
    kind: "doc_convert",
    gatewayBaseUrl: "https://gateway.example",
    bearerToken: "token",
    model: "PDF转Word",
    attachments: [],
    fetchImpl: async () => {
      throw new Error("should not call gateway without a file");
    }
  });
  assert.equal(pdf.via, "guidance");
  assert.match(pdf.content, /不能当普通对话模型/);
  assert.match(pdf.content, /ocr_type=PDF_TO_WORD/);

  const imageWord = await executeDocumentSpecialtyTurn({
    kind: "doc_convert",
    gatewayBaseUrl: "https://gateway.example",
    bearerToken: "token",
    model: "图片转Word",
    attachments: [],
    fetchImpl: async () => {
      throw new Error("should not call gateway without a file");
    }
  });
  assert.equal(imageWord.via, "guidance");
  assert.match(imageWord.content, /ocr_type=IMAGE_TO_WORD/);
  assert.match(buildDocumentSpecialtyGuidance({ kind: "ocr", model: "brain-OCR" }), /ocrType=GENERAL/);
});

test("OCR recognize posts multipart with non-null ocrType=GENERAL", async () => {
  const calls: Array<{ url: string; body: FormData }> = [];
  const result = await recognizeOcrDocument({
    gatewayBaseUrl: "https://gateway.example/",
    bearerToken: "token",
    model: "brain-OCR",
    file: {
      bytes: new Uint8Array([1, 2, 3]),
      filename: "scan.png",
      contentType: "image/png"
    },
    fetchImpl: async (url, init) => {
      calls.push({ url: String(url), body: init?.body as FormData });
      return new Response(JSON.stringify({ text: "识别结果" }), {
        status: 200,
        headers: { "Content-Type": "application/json" }
      });
    }
  });
  assert.equal(calls.length, 1);
  assert.equal(calls[0].url, "https://gateway.example/v1/ocr/recognize");
  assert.equal(calls[0].body.get("ocrType"), "GENERAL");
  assert.equal(calls[0].body.get("model"), "brain-OCR");
  assert.match(result.text, /识别结果/);
});

test("doc convert submit posts ocr_type=PDF_TO_WORD", async () => {
  const calls: Array<{ url: string; body: FormData }> = [];
  const submitted = await submitDocConvertTask({
    gatewayBaseUrl: "https://gateway.example",
    bearerToken: "token",
    model: "PDF转Word",
    file: {
      bytes: new Uint8Array([9, 9]),
      filename: "a.pdf",
      contentType: "application/pdf"
    },
    fetchImpl: async (url, init) => {
      calls.push({ url: String(url), body: init?.body as FormData });
      return new Response(JSON.stringify({ task_id: "task-1" }), {
        status: 200,
        headers: { "Content-Type": "application/json" }
      });
    }
  });
  assert.equal(submitted.taskId, "task-1");
  assert.equal(calls[0].url, "https://gateway.example/v1/doc/convert/task");
  assert.equal(calls[0].body.get("ocr_type"), "PDF_TO_WORD");
});

test("formats OCR and convert replies for the chat transcript", () => {
  assert.match(formatOcrReply({ text: "hello" }, "GENERAL"), /ocrType=GENERAL/);
  assert.match(formatDocConvertReply({
    ocrType: "PDF_TO_WORD",
    results: ["https://example.com/out.docx"],
    filename: "a.pdf"
  }), /out\.docx/);
  assert.equal(
    pickDocumentSpecialtyAttachment([
      { name: "notes.txt", path: "C:\\a\\notes.txt" },
      { name: "scan.png", path: "C:\\a\\scan.png" }
    ], "ocr")?.name,
    "scan.png"
  );
});
