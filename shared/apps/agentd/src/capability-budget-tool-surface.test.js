import assert from "node:assert/strict";
import test from "node:test";
import {
  TOOLS_RESOLVE_NAME,
  buildVisibleToolDefinitions,
  classifyToolLayer,
  executeToolsResolve,
  measureToolSurface,
  partitionToolSurface,
  rankDeferredTools,
  strictifyJsonSchema,
  toFunctionDefinition
} from "./capability-budget-tool-surface.js";

function tool(name, extra = {}) {
  return {
    name,
    description: extra.description || `${name} tool`,
    namespace: extra.namespace,
    risk: extra.risk || "low",
    installedCapability: extra.installedCapability,
    inputSchema: extra.inputSchema || {
      type: "object",
      properties: extra.properties || {},
      additionalProperties: false
    }
  };
}

test("core native and current-scene tools stay resident; MCP and other-scene tools defer", () => {
  assert.equal(classifyToolLayer(tool("workspace.read")), "resident");
  assert.equal(classifyToolLayer(tool("shell.exec")), "resident");
  assert.equal(classifyToolLayer(tool("web.search")), "resident");
  assert.equal(classifyToolLayer(tool("music.song.generate"), { sceneKey: "music" }), "resident");
  assert.equal(classifyToolLayer(tool("quant.market.query"), { sceneKey: "music" }), "deferred");
  assert.equal(classifyToolLayer(tool("mcp__demo__lookup", { namespace: "mcp" })), "deferred");
  assert.equal(classifyToolLayer(tool("expert.list")), "deferred");
  assert.equal(classifyToolLayer(tool("browser.open", { namespace: "browser" })), "deferred");
  assert.equal(classifyToolLayer(tool("music.song.generate"), { sceneKey: "explore" }), "deferred");
});

test("first packet keeps resident schemas and lists deferred tools only via tools.resolve", () => {
  const tools = [
    tool("workspace.read"),
    tool("mcp__demo__lookup", { namespace: "mcp", description: "Lookup a demo record" }),
    tool("quant.market.query", { description: "Query A-share quotes" }),
    tool("music.song.generate", { description: "Generate a song in the DAW" })
  ];
  const visible = buildVisibleToolDefinitions({ tools, sceneKey: "music" });
  const names = visible.map((item) => item.name);
  assert.deepEqual(names.filter((name) => name !== TOOLS_RESOLVE_NAME).sort(), [
    "music.song.generate",
    "workspace.read"
  ]);
  const resolve = visible.find((item) => item.name === TOOLS_RESOLVE_NAME);
  assert.ok(resolve);
  assert.match(resolve.description, /mcp__demo__lookup/);
  assert.match(resolve.description, /quant\.market\.query/);
  assert.doesNotMatch(resolve.description, /Generate a song in the DAW/);
  const workspace = visible.find((item) => item.name === "workspace.read");
  assert.equal(workspace.parameters.type, "object");
  assert.ok(!visible.some((item) => item.name === "mcp__demo__lookup"));
});

test("empty allowlist advertises no tools including tools.resolve", () => {
  const visible = buildVisibleToolDefinitions({
    tools: [tool("workspace.read"), tool("mcp__demo__lookup", { namespace: "mcp" })],
    allowedToolNames: []
  });
  assert.deepEqual(visible, []);
});

test("scene switch refreshes the resident set", () => {
  const tools = [
    tool("workspace.read"),
    tool("music.song.generate"),
    tool("quant.market.query")
  ];
  const music = partitionToolSurface(tools, { sceneKey: "music" });
  const quant = partitionToolSurface(tools, { sceneKey: "quant" });
  assert.deepEqual(music.resident.map((item) => item.name).sort(), ["music.song.generate", "workspace.read"]);
  assert.deepEqual(quant.resident.map((item) => item.name).sort(), ["quant.market.query", "workspace.read"]);
});

test("tools.resolve search ranks long-tail names then describe promotes schemas", () => {
  const tools = [
    tool("workspace.read"),
    tool("mcp__weather__forecast", { namespace: "mcp", description: "Weather forecast" }),
    tool("mcp__demo__lookup", { namespace: "mcp", description: "Lookup a demo record" })
  ];
  const search = executeToolsResolve({
    args: { action: "search", query: "demo lookup" },
    tools
  });
  assert.equal(search.ok, true);
  const searchPayload = JSON.parse(search.output);
  assert.equal(searchPayload.matches[0].name, "mcp__demo__lookup");

  const described = executeToolsResolve({
    args: { action: "describe", names: ["mcp__demo__lookup"] },
    tools
  });
  assert.equal(described.ok, true);
  assert.deepEqual(described.promotedNames, ["mcp__demo__lookup"]);
  const visible = buildVisibleToolDefinitions({
    tools,
    promotedNames: described.promotedNames
  });
  assert.ok(visible.some((item) => item.name === "mcp__demo__lookup"));
});

test("first-packet bytes drop when long-tail schemas stay out of the resident set", () => {
  const fatSchema = {
    type: "object",
    properties: {
      query: { type: "string", description: "x".repeat(400) },
      filters: { type: "object", description: "y".repeat(400) }
    },
    required: ["query"],
    additionalProperties: false
  };
  const tools = [
    tool("workspace.read"),
    tool("mcp__fat__search", { namespace: "mcp", inputSchema: fatSchema, description: "Fat MCP search" })
  ];
  const deferred = measureToolSurface({ tools });
  const allResident = measureToolSurface({
    tools,
    promotedNames: ["mcp__fat__search"]
  });
  assert.ok(deferred.firstPacketBytes < allResident.firstPacketBytes);
  assert.equal(deferred.deferredToolCount, 1);
  assert.equal(deferred.residentToolCount, 1);
});

test("strict tool schemas list every property in required and keep omitted fields nullable", () => {
  const definition = toFunctionDefinition(tool("workspace.glob", {
    properties: {
      pattern: { type: "string", minLength: 1 },
      path: { type: "string", minLength: 1 },
      maxDepth: { type: "number", minimum: 1, maximum: 8 }
    },
    inputSchema: {
      type: "object",
      properties: {
        pattern: { type: "string", minLength: 1 },
        path: { type: "string", minLength: 1 },
        maxDepth: { type: "number", minimum: 1, maximum: 8 }
      },
      required: ["pattern"],
      additionalProperties: false
    }
  }));
  assert.deepEqual(definition.parameters.required, ["pattern", "path", "maxDepth"]);
  assert.deepEqual(definition.parameters.properties.pattern.type, "string");
  assert.deepEqual(definition.parameters.properties.maxDepth.type, ["number", "null"]);
  assert.deepEqual(definition.parameters.properties.path.type, ["string", "null"]);

  const resolve = buildVisibleToolDefinitions({
    tools: [tool("workspace.glob"), tool("mcp__demo__lookup", { namespace: "mcp" })]
  }).find((item) => item.name === TOOLS_RESOLVE_NAME);
  assert.deepEqual(resolve.parameters.required, ["action", "query", "names"]);
  assert.equal(resolve.parameters.properties.action.type, "string");
  assert.equal(resolve.parameters.properties.action.enum.includes(null), false);
  assert.deepEqual(resolve.parameters.properties.query.type, ["string", "null"]);

  const nested = strictifyJsonSchema({
    type: "object",
    properties: {
      edits: {
        type: "array",
        items: {
          type: "object",
          properties: { oldText: { type: "string" }, newText: { type: "string" } },
          required: ["oldText", "newText"]
        }
      }
    },
    required: ["edits"]
  });
  assert.deepEqual(nested.properties.edits.items.required, ["oldText", "newText"]);
});

test("rankDeferredTools falls back to catalog order when the query is empty", () => {
  const ranked = rankDeferredTools([
    { name: "expert.list", description: "List experts" },
    { name: "browser.open", description: "Open a page" }
  ], "", 1);
  assert.deepEqual(ranked.map((item) => item.name), ["expert.list"]);
});
