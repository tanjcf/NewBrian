import assert from "node:assert/strict";
import test from "node:test";
import { AgentLoop } from "./agent-loop.js";

function registry() {
  return {
    list() {
      return [{ name: "mcp__demo", description: "deferred demo", inputSchema: { type: "object", properties: {} } }];
    },
    get(name) {
      if (name !== "shell.exec") return null;
      return { name: "shell.exec", description: "shell", requiresApproval: false, risk: "low", inputSchema: { type: "object" } };
    },
    async invoke() {
      return { ok: false, output: "schtasks is blocked" };
    }
  };
}

test("successful tools.resolve counts as progress the way a direct 1.4 tool call did", async () => {
  const loop = new AgentLoop({
    toolRegistry: registry(),
    noProgressStepLimit: 2,
    requiresApproval: () => false
  });
  loop.start([{ role: "user", content: "find a tool" }]);
  let step = 0;
  const completed = await loop.advance(async () => {
    step += 1;
    if (step <= 4) {
      return {
        content: "",
        toolCalls: [{ id: `r-${step}`, name: "tools.resolve", arguments: { action: "search", query: "demo" } }]
      };
    }
    return { content: "found", toolCalls: [] };
  });
  assert.equal(completed.status, "completed");
  assert.equal(step, 5);
});

test("failed tool calls stay in the turn instead of aborting after a few steps", async () => {
  const loop = new AgentLoop({
    toolRegistry: registry(),
    noProgressStepLimit: 2,
    requiresApproval: () => false,
    loopDetection: { enabled: false }
  });
  loop.start([{ role: "user", content: "create a scheduled task" }]);
  let step = 0;
  const completed = await loop.advance(async () => {
    step += 1;
    if (step <= 3) {
      return {
        content: "",
        toolCalls: [{ id: `call-${step}`, name: "shell.exec", arguments: { command: `schtasks /Create ${step}` } }]
      };
    }
    return { content: "计划任务被拒绝了，请改用应用内定时。", toolCalls: [] };
  });
  assert.equal(completed.status, "completed");
  assert.match(completed.finalContent, /应用内定时/);
});
