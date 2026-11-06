import assert from "node:assert/strict";
import test from "node:test";

const {
  buildAutoDelegateTurnConstraint,
  buildAutoModeMainLoopInstruction,
  buildAutoModeOrchestratorInstruction,
  buildAutoModeRoleInstruction,
  shouldAutoDelegateHeavyWork,
  shouldUseLightCompanion
} = await import(new URL("./auto-orchestrator-policy.ts", import.meta.url).href);

test("shouldAutoDelegateHeavyWork never forces Auto delegate", () => {
  assert.equal(shouldAutoDelegateHeavyWork({ taskClass: "chat", latestUserText: "你好" }), false);
  assert.equal(shouldAutoDelegateHeavyWork({ taskClass: "chat", latestUserText: "谢谢" }), false);
  assert.equal(shouldAutoDelegateHeavyWork({ taskClass: "code", latestUserText: "修复编译错误" }), false);
  assert.equal(shouldAutoDelegateHeavyWork({ taskClass: "research", latestUserText: "调研竞品" }), false);
  assert.equal(shouldAutoDelegateHeavyWork({ taskClass: "general", latestUserText: "帮我生成一首流行歌曲" }), false);
  assert.equal(shouldAutoDelegateHeavyWork({ taskClass: "general", latestUserText: "做一张桌面壁纸" }), false);
  assert.equal(
    shouldAutoDelegateHeavyWork({ taskClass: "gov_write", latestUserText: "请写一份政务调研报告并导出 PDF" }),
    false
  );
});

test("shouldUseLightCompanion keeps greetings local and leaves media on the main loop", () => {
  assert.equal(shouldUseLightCompanion({ taskClass: "chat", latestUserText: "你好" }), true);
  assert.equal(shouldUseLightCompanion({ taskClass: "code", latestUserText: "修复编译错误" }), false);
  assert.equal(shouldUseLightCompanion({ taskClass: "general", latestUserText: "做一张桌面壁纸" }), false);
});

test("buildAutoModeRoleInstruction uses main-loop-first instead of orchestrator", () => {
  assert.match(buildAutoModeRoleInstruction({ taskClass: "code", latestUserText: "实现登录" }), /main-loop-first/i);
  assert.doesNotMatch(buildAutoModeRoleInstruction({ taskClass: "code", latestUserText: "实现登录" }), /orchestrator/i);
  assert.match(buildAutoModeRoleInstruction({ taskClass: "chat", latestUserText: "你好" }), /companion/i);
  assert.match(buildAutoModeMainLoopInstruction(), /primary worker/i);
  assert.doesNotMatch(buildAutoModeMainLoopInstruction(), /MUST be started with agent\.delegate/i);
  assert.match(buildAutoModeOrchestratorInstruction(), /main-loop-first/i);
  assert.match(
    buildAutoModeRoleInstruction({ taskClass: "code", latestUserText: "实现登录", expertSummonActive: true }),
    /expert summoned/i
  );
});

test("buildAutoDelegateTurnConstraint never appends force-delegate copy", () => {
  assert.equal(buildAutoDelegateTurnConstraint({ taskClass: "code", latestUserText: "修复编译错误" }), "");
  assert.equal(buildAutoDelegateTurnConstraint({ taskClass: "chat", latestUserText: "你好" }), "");
  assert.equal(
    buildAutoDelegateTurnConstraint({ taskClass: "research", latestUserText: "调研贵州茅台最新公告" }),
    ""
  );
});

test("research Auto turns use main-loop Search→Fetch without Research 编排约束", () => {
  const instruction = buildAutoModeMainLoopInstruction({
    taskClass: "research",
    latestUserText: "调研贵州茅台最新公告"
  });
  assert.doesNotMatch(instruction, /Research 编排约束/);
  assert.doesNotMatch(instruction, /【Auto 编排约束】/);
  assert.match(instruction, /web\.fetch_page|Search→Fetch/);
  assert.match(instruction, /\/api\/desktop\/v1\/web-search/);
  assert.match(
    buildAutoModeOrchestratorInstruction({ taskClass: "research", latestUserText: "对比三家酒企公告" }),
    /Search→Fetch|web\.fetch_page/
  );
});
