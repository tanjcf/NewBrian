import assert from "node:assert/strict";
import test from "node:test";
import {
  MODEL_GATEWAY_DESKTOP_AUTH_USER_MESSAGE,
  MODEL_GATEWAY_MODEL_ACCESS_USER_MESSAGE,
  MODEL_GATEWAY_OCR_TYPE_USER_MESSAGE,
  MODEL_GATEWAY_INPUT_TOKEN_LIMIT_USER_MESSAGE,
  MODEL_GATEWAY_EMPTY_ASSISTANT_USER_MESSAGE,
  MODEL_GATEWAY_EMPTY_IMAGE_PROMPT_USER_MESSAGE,
  MODEL_GATEWAY_REASONING_THINKING_COMBO_USER_MESSAGE,
  MODEL_GATEWAY_ASR_PATH_USER_MESSAGE,
  MODEL_GATEWAY_SPEECH_TEXT_REQUIRED_USER_MESSAGE,
  MODEL_GATEWAY_TIMEOUT_USER_MESSAGE,
  MODEL_GATEWAY_TOKENHUB_POSTPAID_USER_MESSAGE,
  SUBSCRIPTION_INACTIVE_USER_MESSAGE,
  SUBSCRIPTION_QUOTA_EXHAUSTED_USER_MESSAGE,
  WALLET_OVERAGE_DISABLED_USER_MESSAGE,
  isModelGatewayDesktopAuthError,
  isModelGatewayEmptyAssistantError,
  isModelGatewayEmptyImagePromptError,
  isModelGatewayModelAccessError,
  isModelGatewayOcrTypeError,
  isModelGatewayInputTokenLimitError,
  isModelGatewayReasoningThinkingComboError,
  isModelGatewayAsrPathError,
  isModelGatewaySpeechTextRequiredError,
  isModelGatewayTimeoutError,
  isModelGatewayTokenhubPostpaidError,
  isSubscriptionInactiveError,
  isUserCancelledModelError,
  mapModelGatewayDesktopAuthUserMessage,
  mapModelGatewayEmptyAssistantUserMessage,
  mapModelGatewayEmptyImagePromptUserMessage,
  mapModelGatewayModelAccessUserMessage,
  mapModelGatewayOcrTypeUserMessage,
  mapModelGatewayInputTokenLimitUserMessage,
  mapModelGatewayReasoningThinkingComboUserMessage,
  mapModelGatewayAsrPathUserMessage,
  mapModelGatewaySpeechTextRequiredUserMessage,
  mapModelGatewayTimeoutUserMessage,
  mapAgentLoopStalledUserMessage,
  mapModelGatewayTokenhubPostpaidUserMessage,
  mapSubscriptionInactiveUserMessage,
  toUserFacingModelFailureMessage
} from "./model-user-facing-error.ts";

test("detects English and Chinese subscription inactive/expired refusals", () => {
  assert.equal(isSubscriptionInactiveError("subscription inactive or expired"), true);
  assert.equal(isSubscriptionInactiveError(new Error("HTTP 403: Subscription inactive or expired")), true);
  assert.equal(isSubscriptionInactiveError("订阅已过期，请续费"), true);
  assert.equal(isSubscriptionInactiveError("gateway failed"), false);
});

test("maps subscription refusals to purchase/admin guidance", () => {
  assert.equal(
    mapSubscriptionInactiveUserMessage("subscription inactive or expired"),
    SUBSCRIPTION_INACTIVE_USER_MESSAGE
  );
  assert.equal(mapSubscriptionInactiveUserMessage("other"), null);
  assert.equal(
    toUserFacingModelFailureMessage("subscription inactive or expired"),
    SUBSCRIPTION_INACTIVE_USER_MESSAGE
  );
  assert.equal(toUserFacingModelFailureMessage("gateway failed"), "gateway failed");
});

test("maps null ocrType chat-on-OCR refusals to specialty guidance", () => {
  const raw =
    "模型网关请求失败（HTTP 400）；Field 'ocrType' cannot be null. (request_id: 4d301a123f6521b2-20261103213733751)；request_id=51866f79-5b26-4c8c-a54e-7190fa85d1c3";
  assert.equal(isModelGatewayOcrTypeError(raw), true);
  assert.equal(mapModelGatewayOcrTypeUserMessage(raw), MODEL_GATEWAY_OCR_TYPE_USER_MESSAGE);
  assert.equal(toUserFacingModelFailureMessage(raw), MODEL_GATEWAY_OCR_TYPE_USER_MESSAGE);
  assert.match(MODEL_GATEWAY_OCR_TYPE_USER_MESSAGE, /DeepSeek|新对话|ocrType|fallback|网关/i);
});

test("maps input token limit refusals (e.g. deepseek-ocr 8192) to switch-model guidance", () => {
  const raw =
    "模型网关请求失败（HTTP 400）；input token limit is 8192；request_id=3cf93f20-cd8a-4fa2-9ca2-e4955525f9d6";
  assert.equal(isModelGatewayInputTokenLimitError(raw), true);
  assert.equal(mapModelGatewayInputTokenLimitUserMessage(raw), MODEL_GATEWAY_INPUT_TOKEN_LIMIT_USER_MESSAGE);
  assert.equal(toUserFacingModelFailureMessage(raw), MODEL_GATEWAY_INPUT_TOKEN_LIMIT_USER_MESSAGE);
  assert.match(MODEL_GATEWAY_INPUT_TOKEN_LIMIT_USER_MESSAGE, /新对话|deepseek-ocr|8192|普通对话/i);
});

test("maps reasoning_effort + thinking.disabled refusals to specialty guidance", () => {
  const raw =
    "模型网关请求失败（HTTP 400）；Invalid combination of reasoning_effort and thinking type: high + disabled Request id: 021793714177951807aee62071c6276565fb8410c8c51791aaa3d；request_id=270b1f57-22d3-496c-8305-b301fb4ad8ea";
  assert.equal(isModelGatewayReasoningThinkingComboError(raw), true);
  assert.equal(
    mapModelGatewayReasoningThinkingComboUserMessage(raw),
    MODEL_GATEWAY_REASONING_THINKING_COMBO_USER_MESSAGE
  );
  assert.equal(toUserFacingModelFailureMessage(raw), MODEL_GATEWAY_REASONING_THINKING_COMBO_USER_MESSAGE);
});

test("maps empty Hunyuan image Prompt/ImageUrl refusals to specialty guidance", () => {
  const raw =
    "模型网关请求失败（HTTP 400）；Input Prompt and ImageUrl is empty.；request_id=8887337c-2405-43d5-9917-454503b70ff8";
  assert.equal(isModelGatewayEmptyImagePromptError(raw), true);
  assert.equal(mapModelGatewayEmptyImagePromptUserMessage(raw), MODEL_GATEWAY_EMPTY_IMAGE_PROMPT_USER_MESSAGE);
  assert.equal(toUserFacingModelFailureMessage(raw), MODEL_GATEWAY_EMPTY_IMAGE_PROMPT_USER_MESSAGE);
});

test("maps MiniMax T2A Text-required refusals to speech specialty guidance", () => {
  const raw =
    "模型网关请求失败（HTTP 400）；Key: 'T2AV2Request.Text' Error:Field validation for 'Text' failed on the 'required' tag；request_id=dab2e748-a1c5-41f1-a52c-aa630daaa54d";
  assert.equal(isModelGatewaySpeechTextRequiredError(raw), true);
  assert.equal(
    mapModelGatewaySpeechTextRequiredUserMessage(raw),
    MODEL_GATEWAY_SPEECH_TEXT_REQUIRED_USER_MESSAGE
  );
  assert.equal(toUserFacingModelFailureMessage(raw), MODEL_GATEWAY_SPEECH_TEXT_REQUIRED_USER_MESSAGE);
  assert.match(MODEL_GATEWAY_SPEECH_TEXT_REQUIRED_USER_MESSAGE, /新对话|speech|普通对话/i);
});

test("maps ASR asrproxy transcriptions shape-unknown to specialty guidance", () => {
  const raw =
    "模型网关请求失败（HTTP 400）；path \"/v1/wand/asrproxy/v1/audio/transcriptions\" shape unknown；request_id=94e49689-82c6-4127-b4c1-e4939da4e88e";
  assert.equal(isModelGatewayAsrPathError(raw), true);
  assert.equal(mapModelGatewayAsrPathUserMessage(raw), MODEL_GATEWAY_ASR_PATH_USER_MESSAGE);
  assert.equal(toUserFacingModelFailureMessage(raw), MODEL_GATEWAY_ASR_PATH_USER_MESSAGE);
  assert.match(MODEL_GATEWAY_ASR_PATH_USER_MESSAGE, /ASR|新对话|Hy-ASR/i);
});

test("maps GPT/global subscription quota 402 before TokenHub copy", () => {
  const exhausted =
    "模型网关请求失败（HTTP 402）；PAYMENT_REQUIRED subscription quota exhausted；request_id=abc";
  const overageOff =
    "模型网关请求失败（HTTP 402）；PAYMENT_REQUIRED wallet overage debit is disabled；request_id=def";
  assert.equal(toUserFacingModelFailureMessage(exhausted), SUBSCRIPTION_QUOTA_EXHAUSTED_USER_MESSAGE);
  assert.equal(toUserFacingModelFailureMessage(overageOff), WALLET_OVERAGE_DISABLED_USER_MESSAGE);
  assert.match(SUBSCRIPTION_QUOTA_EXHAUSTED_USER_MESSAGE, /海外|GPT|钱包|DeepSeek|GLM/);
});

test("maps TokenHub free-trial / postpaid 402 to billing guidance", () => {
  const raw =
    "模型网关请求失败（HTTP 402）；No free trial quota is available for the service and postpaid billing is not enabled, so the service cannot be accessed. Please go to Console > Online Inference Service to enable postpaid billing. See: https://console.cloud.tencent.com/tokenhub/inference；request_id=74920395-adcf-4222-92bd-0c3b1b2e7788";
  assert.equal(isModelGatewayTokenhubPostpaidError(raw), true);
  assert.equal(
    mapModelGatewayTokenhubPostpaidUserMessage(raw),
    MODEL_GATEWAY_TOKENHUB_POSTPAID_USER_MESSAGE
  );
  assert.equal(toUserFacingModelFailureMessage(raw), MODEL_GATEWAY_TOKENHUB_POSTPAID_USER_MESSAGE);
  assert.match(MODEL_GATEWAY_TOKENHUB_POSTPAID_USER_MESSAGE, /TokenHub|后付费|换用/);
});

test("maps empty assistant / no tool-call refusals to specialty guidance", () => {
  const raw = "Model response did not include assistant content or tool calls.";
  assert.equal(isModelGatewayEmptyAssistantError(raw), true);
  assert.equal(mapModelGatewayEmptyAssistantUserMessage(raw), MODEL_GATEWAY_EMPTY_ASSISTANT_USER_MESSAGE);
  assert.equal(toUserFacingModelFailureMessage(raw), MODEL_GATEWAY_EMPTY_ASSISTANT_USER_MESSAGE);
});

test("maps invalid desktop access token 401 to re-login guidance", () => {
  const raw = "模型网关请求失败（HTTP 401）；invalid desktop access token or local api key";
  assert.equal(isModelGatewayDesktopAuthError(raw), true);
  assert.equal(mapModelGatewayDesktopAuthUserMessage(raw), MODEL_GATEWAY_DESKTOP_AUTH_USER_MESSAGE);
  assert.equal(toUserFacingModelFailureMessage(raw), MODEL_GATEWAY_DESKTOP_AUTH_USER_MESSAGE);
  assert.match(MODEL_GATEWAY_DESKTOP_AUTH_USER_MESSAGE, /重新登录/);
  assert.match(MODEL_GATEWAY_DESKTOP_AUTH_USER_MESSAGE, /不要去改/);
});

test("maps model-not-exist / no-access 401 to switch-model guidance", () => {
  const raw =
    "模型网关请求失败（HTTP 401）；The model does not exist or you do not have access to it.；request_id=8700dfd2-78b7-4861-92f1-9c7f54369176";
  assert.equal(isModelGatewayModelAccessError(raw), true);
  assert.equal(isModelGatewayDesktopAuthError(raw), false);
  assert.equal(mapModelGatewayModelAccessUserMessage(raw), MODEL_GATEWAY_MODEL_ACCESS_USER_MESSAGE);
  assert.equal(toUserFacingModelFailureMessage(raw), MODEL_GATEWAY_MODEL_ACCESS_USER_MESSAGE);
  assert.match(MODEL_GATEWAY_MODEL_ACCESS_USER_MESSAGE, /切换/);
});

test("maps HTTP 524/504 gateway wait timeouts to clear non-crash copy", () => {
  assert.equal(isModelGatewayTimeoutError("模型网关请求失败（HTTP 524）"), true);
  assert.equal(isModelGatewayTimeoutError("模型网关请求失败 (HTTP 524)"), true);
  assert.equal(isModelGatewayTimeoutError(new Error("模型网关请求失败（HTTP 504）")), true);
  assert.equal(isModelGatewayTimeoutError("HTTP 524"), true);
  assert.equal(isModelGatewayTimeoutError("error code: 524"), false);
  assert.equal(isModelGatewayTimeoutError("模型网关请求失败（HTTP 500）"), false);
  assert.equal(isModelGatewayTimeoutError("This operation was aborted"), false);
  assert.equal(
    mapModelGatewayTimeoutUserMessage("模型网关请求失败（HTTP 524）"),
    MODEL_GATEWAY_TIMEOUT_USER_MESSAGE
  );
  assert.equal(
    toUserFacingModelFailureMessage("模型网关请求失败（HTTP 524）"),
    MODEL_GATEWAY_TIMEOUT_USER_MESSAGE
  );
  assert.equal(isModelGatewayTimeoutError(MODEL_GATEWAY_TIMEOUT_USER_MESSAGE), true);
  assert.equal(
    isModelGatewayTimeoutError(`请求未能完成：${MODEL_GATEWAY_TIMEOUT_USER_MESSAGE}`),
    true
  );
  assert.match(MODEL_GATEWAY_TIMEOUT_USER_MESSAGE, /超时/);
  assert.match(MODEL_GATEWAY_TIMEOUT_USER_MESSAGE, /视频/);
  assert.doesNotMatch(MODEL_GATEWAY_TIMEOUT_USER_MESSAGE, /异常终止|崩溃/);
});

test("maps agent loop stall to guidance that forbids breakpoint retry", () => {
  const raw = "Agent loop stalled: no tool progress across 4 consecutive steps. Last tool failure: shell.exec: schtasks is blocked";
  const mapped = mapAgentLoopStalledUserMessage(raw);
  assert.match(mapped, /不要点「重试并从断点继续」/);
  assert.match(mapped, /shell\.exec: schtasks is blocked/);
  assert.equal(toUserFacingModelFailureMessage(raw), mapped);
  assert.equal(mapAgentLoopStalledUserMessage("model timeout"), null);
});

test("treats manual stop and abort as a normal cancellation, not a failure", () => {
  assert.equal(isUserCancelledModelError("This operation was aborted"), true);
  assert.equal(isUserCancelledModelError(new Error("AbortError: The user aborted a request.")), true);
  assert.equal(isUserCancelledModelError("Agent loop was cancelled."), true);
  assert.equal(isUserCancelledModelError("User requested cancellation."), true);
  assert.equal(isUserCancelledModelError("当前任务已停止。"), true);
  assert.equal(isUserCancelledModelError("用户已请求停止当前任务"), true);
  assert.equal(isUserCancelledModelError("上一轮请求已被新消息取代或手动停止。请查看最新回复，或重试上一轮。"), true);
  assert.equal(isUserCancelledModelError("无法连接模型服务"), false);
  assert.equal(isUserCancelledModelError("模型请求过于频繁，请稍后再试。"), false);
  assert.equal(isUserCancelledModelError("模型网关请求失败（HTTP 524）"), false);
});
