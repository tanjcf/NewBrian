/**
 * GPT-SUBSCRIPTION-QUOTA-402-SMOKE-001
 * GPT / global-pool 402 must map to clear Chinese quota guidance (not TokenHub copy).
 * Packaging must run this case and stop when it fails.
 */
import assert from "node:assert/strict";
import test from "node:test";
import {
  MODEL_GATEWAY_TOKENHUB_POSTPAID_USER_MESSAGE,
  SUBSCRIPTION_QUOTA_EXHAUSTED_USER_MESSAGE,
  WALLET_OVERAGE_DISABLED_USER_MESSAGE,
  toUserFacingModelFailureMessage
} from "../shared/model-user-facing-error.ts";

export const CASE_ID = "GPT-SUBSCRIPTION-QUOTA-402-SMOKE-001";

test(`${CASE_ID} maps GPT/global subscription quota 402 before TokenHub copy`, () => {
  const exhausted =
    "模型网关请求失败（HTTP 402）；PAYMENT_REQUIRED subscription quota exhausted；request_id=abc";
  const overageOff =
    "模型网关请求失败（HTTP 402）；PAYMENT_REQUIRED wallet overage debit is disabled；request_id=def";
  assert.equal(toUserFacingModelFailureMessage(exhausted), SUBSCRIPTION_QUOTA_EXHAUSTED_USER_MESSAGE);
  assert.equal(toUserFacingModelFailureMessage(overageOff), WALLET_OVERAGE_DISABLED_USER_MESSAGE);
  assert.match(SUBSCRIPTION_QUOTA_EXHAUSTED_USER_MESSAGE, /海外|GPT|钱包|DeepSeek|GLM/);
  assert.notEqual(SUBSCRIPTION_QUOTA_EXHAUSTED_USER_MESSAGE, MODEL_GATEWAY_TOKENHUB_POSTPAID_USER_MESSAGE);
});

test(`${CASE_ID} keeps TokenHub free-trial 402 on its own guidance`, () => {
  const tokenhub =
    "模型网关请求失败（HTTP 402）；No free trial quota is available for the service and postpaid billing is not enabled, so the service cannot be accessed. Please go to Console > Online Inference Service to enable postpaid billing. See: https://console.cloud.tencent.com/tokenhub/inference；request_id=74920395-adcf-4222-92bd-0c3b1b2e7788";
  assert.equal(toUserFacingModelFailureMessage(tokenhub), MODEL_GATEWAY_TOKENHUB_POSTPAID_USER_MESSAGE);
  assert.match(MODEL_GATEWAY_TOKENHUB_POSTPAID_USER_MESSAGE, /TokenHub|后付费|DeepSeek|luna/);
});
