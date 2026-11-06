import assert from "node:assert/strict";
import test from "node:test";

import { projectModelChatCancellation, projectModelChatFailure } from "./model-chat-failure-projection.ts";

test("projects a model failure as visible assistant content", () => {
  assert.deepEqual(projectModelChatFailure({
    content: "",
    reasoningSummary: ""
  }, "Auto 路由网关不可达"), {
    content: "请求未能完成：Auto 路由网关不可达",
    reasoningSummary: "本轮在完成前发生异常：Auto 路由网关不可达",
    excludeFromModelContext: true
  });
});

test("projects gateway wait timeouts without a generic 请求未能完成 wrapper", () => {
  const timeout =
    "模型网关等待上游响应超时（HTTP 超时，常见于视频等长任务）。当前进度已保存，可安全重试；若仍失败，请拆分步骤或稍后重试。";
  assert.deepEqual(projectModelChatFailure({
    content: "",
    reasoningSummary: ""
  }, timeout), {
    content: timeout,
    reasoningSummary: `本轮因网关/上游等待超时中断：${timeout}`,
    excludeFromModelContext: true
  });
});

test("preserves partial model content when projecting a failure", () => {
  assert.deepEqual(projectModelChatFailure({
    content: "已有部分回复",
    reasoningSummary: "正在处理"
  }, "provider timeout", "更长的流式部分回复"), {
    content: "更长的流式部分回复",
    reasoningSummary: "正在处理\n\n本轮在完成前发生异常：provider timeout",
    excludeFromModelContext: true
  });
});

test("manual cancellation preserves progress without failure wording", () => {
  assert.deepEqual(projectModelChatCancellation({
    content: "",
    reasoningSummary: "正在处理"
  }, "已写出一半"), {
    content: "已写出一半",
    reasoningSummary: "正在处理",
    excludeFromModelContext: true
  });
  assert.deepEqual(projectModelChatCancellation({
    content: "",
    reasoningSummary: ""
  }, ""), {
    content: "",
    reasoningSummary: "",
    excludeFromModelContext: true
  });
});
