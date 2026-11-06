import type { ModelConfig } from "@codex-forge/protocol";

export function buildApiEndpoint(baseUrl: string, wireApi: ModelConfig["wireApi"]) {
  const trimmedBaseUrl = baseUrl.replace(/\/+$/, "");
  return wireApi === "responses" ? `${trimmedBaseUrl}/responses` : `${trimmedBaseUrl}/chat/completions`;
}

export function resolveGatewayOrigin(baseUrl: string) {
  const normalized = baseUrl.trim();
  if (!normalized) throw new Error("Model base URL is required.");
  try {
    return new URL(normalized).origin;
  } catch {
    throw new Error(`Invalid model base URL: ${normalized}`);
  }
}

export function resolveGatewayBaseUrl(baseUrl: string) {
  const normalized = baseUrl.trim();
  if (!normalized) throw new Error("Model base URL is required.");
  return normalized.replace(/\/+$/, "");
}

export function shouldRetryModelGatewayResponse(status: number, payload: unknown) {
  if (status === 429 || status === 502 || status === 503 || status === 504) return true;
  return Boolean(record(payload)?.retryable === true);
}

/**
 * Wire payload for user-facing chat / agent-loop model calls.
 * Always requests SSE (`stream: true`) so the UI can paint tokens as they arrive.
 * Non-stream is reserved for connectivity probes, certification runners, and
 * short sidecar health checks (e.g. local vision describe) — not this helper.
 */
/** DeepSeek always-on thinking models reject off / medium / xhigh; wire must be low | high | max. */
export type AlwaysThinkingEffort = "low" | "high" | "max";

/** Sub2API / Codex / ChatGPT Responses + Chat Completions effort set. */
export type OpenAiCodexEffort = "low" | "medium" | "high" | "xhigh";

export function normalizeAlwaysThinkingEffort(effort: string | undefined): AlwaysThinkingEffort {
  const value = String(effort || "").trim().toLowerCase();
  if (value === "low" || value === "minimal") return "low";
  if (value === "high") return "high";
  if (value === "max" || value === "xhigh" || value === "extra_high" || value === "extra-high") return "max";
  if (value === "none" || value === "off" || value === "disabled") return "low";
  // medium / empty / unknown cannot mean "off"; Composer 中 maps to high.
  return "high";
}

export function normalizeOpenAiCodexEffort(effort: string | undefined): OpenAiCodexEffort {
  const value = String(effort || "").trim().toLowerCase();
  if (value === "low" || value === "minimal") return "low";
  if (value === "high") return "high";
  if (value === "xhigh" || value === "max" || value === "extra_high" || value === "extra-high") return "xhigh";
  if (value === "none" || value === "off" || value === "disabled") return "low";
  return "medium";
}

export function isAlwaysThinkingIdentity(input: {
  model?: string;
  provider?: string;
  routedModel?: string;
}) {
  const blob = `${input.provider ?? ""} ${input.model ?? ""} ${input.routedModel ?? ""}`.toLowerCase();
  return /deepseek/.test(blob);
}

/**
 * OpenAI ChatGPT / Codex / Sub2API openai-compatible models.
 * These accept reasoning.effort = low|medium|high|xhigh and reject DeepSeek
 * `thinking: { type }` plus DeepSeek-only `max`.
 */
export function isOpenAiCodexIdentity(input: {
  model?: string;
  provider?: string;
  routedModel?: string;
}) {
  if (isAlwaysThinkingIdentity(input)) return false;
  const blob = `${input.provider ?? ""} ${input.model ?? ""} ${input.routedModel ?? ""}`.toLowerCase();
  if (/qwen|doubao|hunyuan|ernie|kimi|moonshot|minimax|ark/.test(blob)) return false;
  return /openai|chatgpt|sub2api|\bcodex\b|\bgpt-|\bo[1-9](?:-|$|\b)/.test(blob);
}

/** Gateway models that can enter a server-side thinking mode. */
const THINKING_MODEL_IDENTITY = /deepseek|qwen|doubao|ark|kimi|moonshot|minimax|thinking|reasoner/i;
/**
 * Specialty / non-chat identities must not inherit thinking from a vendor prefix
 * (e.g. doubao-seed-character matches /doubao/ but rejects high + thinking.disabled).
 */
const NON_THINKING_SPECIALTY_IDENTITY =
  /seed-character|(?:^|[^a-z0-9\u4e00-\u9fff])character(?:[^a-z0-9\u4e00-\u9fff]|$)|minimax[-_\s]?video|minimax\s*视频|minimax[-_\s]?music|minimax\s*音乐|标注搜索|高级搜索|引擎搜索|夸克搜索|网页阅读|brain[-_]?ocr|deepseek-ocr|图片转|PDF\s*转/i;

export function buildModelRequestPayload(input: {
  wireApi: ModelConfig["wireApi"];
  model: string;
  upstreamMessages: unknown[];
  disableResponseStorage: boolean;
  reasoningEffort: "low" | "medium" | "high" | "xhigh";
  enableThinking?: boolean;
  /**
   * Model cannot disable thinking (DeepSeek V4 / Auto routed there).
   * Force low|high|max and never emit thinking.disabled.
   */
  alwaysThinking?: boolean;
  /** Sub2API / Codex / ChatGPT openai-compatible wire. Keeps medium and xhigh. */
  openAiCodex?: boolean;
  /** When false, omit OpenAI `store` so Tencent MaaS / Hunyuan do not reject the body. */
  includeStore?: boolean;
  /** When false, omit chat `thinking` so flash / non-thinking MaaS models do not 400. */
  includeThinkingField?: boolean;
  tools: unknown[];
}) {
  const identity = { model: input.model };
  // seed-character / OCR / search etc. reject chat thinking wires — never pair
  // reasoning_effort=high with thinking.disabled (Ark 400).
  const specialtyNonThinking = NON_THINKING_SPECIALTY_IDENTITY.test(String(input.model || ""));
  const alwaysThinking = !specialtyNonThinking
    && (input.alwaysThinking === true || isAlwaysThinkingIdentity(identity));
  const openAiCodex = !alwaysThinking && (input.openAiCodex === true || isOpenAiCodexIdentity(identity));
  const effort = alwaysThinking
    ? normalizeAlwaysThinkingEffort(input.reasoningEffort)
    : openAiCodex
      ? normalizeOpenAiCodexEffort(input.reasoningEffort)
      : input.reasoningEffort;
  const enableThinking = !specialtyNonThinking
    && (alwaysThinking || input.enableThinking === true);
  if (input.wireApi === "responses") {
    const includeReasoning = !specialtyNonThinking
      && (alwaysThinking || openAiCodex || input.enableThinking !== false);
    return {
      model: input.model,
      stream: true,
      input: input.upstreamMessages,
      ...(input.includeStore === false ? {} : { store: !input.disableResponseStorage }),
      // Omit reasoning on tool continuations that cannot round-trip opaque traces,
      // unless the upstream model rejects thinking=off or is OpenAI/Codex.
      ...(includeReasoning
        ? { reasoning: { effort, summary: "auto" as const } }
        : {}),
      ...(input.tools.length ? { tools: input.tools } : {})
    };
  }
  // DeepSeek/Kimi chat uses `thinking: { type }`. Sub2API Chat Completions and
  // official OpenAI/Codex only accept `reasoning_effort` (low|medium|high|xhigh).
  const includeThinkingField = !specialtyNonThinking
    && (alwaysThinking || (!openAiCodex && input.includeThinkingField !== false));
  if (openAiCodex) {
    return {
      model: input.model,
      stream: true,
      messages: input.upstreamMessages,
      reasoning_effort: effort,
      ...(input.tools.length ? { tools: input.tools } : {})
    };
  }
  // Never emit reasoning_effort alongside thinking.disabled — upstreams (Ark/Doubao)
  // reject "high + disabled". Thinking off → temperature only; thinking on → effort (+ optional type).
  // Specialty non-thinking: temperature only (no effort, no thinking field).
  return {
    model: input.model,
    stream: true,
    messages: input.upstreamMessages,
    ...(enableThinking
      ? {
          reasoning_effort: effort,
          ...(includeThinkingField ? { thinking: { type: "enabled" as const } } : {})
        }
      : {
          temperature: 0.7,
          ...(includeThinkingField ? { thinking: { type: "disabled" as const } } : {})
        }),
    ...(input.tools.length ? { tools: input.tools } : {})
  };
}

function identityLooksThinkingCapable(blob: string): boolean {
  if (NON_THINKING_SPECIALTY_IDENTITY.test(blob)) return false;
  return THINKING_MODEL_IDENTITY.test(blob);
}

/**
 * Server-side Auto hides the routed model behind the `auto` alias, so checking
 * the requested name alone cannot tell that the gateway will pick a thinking
 * model. Treat the alias as thinking-capable when the model the gateway already
 * reported, or any model Auto may route to, needs the opaque reasoning trace.
 */
export function requiresThinkingWireProtocol(input: {
  provider?: string;
  model?: string;
  routedModel?: string;
  candidateModels?: Array<{ model?: string; provider?: string }>;
}) {
  const model = String(input.model ?? "").trim();
  const routed = String(input.routedModel ?? "").trim();
  if (identityLooksThinkingCapable(`${input.provider ?? ""} ${model}`)) return true;
  if (identityLooksThinkingCapable(routed)) return true;
  if (model.toLowerCase() !== "auto") return false;
  // Auto keeps model=auto on the wire. If spring-app already named a concrete
  // target (hunyuan / flash / DeepSeek), that name decides thinking — scanning
  // the whole catalog would attach `reasoning` to MaaS models that reject it.
  if (routed) return false;
  return (input.candidateModels ?? []).some((candidate) =>
    identityLooksThinkingCapable(`${candidate?.provider ?? ""} ${candidate?.model ?? ""}`));
}

function gatewayRejectionText(payload: unknown, rawText = "") {
  let serialized = "";
  try {
    serialized = payload === null || payload === undefined ? "" : JSON.stringify(payload) ?? "";
  } catch {
    serialized = "";
  }
  return `${rawText} ${serialized}`;
}

/** Tencent MaaS / Hunyuan rejects unknown OpenAI-only fields such as `reasoning` or `store`. */
export function isUnsupportedRequestShapeGatewayRejection(status: number, payload: unknown, rawText = "") {
  if (status !== 400) return false;
  return /rejected by an internal MaaS component|check the request body, required fields, and request format/i.test(
    gatewayRejectionText(payload, rawText)
  );
}

export function isAlwaysThinkingEffortRejection(status: number, payload: unknown, rawText = "") {
  const text = gatewayRejectionText(payload, rawText);
  if (/该模型始终思考|不支持关闭思考|请使用 low[、, ]\s*high 或 max/.test(text)) return true;
  if (/\b1210\b/.test(text) && /思考/.test(text)) return true;
  if (/always.?think|cannot disable thinking|thinking cannot be disabled/i.test(text)) return true;
  return false;
}

export function shouldRetryModelRequestWithoutThinking(status: number, payload: unknown, rawText = "") {
  if (isAlwaysThinkingEffortRejection(status, payload, rawText)) return false;
  return isThinkingContextGatewayRejection(status, payload, rawText)
    || isUnsupportedRequestShapeGatewayRejection(status, payload, rawText);
}

/**
 * Thinking-mode gateways reject a continuation whose history no longer carries
 * the opaque reasoning trace. Detect that specific contract failure so the step
 * can be repeated without thinking instead of failing the user's turn.
 */
export function isThinkingContextGatewayRejection(status: number, payload: unknown, rawText = "") {
  if (status !== 400) return false;
  const text = gatewayRejectionText(payload, rawText);
  return /reasoning_content/i.test(text) && /passed back|thinking mode/i.test(text);
}

/**
 * Thinking-mode providers reject a continuation when an earlier assistant
 * tool-call message has no provider-issued reasoning trace to echo back.
 * Persisted thread history intentionally omits that opaque trace, so callers
 * must fall back to a non-thinking request for that boundary.
 */
export function canContinueThinkingWithMessages(messages: unknown[]) {
  return messages.every((message) => {
    const item = record(message);
    if (item?.role !== "assistant") return true;
    const calls = Array.isArray(item.toolCalls)
      ? item.toolCalls
      : Array.isArray(item.tool_calls)
        ? item.tool_calls
        : [];
    if (!calls.length) return true;
    const reasoning = item.providerReasoningContent ?? item.reasoning_content;
    return typeof reasoning === "string" && reasoning.trim().length > 0;
  });
}

interface EncodedModelMessage {
  role: "system" | "user" | "assistant" | "tool";
  content: unknown;
  toolCallId?: string;
  name?: string;
  reasoningSummary?: string;
  /**
   * Opaque provider-issued thinking trace for the current in-memory tool loop.
   * This is deliberately distinct from the user-visible reasoning summary and
   * must never be persisted with thread history.
   */
  providerReasoningContent?: string;
  toolCalls?: Array<{ id: string; name: string; arguments: string | Record<string, unknown> }>;
}

export function buildUpstreamModelMessages(
  wireApi: ModelConfig["wireApi"],
  systemPrompt: string,
  messages: EncodedModelMessage[]
) {
  const upstreamMessages: any[] = systemPrompt.trim()
    ? [{ role: "system", content: systemPrompt.trim() }]
    : [];
  for (const message of messages) {
    if (wireApi === "responses") {
      if (message.role === "tool") {
        upstreamMessages.push({
          type: "function_call_output",
          call_id: message.toolCallId,
          output: typeof message.content === "string" ? message.content : JSON.stringify(message.content)
        });
        continue;
      }
      const hasText = Boolean(
        message.content && (typeof message.content !== "string" || message.content.trim())
      );
      const reasoning = message.role === "assistant"
        ? String(message.providerReasoningContent || "").trim()
        : "";
      // Thinking-mode vendors (Kimi/DeepSeek via gateway) require the prior
      // assistant reasoning_content to be echoed before function_call items,
      // even when the assistant content was empty and only tools were emitted.
      if (hasText || reasoning) {
        upstreamMessages.push({
          role: message.role,
          content: hasText
            ? message.content
            : (typeof message.content === "string" ? message.content : ""),
          ...(reasoning ? { reasoning_content: reasoning } : {})
        });
      }
      for (const call of message.toolCalls ?? []) {
        upstreamMessages.push({
          type: "function_call",
          call_id: call.id,
          name: call.name,
          arguments: typeof call.arguments === "string" ? call.arguments : JSON.stringify(call.arguments)
        });
      }
      continue;
    }
    if (message.role === "tool") {
      upstreamMessages.push({
        role: "tool", tool_call_id: message.toolCallId, name: message.name, content: message.content
      });
      continue;
    }
    upstreamMessages.push({
      role: message.role,
      content: message.content,
      ...(message.role === "assistant" && message.providerReasoningContent?.trim()
        ? { reasoning_content: message.providerReasoningContent.trim() }
        : {}),
      ...(message.toolCalls?.length ? {
        tool_calls: message.toolCalls.map((call) => ({
          id: call.id,
          type: "function",
          function: {
            name: call.name,
            arguments: typeof call.arguments === "string" ? call.arguments : JSON.stringify(call.arguments)
          }
        }))
      } : {})
    });
  }
  return upstreamMessages;
}

function record(value: unknown): Record<string, unknown> | undefined {
  return value !== null && typeof value === "object" && !Array.isArray(value)
    ? value as Record<string, unknown>
    : undefined;
}

export function extractResponsesText(payload: unknown) {
  const root = record(payload);
  if (typeof root?.output_text === "string" && root.output_text.trim()) return root.output_text.trim();
  const outputs = Array.isArray(root?.output) ? root.output : [];
  const parts: string[] = [];
  for (const output of outputs) {
    const contents = Array.isArray(record(output)?.content) ? record(output)?.content as unknown[] : [];
    for (const item of contents) {
      const text = record(item)?.text;
      if (typeof text === "string" && text.trim()) parts.push(text.trim());
    }
  }
  return parts.join("\n\n").trim();
}

export function extractResponsesTextFromSse(rawText: string) {
  const textParts: string[] = [];
  const completedBodies: unknown[] = [];
  for (const block of rawText.split(/\r?\n\r?\n/)) {
    const dataText = block.split(/\r?\n/).filter((line) => line.startsWith("data:")).map((line) => line.slice(5).trim()).join("\n").trim();
    if (!dataText || dataText === "[DONE]") continue;
    let payload: unknown;
    try { payload = JSON.parse(dataText); } catch { continue; }
    const event = record(payload);
    const type = typeof event?.type === "string" ? event.type : "";
    if (type === "response.output_text.delta" || type === "response.refusal.delta") {
      if (typeof event?.delta === "string") textParts.push(event.delta);
    } else if (type === "response.completed" && event?.response) {
      completedBodies.push(event.response);
    }
  }
  const streamedText = textParts.join("").trim();
  if (streamedText) return streamedText;
  for (const body of completedBodies.reverse()) {
    const completedText = extractResponsesText(body);
    if (completedText) return completedText;
  }
  return "";
}
