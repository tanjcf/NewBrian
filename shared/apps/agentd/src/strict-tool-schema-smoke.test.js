/**
 * STRICT-TOOL-SCHEMA-SMOKE-001
 * GPT strict function tools (5.6 sol and the same gateway) reject a schema
 * when `required` omits any key in `properties`. Production failure:
 * HTTP 400 Invalid schema for function 'workspace_glob' … Missing 'maxDepth'.
 * The gateway prints dots as underscores; the tool we send is workspace.glob.
 * Packaging must run this case and stop when it fails.
 */
import assert from "node:assert/strict";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";
import { buildVisibleToolDefinitions } from "./capability-budget-tool-surface.js";
import { createBuiltinToolRegistry } from "./tool-registry.js";

export const CASE_ID = "STRICT-TOOL-SCHEMA-SMOKE-001";

const here = dirname(fileURLToPath(import.meta.url));

function assertStrictObjects(schema, path) {
  if (!schema || typeof schema !== "object" || Array.isArray(schema)) return;
  if (schema.properties && typeof schema.properties === "object" && !Array.isArray(schema.properties)) {
    const keys = Object.keys(schema.properties);
    const required = Array.isArray(schema.required) ? schema.required : [];
    for (const key of keys) {
      assert.ok(
        required.includes(key),
        `${CASE_ID}: ${path} required is missing '${key}' (gateway would return HTTP 400)`
      );
    }
    assert.equal(schema.additionalProperties, false, `${CASE_ID}: ${path} additionalProperties`);
    for (const [key, child] of Object.entries(schema.properties)) {
      assertStrictObjects(child, `${path}.${key}`);
    }
  }
  if (schema.items && typeof schema.items === "object") {
    assertStrictObjects(schema.items, `${path}[]`);
  }
  for (const combiner of ["anyOf", "oneOf", "allOf"]) {
    if (!Array.isArray(schema[combiner])) continue;
    schema[combiner].forEach((item, index) => assertStrictObjects(item, `${path}.${combiner}[${index}]`));
  }
}

function advertisedDefinitions() {
  const registry = createBuiltinToolRegistry();
  const tools = registry.list().filter((tool) => !tool.canonicalName);
  const deferred = {
    name: "mcp__demo__lookup",
    description: "Deferred catalog probe",
    namespace: "mcp",
    inputSchema: {
      type: "object",
      properties: { id: { type: "string" } },
      additionalProperties: false
    }
  };
  return buildVisibleToolDefinitions({ tools: [...tools, deferred] });
}

test(`${CASE_ID} workspace.glob lists maxDepth in required and keeps it nullable`, () => {
  const definitions = advertisedDefinitions();
  const glob = definitions.find((item) => item.name === "workspace.glob");
  assert.ok(glob, `${CASE_ID}: workspace.glob was not advertised`);
  assert.equal(glob.strict, true);
  assert.ok(
    glob.parameters.required.includes("maxDepth"),
    `${CASE_ID}: workspace_glob Missing 'maxDepth'`
  );
  assert.deepEqual(glob.parameters.properties.maxDepth.type, ["number", "null"]);
  assert.equal(glob.parameters.properties.pattern.type, "string");
  assertStrictObjects(glob.parameters, "workspace.glob");
});

test(`${CASE_ID} every advertised builtin tool schema satisfies strict required`, () => {
  const definitions = advertisedDefinitions();
  const names = definitions.map((item) => item.name);
  for (const expected of ["workspace.glob", "workspace.grep", "workspace.search", "workspace.read", "workspace.edit", "tools.resolve"]) {
    assert.ok(names.includes(expected), `${CASE_ID}: missing advertised tool ${expected}`);
  }
  for (const definition of definitions) {
    assert.equal(definition.strict, true, definition.name);
    assertStrictObjects(definition.parameters, definition.name);
  }
  const resolve = definitions.find((item) => item.name === "tools.resolve");
  assert.equal(resolve.parameters.properties.action.type, "string");
  assert.equal(resolve.parameters.properties.action.enum.includes(null), false);
  assert.deepEqual(resolve.parameters.properties.query.type, ["string", "null"]);
  assert.ok(resolve.parameters.required.includes("query"));
  assert.ok(resolve.parameters.required.includes("names"));
});

test(`${CASE_ID} workspace.glob still runs when optional fields are null`, async () => {
  const root = mkdtempSync(join(tmpdir(), "newbrain-strict-glob-"));
  try {
    mkdirSync(join(root, "pet"), { recursive: true });
    writeFileSync(join(root, "pet", "note.md"), "# note\n", "utf8");
    const result = await createBuiltinToolRegistry().invoke("workspace.glob", {
      pattern: "**/*.md",
      path: null,
      namePattern: null,
      maxHits: null,
      maxDepth: null
    }, { workspacePath: root, shellEnv: {} });
    assert.equal(result.ok, true);
    assert.match(result.output, /pet\/note\.md|pet\\note\.md/);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

test(`${CASE_ID} tool definitions go through strictifyJsonSchema`, () => {
  const source = readFileSync(resolve(here, "./capability-budget-tool-surface.js"), "utf8");
  assert.match(source, /export function strictifyJsonSchema/);
  assert.match(source, /parameters:\s*strictifyJsonSchema\(raw\)/);
  assert.match(source, /parameters:\s*strictifyJsonSchema\(\{/);
  const candidates = [
    resolve(here, "./agent-loop.js"),
    resolve(here, "../../../../platforms/windows/apps/agentd/src/agent-loop.js")
  ];
  const loop = candidates.find((candidate) => existsSync(candidate));
  assert.ok(loop, `${CASE_ID}: missing agent-loop.js`);
  assert.match(readFileSync(loop, "utf8"), /buildVisibleToolDefinitions/);
});
