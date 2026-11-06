/** User-facing copy for subscription / billing gateway refusals. */
export const SUBSCRIPTION_INACTIVE_USER_MESSAGE =
  "当前订阅未激活，或已过期/失效。请重新购买订阅；如果你已购买，请联系管理员检查状态。";

export const WALLET_OVERAGE_DISABLED_USER_MESSAGE =
  "套餐额度已用尽。请在钱包设置中开启「超出额度用钱包余额扣款」，或充值/升级套餐后再试。";

export const WALLET_BALANCE_INSUFFICIENT_USER_MESSAGE =
  "钱包余额不足，请先充值。";

/** GPT / overseas (global) pool or plan quota exhausted — not a model bug. */
export const SUBSCRIPTION_QUOTA_EXHAUSTED_USER_MESSAGE =
  "当前套餐的模型额度已用尽（GPT 等海外模型走独立额度池）。请充值、升级套餐，或在钱包设置中开启「超出额度用钱包余额扣款」后再试；也可先改用 DeepSeek / GLM 等国内模型。";

const SUBSCRIPTION_INACTIVE_RE =
  /subscription\s+inactive\s+or\s+expired|subscription\s+(?:is\s+)?(?:inactive|expired)|订阅(?:未激活|已?过期|已?失效)|套餐(?:未激活|已?过期|已?失效)/i;

const WALLET_OVERAGE_DISABLED_RE =
  /wallet overage debit is disabled|enable wallet overage debit|超额扣款.*未开启|未开启.*钱包.*扣款/i;

const WALLET_BALANCE_INSUFFICIENT_RE =
  /insufficient wallet balance|钱包余额不足/i;

const SUBSCRIPTION_QUOTA_EXHAUSTED_RE =
  /subscription quota exhausted|daily quota exhausted|monthly quota exhausted|额度已用尽|套餐额度|海外(?:模型)?额度/i;

/** True when the gateway/account layer reports an inactive or expired subscription. */
export function isSubscriptionInactiveError(error: unknown) {
  const message = error instanceof Error ? error.message : String(error ?? "");
  return SUBSCRIPTION_INACTIVE_RE.test(message);
}

/**
 * Map known gateway billing refusals to a clear Chinese guidance message.
 * Returns null when the error is not a recognized subscription refusal.
 */
export function mapSubscriptionInactiveUserMessage(error: unknown): string | null {
  return isSubscriptionInactiveError(error) ? SUBSCRIPTION_INACTIVE_USER_MESSAGE : null;
}

export function mapWalletBillingUserMessage(error: unknown): string | null {
  const message = error instanceof Error ? error.message : String(error ?? "");
  if (WALLET_BALANCE_INSUFFICIENT_RE.test(message)) return WALLET_BALANCE_INSUFFICIENT_USER_MESSAGE;
  if (WALLET_OVERAGE_DISABLED_RE.test(message)) return WALLET_OVERAGE_DISABLED_USER_MESSAGE;
  if (SUBSCRIPTION_QUOTA_EXHAUSTED_RE.test(message)) return SUBSCRIPTION_QUOTA_EXHAUSTED_USER_MESSAGE;
  return null;
}

/**
 * TokenHub / Tencent MaaS upstream: free trial exhausted and postpaid not enabled (HTTP 402).
 * Not a local crash — account/billing on the upstream console, or switch to another model.
 */
export const MODEL_GATEWAY_TOKENHUB_POSTPAID_USER_MESSAGE =
  "上游 TokenHub 免费试用额度已用尽，且未开通后付费（HTTP 402）。请换用其他可用对话模型（如 DeepSeek / 5.6 luna），或在腾讯云 TokenHub 控制台开通「在线推理」后付费后再试；不要对旧失败卡片点「重试并从断点继续」。";

const MODEL_GATEWAY_TOKENHUB_POSTPAID_RE =
  /No free trial quota is available|postpaid billing is not enabled|enable postpaid billing|console\.cloud\.tencent\.com\/tokenhub|免费试用额度|未开通后付费|TokenHub.*(?:402|后付费|试用)/i;

export function isModelGatewayTokenhubPostpaidError(error: unknown) {
  const message = error instanceof Error ? error.message : String(error ?? "");
  return MODEL_GATEWAY_TOKENHUB_POSTPAID_RE.test(message);
}

export function mapModelGatewayTokenhubPostpaidUserMessage(error: unknown): string | null {
  return isModelGatewayTokenhubPostpaidError(error)
    ? MODEL_GATEWAY_TOKENHUB_POSTPAID_USER_MESSAGE
    : null;
}

/**
 * Cloudflare/origin gateway wait timeout (524) or upstream gateway timeout (504).
 * Common on long media jobs (video/music); not a local crash and not a manual cancel.
 */
export const MODEL_GATEWAY_TIMEOUT_USER_MESSAGE =
  "模型网关等待上游响应超时（HTTP 超时，常见于视频等长任务）。当前进度已保存，可安全重试；若仍失败，请拆分步骤或稍后重试。";

const MODEL_GATEWAY_TIMEOUT_RE =
  /HTTP\s*(?:504|524)\b|模型网关请求失败\s*[（(]\s*HTTP\s*(?:504|524)\s*[）)]|Auto\s*媒体工具失败[（(]\s*(?:504|524)\s*[）)]|查询 Auto 媒体任务失败[（(]\s*(?:504|524)\s*[）)]|cloudflare.*524|a timeout occurred|gateway.?timeout|连接模型网关超时|模型网关等待上游响应超时|视频\/媒体生成网关等待上游超时|HTTP\s*超时[，,].*长任务/i;

/** True when the gateway/proxy timed out waiting for the upstream model/media job. */
export function isModelGatewayTimeoutError(error: unknown) {
  const message = error instanceof Error ? error.message : String(error ?? "");
  // Must still match after toUserFacingModelFailureMessage / 「请求未能完成：」 wrapping,
  // otherwise the failure card falls back to 「生成异常终止」.
  if (message.includes("模型网关等待上游响应超时")) return true;
  if (message.includes(MODEL_GATEWAY_TIMEOUT_USER_MESSAGE)) return true;
  return MODEL_GATEWAY_TIMEOUT_RE.test(message);
}

export function mapModelGatewayTimeoutUserMessage(error: unknown): string | null {
  return isModelGatewayTimeoutError(error) ? MODEL_GATEWAY_TIMEOUT_USER_MESSAGE : null;
}

/**
 * Desktop login session / gateway access token rejected (HTTP 401).
 * Not a model-config problem; user should re-login.
 */
export const MODEL_GATEWAY_DESKTOP_AUTH_USER_MESSAGE =
  "登录态已失效（桌面访问令牌无效）。请重新登录后再试；不要去改「模型配置」。";

const MODEL_GATEWAY_DESKTOP_AUTH_RE =
  /invalid desktop access token|desktop login session or local api key required|local api key required|AUTH_UNAUTHORIZED|请先登录|登录状态已失效|登录态已失效/i;

/** Upstream says the selected model id is unknown or this account cannot use it. */
export const MODEL_GATEWAY_MODEL_ACCESS_USER_MESSAGE =
  "当前账号无法使用该模型（模型不存在或无访问权限）。请切换其他可用模型，或联系管理员开通。";

const MODEL_GATEWAY_MODEL_ACCESS_RE =
  /model does not exist or you do not have access|you do not have access to (?:the )?model|model[_ ]?not[_ ]?found|模型不存在|无权访问该模型|无访问权限/i;

export function isModelGatewayDesktopAuthError(error: unknown) {
  const message = error instanceof Error ? error.message : String(error ?? "");
  if (MODEL_GATEWAY_MODEL_ACCESS_RE.test(message)) return false;
  return (
    MODEL_GATEWAY_DESKTOP_AUTH_RE.test(message)
    || (/HTTP\s*401\b/i.test(message) && /access token|api key|unauthorized|未授权|鉴权/i.test(message))
  );
}

export function mapModelGatewayDesktopAuthUserMessage(error: unknown): string | null {
  return isModelGatewayDesktopAuthError(error) ? MODEL_GATEWAY_DESKTOP_AUTH_USER_MESSAGE : null;
}

export function isModelGatewayModelAccessError(error: unknown) {
  const message = error instanceof Error ? error.message : String(error ?? "");
  return MODEL_GATEWAY_MODEL_ACCESS_RE.test(message);
}

export function mapModelGatewayModelAccessUserMessage(error: unknown): string | null {
  return isModelGatewayModelAccessError(error) ? MODEL_GATEWAY_MODEL_ACCESS_USER_MESSAGE : null;
}

/**
 * Chat/completions was sent to an OCR/doc-convert upstream that requires multipart ocrType.
 * Happens when a specialty model is used as a normal chat model (or gateway falls chat onto OCR).
 */
export const MODEL_GATEWAY_OCR_TYPE_USER_MESSAGE =
  "请求被网关误路由到 OCR/文档专项接口（缺少 ocrType）。若右下角已是 5.6/DeepSeek，多半是网关 fallback 链里混入了 OCR：请点「忽略」→「新对话」，改选 DeepSeek 后再发；不要点断点重试。若芯片仍是 MiniMax 音乐/Hy-ASR/speech/OCR，先改成 Auto/DeepSeek。";

const MODEL_GATEWAY_OCR_TYPE_RE =
  /Field\s*'ocrType'\s*cannot\s*be\s*null|ocrType\s*cannot\s*be\s*null|ocr_type\s*cannot\s*be\s*null|missing\s*ocrType/i;

export function isModelGatewayOcrTypeError(error: unknown) {
  const message = error instanceof Error ? error.message : String(error ?? "");
  return MODEL_GATEWAY_OCR_TYPE_RE.test(message);
}

export function mapModelGatewayOcrTypeUserMessage(error: unknown): string | null {
  return isModelGatewayOcrTypeError(error) ? MODEL_GATEWAY_OCR_TYPE_USER_MESSAGE : null;
}

/**
 * Ark / Doubao reject reasoning_effort=high with thinking.type=disabled — often when a
 * specialty model (seed-character) was treated as a thinking chat model.
 */
export const MODEL_GATEWAY_REASONING_THINKING_COMBO_USER_MESSAGE =
  "模型拒绝了当前推理参数组合（reasoning_effort=high 与 thinking=disabled 冲突，常见于 doubao-seed-character）。请点「忽略」→「新对话」，改选普通对话模型（Auto / DeepSeek / 5.6 luna），推理用「中」或「低」后重发；不要点断点重试，也不要把 seed-character 当对话模型。";

const MODEL_GATEWAY_REASONING_THINKING_COMBO_RE =
  /Invalid combination of reasoning_effort and thinking type|reasoning_effort.*thinking type|thinking type:\s*high\s*\+\s*disabled|high\s*\+\s*disabled/i;

/**
 * Hunyuan / image-gen specialty was used as chat (or media call with empty prompt + no image).
 */
export const MODEL_GATEWAY_EMPTY_IMAGE_PROMPT_USER_MESSAGE =
  "请求打到了生图专项接口，但没有可用的出图提示词或参考图（Input Prompt and ImageUrl is empty）。请点「忽略」→「新对话」，改选普通对话模型（Auto / DeepSeek / 5.6 luna）后重发；不要点断点重试。若要出图，用 Auto 或右侧媒体 Tools 写「生成一张…」，不要把 hy-image-v3 钉成对话模型。";

const MODEL_GATEWAY_EMPTY_IMAGE_PROMPT_RE =
  /Input Prompt and ImageUrl is empty|Prompt and ImageUrl is empty|prompt.*imageUrl.*empty|image_url.*empty.*prompt/i;

/**
 * Video/image specialty used as chat often returns an empty assistant turn.
 */
export const MODEL_GATEWAY_EMPTY_ASSISTANT_USER_MESSAGE =
  "模型没有产出可见回复（常见于把 minimax-video / hy-image 等专项当成对话模型）。请点「忽略」→「新对话」，改选普通对话模型（Auto / DeepSeek / 5.6 luna）后重发；不要点断点重试。视频请用视频场景/Tools，不要把 minimax-video-h3-max 钉在对话芯片上。";

const MODEL_GATEWAY_EMPTY_ASSISTANT_RE =
  /did not include assistant content or tool calls|没有产出可见回复|Model response did not include assistant|stream timed out before producing output|Model step did not return a response/i;

export function isModelGatewayReasoningThinkingComboError(error: unknown) {
  const message = error instanceof Error ? error.message : String(error ?? "");
  return MODEL_GATEWAY_REASONING_THINKING_COMBO_RE.test(message);
}

export function mapModelGatewayReasoningThinkingComboUserMessage(error: unknown): string | null {
  return isModelGatewayReasoningThinkingComboError(error)
    ? MODEL_GATEWAY_REASONING_THINKING_COMBO_USER_MESSAGE
    : null;
}

export function isModelGatewayEmptyImagePromptError(error: unknown) {
  const message = error instanceof Error ? error.message : String(error ?? "");
  return MODEL_GATEWAY_EMPTY_IMAGE_PROMPT_RE.test(message);
}

export function mapModelGatewayEmptyImagePromptUserMessage(error: unknown): string | null {
  return isModelGatewayEmptyImagePromptError(error)
    ? MODEL_GATEWAY_EMPTY_IMAGE_PROMPT_USER_MESSAGE
    : null;
}

export function isModelGatewayEmptyAssistantError(error: unknown) {
  const message = error instanceof Error ? error.message : String(error ?? "");
  return MODEL_GATEWAY_EMPTY_ASSISTANT_RE.test(message);
}

export function mapModelGatewayEmptyAssistantUserMessage(error: unknown): string | null {
  return isModelGatewayEmptyAssistantError(error)
    ? MODEL_GATEWAY_EMPTY_ASSISTANT_USER_MESSAGE
    : null;
}

/**
 * MiniMax T2A / speech specialty was used as chat (or Auto+skill leaked a speech model id).
 * Gateway requires T2AV2Request.Text; chat messages do not fill it.
 */
export const MODEL_GATEWAY_SPEECH_TEXT_REQUIRED_USER_MESSAGE =
  "请求打到了语音合成专项接口（缺少必填 Text）。请点「忽略」或「新对话」，关闭技能里的 speech/TTS 项，改选普通对话模型（如 Auto / DeepSeek）后重发；不要对旧失败卡片点「重试并从断点继续」。语音请用消息旁朗读/TTS，不要把 minimax-speech 当对话模型或技能。";

const MODEL_GATEWAY_SPEECH_TEXT_REQUIRED_RE =
  /T2AV2Request\.Text|Field validation for ['"]Text['"] failed on the ['"]required['"] tag|Text['"]?\s*failed on the ['"]?required|missing\s*required.*Text.*(?:tts|speech|t2a)|speech.*Text.*required/i;

export function isModelGatewaySpeechTextRequiredError(error: unknown) {
  const message = error instanceof Error ? error.message : String(error ?? "");
  return MODEL_GATEWAY_SPEECH_TEXT_REQUIRED_RE.test(message);
}

export function mapModelGatewaySpeechTextRequiredUserMessage(error: unknown): string | null {
  return isModelGatewaySpeechTextRequiredError(error)
    ? MODEL_GATEWAY_SPEECH_TEXT_REQUIRED_USER_MESSAGE
    : null;
}

/**
 * Chat was routed to TokenHub / wand ASR transcription proxy (Hy-ASR etc.).
 * Chat JSON has no audio multipart shape the ASR path expects.
 */
export const MODEL_GATEWAY_ASR_PATH_USER_MESSAGE =
  "请求打到了语音识别（ASR）专项接口（asrproxy / transcriptions），对话接口形状不匹配。请点「忽略」或「新对话」，关闭技能/模型里的 Hy-ASR / TokenHub ASR，改选普通对话模型（如 Auto / DeepSeek）后重发；不要对旧失败卡片点「重试并从断点继续」。ASR 不能当聊天模型或技能。";

const MODEL_GATEWAY_ASR_PATH_RE =
  /asrproxy|\/v1\/audio\/transcriptions|path\s*[\"']?\/v1\/wand\/asrproxy|transcriptions["']?\s*shape unknown|shape unknown.*(?:asr|transcription)|Hy-ASR/i;

export function isModelGatewayAsrPathError(error: unknown) {
  const message = error instanceof Error ? error.message : String(error ?? "");
  return MODEL_GATEWAY_ASR_PATH_RE.test(message);
}

export function mapModelGatewayAsrPathUserMessage(error: unknown): string | null {
  return isModelGatewayAsrPathError(error) ? MODEL_GATEWAY_ASR_PATH_USER_MESSAGE : null;
}

/**
 * Upstream context window too small for this thread — often deepseek-ocr / specialty pinned as chat.
 */
export const MODEL_GATEWAY_INPUT_TOKEN_LIMIT_USER_MESSAGE =
  "当前模型输入上限过小（常见 8192），长对话/工具上下文装不下。请点「忽略」→「新对话」，改选普通对话模型（Auto / DeepSeek / 5.6 luna），不要选 deepseek-ocr 等 OCR/专项模型；不要对旧失败卡片点「重试并从断点继续」。";

const MODEL_GATEWAY_INPUT_TOKEN_LIMIT_RE =
  /input token limit is \d+|prompt(?:\s+tokens?)?\s*(?:exceed|over|above).{0,24}(?:limit|maximum|max)|context length.{0,24}(?:exceed|over)|最大(?:输入|上下文).{0,12}(?:超|限)|token limit is \d+/i;

export function isModelGatewayInputTokenLimitError(error: unknown) {
  const message = error instanceof Error ? error.message : String(error ?? "");
  return MODEL_GATEWAY_INPUT_TOKEN_LIMIT_RE.test(message);
}

export function mapModelGatewayInputTokenLimitUserMessage(error: unknown): string | null {
  return isModelGatewayInputTokenLimitError(error)
    ? MODEL_GATEWAY_INPUT_TOKEN_LIMIT_USER_MESSAGE
    : null;
}

const AGENT_LOOP_STALLED_RE = /Agent loop stalled:\s*no tool progress across \d+ consecutive steps/i;

/**
 * Tool steps kept failing until the loop stopped. Breakpoint retry repeats the same calls.
 */
export function mapAgentLoopStalledUserMessage(error: unknown): string | null {
  const message = error instanceof Error ? error.message : String(error ?? "");
  if (!AGENT_LOOP_STALLED_RE.test(message)) return null;
  const detail = message.split(/Last tool failure:\s*/i)[1]?.trim();
  const tail = detail
    ? `最近失败：${detail}`
    : "请看本轮工具结果里最后一次失败原因。";
  return `连续多步工具都没有成功，本轮已停止。不要点「重试并从断点继续」，那会再调用同一批失败工具。请改要求，或写明不要再调用刚才失败的工具。${tail}`;
}

/** Prefer a user-facing subscription message when applicable; otherwise return the original text. */
export function toUserFacingModelFailureMessage(error: unknown) {
  const walletMapped = mapWalletBillingUserMessage(error);
  if (walletMapped) return walletMapped;
  const mapped = mapSubscriptionInactiveUserMessage(error);
  if (mapped) return mapped;
  const tokenhubMapped = mapModelGatewayTokenhubPostpaidUserMessage(error);
  if (tokenhubMapped) return tokenhubMapped;
  const ocrTypeMapped = mapModelGatewayOcrTypeUserMessage(error);
  if (ocrTypeMapped) return ocrTypeMapped;
  const inputTokenLimitMapped = mapModelGatewayInputTokenLimitUserMessage(error);
  if (inputTokenLimitMapped) return inputTokenLimitMapped;
  const speechTextMapped = mapModelGatewaySpeechTextRequiredUserMessage(error);
  if (speechTextMapped) return speechTextMapped;
  const asrPathMapped = mapModelGatewayAsrPathUserMessage(error);
  if (asrPathMapped) return asrPathMapped;
  const emptyImageMapped = mapModelGatewayEmptyImagePromptUserMessage(error);
  if (emptyImageMapped) return emptyImageMapped;
  const emptyAssistantMapped = mapModelGatewayEmptyAssistantUserMessage(error);
  if (emptyAssistantMapped) return emptyAssistantMapped;
  const reasoningThinkingMapped = mapModelGatewayReasoningThinkingComboUserMessage(error);
  if (reasoningThinkingMapped) return reasoningThinkingMapped;
  const desktopAuthMapped = mapModelGatewayDesktopAuthUserMessage(error);
  if (desktopAuthMapped) return desktopAuthMapped;
  const modelAccessMapped = mapModelGatewayModelAccessUserMessage(error);
  if (modelAccessMapped) return modelAccessMapped;
  const stalledMapped = mapAgentLoopStalledUserMessage(error);
  if (stalledMapped) return stalledMapped;
  const gatewayTimeoutMapped = mapModelGatewayTimeoutUserMessage(error);
  if (gatewayTimeoutMapped) return gatewayTimeoutMapped;
  return error instanceof Error ? error.message : String(error ?? "");
}

const USER_CANCELLED_MODEL_RE =
  /this operation was aborted|aborterror|model request aborted|agent loop was cancelled|user requested cancellation|cancelled_by_user|the user cancelled the current task|user_stop|当前任务已停止|用户已请求停止|上一轮请求已被新消息取代或手动停止/i;

/** Manual stop or a newer turn replacing the previous request — not an abnormal failure. */
export function isUserCancelledModelError(error: unknown) {
  const message = error instanceof Error ? error.message : String(error ?? "");
  return USER_CANCELLED_MODEL_RE.test(message);
}
