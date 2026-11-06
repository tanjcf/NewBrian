/**
 * GATEWAY-TIMEOUT-FAILURE-CARD-SMOKE-001
 * Real HTTP 524/504 gateway wait timeouts must stay visible as a failure card,
 * but with timeout (not crash) copy — distinct from manual cancel.
 */
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import test from "node:test";
import { fileURLToPath } from "node:url";
import { readModelResponseBody } from "../main/model-response-stream.ts";
import { sseTerminalFailureMessage } from "../main/openai-wire.ts";
import {
  MODEL_GATEWAY_TIMEOUT_USER_MESSAGE,
  isModelGatewayTimeoutError,
  isUserCancelledModelError,
  mapModelGatewayTimeoutUserMessage,
  toUserFacingModelFailureMessage
} from "./model-user-facing-error.ts";

const CASE_ID = "GATEWAY-TIMEOUT-FAILURE-CARD-SMOKE-001";

function readFirstPresent(urls: URL[]) {
  for (const url of urls) {
    const path = fileURLToPath(url);
    if (existsSync(path)) return readFileSync(path, "utf8");
  }
  throw new Error(`missing sources: ${urls.map((u) => fileURLToPath(u)).join(" | ")}`);
}

test(`${CASE_ID} classifies HTTP 524 as gateway timeout, not cancel`, () => {
  const raw = "模型网关请求失败（HTTP 524）";
  assert.equal(isModelGatewayTimeoutError(raw), true);
  assert.equal(isUserCancelledModelError(raw), false);
  assert.equal(mapModelGatewayTimeoutUserMessage(raw), MODEL_GATEWAY_TIMEOUT_USER_MESSAGE);
  assert.equal(toUserFacingModelFailureMessage(raw), MODEL_GATEWAY_TIMEOUT_USER_MESSAGE);
  assert.match(MODEL_GATEWAY_TIMEOUT_USER_MESSAGE, /超时/);
  assert.match(MODEL_GATEWAY_TIMEOUT_USER_MESSAGE, /视频/);
  assert.doesNotMatch(MODEL_GATEWAY_TIMEOUT_USER_MESSAGE, /异常终止|崩溃/);
});

test(`${CASE_ID} still classifies the mapped / wrapped timeout copy for the failure card`, () => {
  // Regression: after mapping, the card message no longer contains "HTTP 524".
  // Design requires 「生成超时中断」, not falling back to 「生成异常终止」.
  assert.equal(isModelGatewayTimeoutError(MODEL_GATEWAY_TIMEOUT_USER_MESSAGE), true);
  assert.equal(
    isModelGatewayTimeoutError(`请求未能完成：${MODEL_GATEWAY_TIMEOUT_USER_MESSAGE}`),
    true
  );
  assert.equal(
    isModelGatewayTimeoutError(`本轮执行失败：${MODEL_GATEWAY_TIMEOUT_USER_MESSAGE}`),
    true
  );
  assert.equal(isUserCancelledModelError(MODEL_GATEWAY_TIMEOUT_USER_MESSAGE), false);
});

test(`${CASE_ID} projects timeout title/copy on the failure card`, () => {
  const workspace = readFileSync(
    fileURLToPath(new URL("../renderer/app/WorkspaceModules.tsx", import.meta.url)),
    "utf8"
  );
  assert.match(workspace, /isModelGatewayTimeoutError/);
  assert.match(workspace, /生成超时中断/);
  assert.match(workspace, /不是本地崩溃/);
  assert.match(
    workspace,
    /!isUserCancelledModelError\(ctx\.generationFailure\.message\)/
  );
  assert.match(workspace, /generation-failure-card/);
  // Real failures still render; timeout only changes title, not hide the card.
  assert.match(workspace, /生成异常终止/);
});

test(`${CASE_ID} normalizes gateway timeout in platform renderer error paths`, () => {
  const windowsUi = readFirstPresent([
    new URL("../renderer/ui.tsx", import.meta.url),
    new URL("../../../../../platforms/windows/apps/desktop/src/renderer/ui.tsx", import.meta.url)
  ]);
  assert.match(windowsUi, /mapModelGatewayTimeoutUserMessage/);
  assert.match(windowsUi, /const gatewayTimeoutMessage = mapModelGatewayTimeoutUserMessage\(message\)/);
  assert.match(windowsUi, /if \(gatewayTimeoutMessage\) return gatewayTimeoutMessage/);
  assert.match(windowsUi, /isModelGatewayTimeoutError\(message\)/);
  assert.match(windowsUi, /生成超时中断。/);
});

test(`${CASE_ID} projects timeout assistant content without wrapping away the timeout classifier`, () => {
  const projection = readFirstPresent([
    new URL("../renderer/app/model-chat-failure-projection.ts", import.meta.url),
    new URL("../../../../../platforms/windows/apps/desktop/src/renderer/app/model-chat-failure-projection.ts", import.meta.url)
  ]);
  assert.match(projection, /isModelGatewayTimeoutError/);
  assert.match(projection, /gatewayTimeout/);
  assert.match(projection, /本轮因网关\/上游等待超时中断/);
  // Timeout branch uses raw errorMessage; generic failures still keep the wrapper.
  assert.match(
    projection,
    /gatewayTimeout\s*\n\s*\?\s*errorMessage\s*\n\s*:\s*`请求未能完成：\$\{errorMessage\}`/
  );
});

test(`${CASE_ID} screenshot timeout copy stays a timeout card, including after breakpoint retry`, () => {
  const shown = `请求未能完成：${MODEL_GATEWAY_TIMEOUT_USER_MESSAGE}`;
  assert.equal(isModelGatewayTimeoutError(shown), true);
  assert.equal(isUserCancelledModelError(shown), false);
  const workspace = readFileSync(
    fileURLToPath(new URL("../renderer/app/WorkspaceModules.tsx", import.meta.url)),
    "utf8"
  );
  const titleAt = workspace.indexOf("isModelGatewayTimeoutError(ctx.generationFailure.message)");
  const crashTitleAt = workspace.indexOf("生成异常终止", titleAt);
  assert.ok(titleAt > 0 && crashTitleAt > titleAt);
  assert.match(workspace, /从上次异常中断的位置继续执行，不要重复已完成的内容。/);
});

test(`${CASE_ID} SSE keepalive comments do not end or fail the model turn`, async () => {
  const body = [
    ": keepalive\n\n",
    ": keepalive\n\n",
    'data: {"type":"response.output_text.delta","delta":"继续"}\n\n',
    'data: {"type":"response.completed","response":{"output":[]}}\n\n'
  ].join("");
  const result = await readModelResponseBody(new Response(body, {
    headers: { "content-type": "text/event-stream" }
  }), { wireApi: "responses" });
  assert.equal(result.isEventStream, true);
  assert.match(result.rawText, /: keepalive/);
  assert.equal(sseTerminalFailureMessage(result.rawText), "");
});

test(`${CASE_ID} an already-open stream can still surface an upstream HTTP failure`, () => {
  const raw = 'data: {"type":"response.failed","response":{"status":"failed","error":{"message":"模型网关请求失败（HTTP 524）"}}}\n\n';
  const message = sseTerminalFailureMessage(raw);
  assert.equal(message, "模型网关请求失败（HTTP 524）");
  assert.equal(isModelGatewayTimeoutError(message), true);
  assert.equal(mapModelGatewayTimeoutUserMessage(message), MODEL_GATEWAY_TIMEOUT_USER_MESSAGE);
});
