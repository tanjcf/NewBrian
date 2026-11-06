/**
 * VIDEO-GATEWAY-TIMEOUT-SMOKE-001
 * Video/media HTTP 524/504 must surface as upstream wait timeout guidance —
 * never as “missing video model” or login failure. Packaging must pass this.
 */
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import {
  MEDIA_GENERATION_AUTH_USER_MESSAGE,
  MEDIA_GENERATION_GATEWAY_TIMEOUT_USER_MESSAGE,
  MEDIA_GENERATION_MISSING_MODEL_USER_MESSAGE,
  MediaGenerationHttpError,
  isMediaGenerationGatewayTimeoutError,
  mapMediaGenerationAuthUserMessage,
  mapMediaGenerationGatewayTimeoutUserMessage,
  mapMediaGenerationMissingModelUserMessage
} from "./media-generation-gateway.ts";
import {
  isModelGatewayTimeoutError,
  toUserFacingModelFailureMessage
} from "../shared/model-user-facing-error.ts";

export const CASE_ID = "VIDEO-GATEWAY-TIMEOUT-SMOKE-001";

test(`${CASE_ID} maps Auto media HTTP 524/504 to video timeout guidance`, () => {
  const err524 = new MediaGenerationHttpError(
    524,
    "Auto 媒体工具失败（524）：A timeout occurred",
    { error: "A timeout occurred" }
  );
  assert.equal(isMediaGenerationGatewayTimeoutError(err524), true);
  assert.equal(
    mapMediaGenerationGatewayTimeoutUserMessage(err524),
    MEDIA_GENERATION_GATEWAY_TIMEOUT_USER_MESSAGE
  );
  assert.equal(mapMediaGenerationAuthUserMessage(err524), null);
  assert.equal(mapMediaGenerationMissingModelUserMessage(err524), null);

  const err504 = new MediaGenerationHttpError(504, "Auto 媒体工具失败（504）：Gateway Timeout", null);
  assert.equal(mapMediaGenerationGatewayTimeoutUserMessage(err504), MEDIA_GENERATION_GATEWAY_TIMEOUT_USER_MESSAGE);

  assert.equal(
    mapMediaGenerationGatewayTimeoutUserMessage("查询 Auto 媒体任务失败（524）：cloudflare"),
    MEDIA_GENERATION_GATEWAY_TIMEOUT_USER_MESSAGE
  );
});

test(`${CASE_ID} timeout copy forbids confusing auth / missing-model advice`, () => {
  assert.match(MEDIA_GENERATION_GATEWAY_TIMEOUT_USER_MESSAGE, /524\/504|HTTP 524/);
  assert.match(MEDIA_GENERATION_GATEWAY_TIMEOUT_USER_MESSAGE, /不是登录失效/);
  assert.match(MEDIA_GENERATION_GATEWAY_TIMEOUT_USER_MESSAGE, /不是缺少视频模型/);
  assert.match(MEDIA_GENERATION_GATEWAY_TIMEOUT_USER_MESSAGE, /稍后重试|静态字卡/);
  assert.doesNotMatch(MEDIA_GENERATION_GATEWAY_TIMEOUT_USER_MESSAGE, /重新登录|hy-image-v3|模型配置/);
  assert.notEqual(MEDIA_GENERATION_GATEWAY_TIMEOUT_USER_MESSAGE, MEDIA_GENERATION_AUTH_USER_MESSAGE);
  assert.notEqual(MEDIA_GENERATION_GATEWAY_TIMEOUT_USER_MESSAGE, MEDIA_GENERATION_MISSING_MODEL_USER_MESSAGE);
});

test(`${CASE_ID} auto-media catch maps timeout before raw / missing-model fallback`, () => {
  const source = readFileSync(new URL("./auto-media-agent-tools.ts", import.meta.url), "utf8");
  assert.match(source, /mapMediaGenerationGatewayTimeoutUserMessage/);
  const executeStart = source.indexOf("async function executeAutoMediaTool");
  assert.ok(executeStart >= 0);
  const execute = source.slice(executeStart, source.indexOf("export function registerAutoMediaAgentTools"));
  const outerCatchMarker = "const authMapped = mapMediaGenerationAuthUserMessage(error);";
  const outerCatchAt = execute.indexOf(outerCatchMarker);
  assert.ok(outerCatchAt >= 0, "outer executeAutoMediaTool catch must map auth errors");
  const outerCatch = execute.slice(outerCatchAt);
  const timeoutAt = outerCatch.indexOf("mapMediaGenerationGatewayTimeoutUserMessage(error)");
  const missingAt = outerCatch.indexOf("mapMediaGenerationMissingModelUserMessage(error)");
  const rawAt = outerCatch.indexOf("error instanceof Error ? error.message");
  assert.ok(timeoutAt >= 0, "timeout mapper must be wired in executeAutoMediaTool");
  assert.ok(missingAt >= 0 && timeoutAt < missingAt, "timeout mapping must run before missing-model mapping");
  assert.ok(rawAt >= 0 && timeoutAt < rawAt, "timeout mapping must run before raw error fallback");
});

test(`${CASE_ID} gateway client retries transient 524/504 on invoke and poll`, () => {
  const source = readFileSync(new URL("./media-generation-gateway.ts", import.meta.url), "utf8");
  assert.match(source, /withGatewayTimeoutRetries/);
  assert.match(source, /MEDIA_GATEWAY_TIMEOUT_RETRY_LIMIT/);
  assert.match(source, /isGatewayTimeoutHttpStatus/);
  assert.match(source, /auto\/tools\/invoke/);
  assert.match(source, /auto\/tools\/jobs/);
});

test(`${CASE_ID} chat/user-facing path still classifies media 524 as gateway timeout`, () => {
  const raw = "Auto 媒体工具失败（524）：A timeout occurred";
  assert.equal(isModelGatewayTimeoutError(raw), true);
  assert.equal(isModelGatewayTimeoutError(MEDIA_GENERATION_GATEWAY_TIMEOUT_USER_MESSAGE), true);
  assert.match(toUserFacingModelFailureMessage(raw), /超时|524|504|长任务/);
});
