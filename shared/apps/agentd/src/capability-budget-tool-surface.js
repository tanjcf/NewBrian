/**
 * P1 tool surface: resident tools keep full schemas; long-tail tools appear as
 * a short catalog and load through tools.resolve (search → describe → call).
 */

import { DEFAULT_CAPABILITY_BUDGET, utf8Bytes } from "./capability-budget.js";

export const TOOLS_RESOLVE_NAME = "tools.resolve";

export const BUSINESS_SCENE_KEYS = Object.freeze([
  "quant",
  "game",
  "video",
  "music",
  "data",
  "software",
  "document"
]);

const RESIDENT_EXACT = new Set([
  "web.search",
  "web.fetch_page",
  "image_generate",
  "video_generate",
  "music_generate"
]);

const RESIDENT_PREFIXES = [
  "workspace.",
  "artifact.",
  "goal.",
  "git.",
  "shell.",
  "agent.",
  "office.",
  "document."
];

const DEFERRED_PREFIXES = [
  "mcp__",
  "expert.",
  "garden.",
  "browser."
];

const DEFERRED_NAMESPACES = new Set([
  "mcp",
  "browser",
  "desktop-window",
  "garden"
]);

export function normalizeSceneKey(sceneKey) {
  const key = String(sceneKey || "").trim().toLowerCase();
  if (!key || key === "explore" || key === "unknown") return "";
  return BUSINESS_SCENE_KEYS.includes(key) ? key : key;
}

export function sceneToolPrefix(sceneKey) {
  const key = normalizeSceneKey(sceneKey);
  return key ? `${key}.` : "";
}

function toolName(tool) {
  return String(tool?.name || "").trim();
}

function toolNamespace(tool) {
  return String(tool?.namespace || "").trim().toLowerCase();
}

export function otherScenePrefix(name, sceneKey) {
  const current = sceneToolPrefix(sceneKey);
  for (const key of BUSINESS_SCENE_KEYS) {
    const prefix = `${key}.`;
    if (name.startsWith(prefix) && prefix !== current) return prefix;
  }
  return "";
}

export function classifyToolLayer(tool, options = {}) {
  const name = toolName(tool);
  if (!name || name === TOOLS_RESOLVE_NAME) return "resident";
  const sceneKey = normalizeSceneKey(options.sceneKey);
  const scenePrefix = sceneToolPrefix(sceneKey);
  if (scenePrefix && name.startsWith(scenePrefix)) return "resident";
  if (tool?.installedCapability === true) return "deferred";
  if (DEFERRED_NAMESPACES.has(toolNamespace(tool))) return "deferred";
  if (DEFERRED_PREFIXES.some((prefix) => name.startsWith(prefix))) return "deferred";
  if (otherScenePrefix(name, sceneKey)) return "deferred";
  if (RESIDENT_EXACT.has(name) || RESIDENT_PREFIXES.some((prefix) => name.startsWith(prefix))) {
    return "resident";
  }
  return "resident";
}

export function isDeferredTool(tool, options = {}) {
  return classifyToolLayer(tool, options) === "deferred";
}

function allowlisted(name, allowedToolNames) {
  if (allowedToolNames == null) return true;
  if (allowedToolNames instanceof Set) return allowedToolNames.has(name);
  if (Array.isArray(allowedToolNames)) return allowedToolNames.includes(name);
  return true;
}

export function listEligibleTools(tools, allowedToolNames) {
  const list = Array.isArray(tools) ? tools : [];
  if (allowedToolNames != null && allowedToolNames instanceof Set && allowedToolNames.size === 0) {
    return [];
  }
  if (Array.isArray(allowedToolNames) && allowedToolNames.length === 0) {
    return [];
  }
  return list.filter((tool) => allowlisted(toolName(tool), allowedToolNames));
}

export function partitionToolSurface(tools, options = {}) {
  const eligible = listEligibleTools(tools, options.allowedToolNames);
  const promoted = new Set(
    [...(options.promotedNames ?? [])].map((name) => String(name || "").trim()).filter(Boolean)
  );
  const resident = [];
  const deferred = [];
  for (const tool of eligible) {
    if (promoted.has(toolName(tool)) || classifyToolLayer(tool, options) === "resident") {
      resident.push(tool);
    } else {
      deferred.push(tool);
    }
  }
  return { resident, deferred };
}

/**
 * GPT strict function tools reject any property that is not listed in `required`
 * (the gateway reports this as workspace_glob missing maxDepth). Optional fields
 * stay optional by also accepting null, and every nested object follows the same rule.
 */
export function strictifyJsonSchema(schema, optional = false) {
  if (!schema || typeof schema !== "object" || Array.isArray(schema)) return schema;
  const next = { ...schema };
  if (next.properties && typeof next.properties === "object" && !Array.isArray(next.properties)) {
    const required = new Set(Array.isArray(next.required) ? next.required.map(String) : []);
    const properties = {};
    for (const [key, value] of Object.entries(next.properties)) {
      properties[key] = strictifyJsonSchema(value, !required.has(key));
    }
    next.type = "object";
    next.properties = properties;
    next.required = Object.keys(properties);
    next.additionalProperties = false;
  }
  if (next.items && typeof next.items === "object") {
    next.items = strictifyJsonSchema(next.items, false);
  }
  for (const key of ["anyOf", "oneOf", "allOf"]) {
    if (Array.isArray(next[key])) {
      next[key] = next[key].map((item) => strictifyJsonSchema(item, false));
    }
  }
  return optional ? allowNull(next) : next;
}

function allowNull(schema) {
  const next = { ...schema };
  if (Array.isArray(next.enum) && !next.enum.includes(null)) {
    next.enum = [...next.enum, null];
  }
  if (Array.isArray(next.type)) {
    if (!next.type.includes("null")) next.type = [...next.type, "null"];
    return next;
  }
  if (typeof next.type === "string") {
    next.type = [next.type, "null"];
    return next;
  }
  next.anyOf = [...(Array.isArray(next.anyOf) ? next.anyOf : []), { type: "null" }];
  return next;
}

export function toFunctionDefinition(tool) {
  const raw = tool?.inputSchema || { type: "object", properties: {}, additionalProperties: false };
  return {
    type: "function",
    name: toolName(tool),
    description: String(tool?.description || ""),
    parameters: strictifyJsonSchema(raw),
    strict: true
  };
}

export function toCatalogEntry(tool) {
  return {
    name: toolName(tool),
    description: String(tool?.description || "").slice(0, 180)
  };
}

function tokenize(text) {
  return String(text || "")
    .toLowerCase()
    .split(/[^a-z0-9_\u4e00-\u9fff.]+/i)
    .filter((token) => token.length >= 1);
}

export function rankDeferredTools(entries, query, limit = 8) {
  const catalog = Array.isArray(entries) ? entries : [];
  const cap = Math.max(1, Math.floor(Number(limit) || 8));
  const tokens = tokenize(query);
  if (!tokens.length) return catalog.slice(0, cap);
  const ranked = catalog.map((entry) => {
    const name = String(entry?.name || "").toLowerCase();
    const hay = tokenize(`${entry?.name || ""} ${entry?.description || ""}`);
    let score = 0;
    for (const token of tokens) {
      if (name === token) score += 8;
      else if (name.includes(token)) score += 4;
      if (hay.includes(token)) score += token.length > 3 ? 2 : 1;
    }
    return { entry, score };
  }).filter((item) => item.score > 0);
  ranked.sort((left, right) => right.score - left.score || String(left.entry.name).localeCompare(String(right.entry.name)));
  if (ranked.length) return ranked.slice(0, cap).map((item) => item.entry);
  return catalog.slice(0, cap);
}

function formatCatalogLines(entries) {
  return entries.map((entry) => `- ${entry.name} — ${entry.description || "(no description)"}`).join("\n");
}

export function buildToolsResolveDefinition(deferred, options = {}) {
  const width = Math.max(0, Math.floor(Number(options.catalogWidth) || DEFAULT_CAPABILITY_BUDGET.toolCatalogWidth));
  const catalog = deferred.map(toCatalogEntry).slice(0, width);
  const omitted = Math.max(0, deferred.length - catalog.length);
  const sceneKey = normalizeSceneKey(options.sceneKey);
  const catalogBlock = catalog.length
    ? `Deferred catalog:\n${formatCatalogLines(catalog)}${omitted ? `\n… ${omitted} more (use action=search).` : ""}`
    : "Deferred catalog is empty.";
  return {
    type: "function",
    name: TOOLS_RESOLVE_NAME,
    description: [
      "Load long-tail tools (MCP, experts, other-scene APIs, browser/garden) that are not in the resident schema set.",
      sceneKey ? `Current scene resident prefix: ${sceneKey}.*` : "No business scene; scene APIs stay deferred.",
      "Actions: search (query) → describe (names) → then call the real tool by name.",
      catalogBlock
    ].join(" "),
    parameters: strictifyJsonSchema({
      type: "object",
      properties: {
        action: {
          type: "string",
          enum: ["search", "describe", "call"],
          description: "search finds deferred tools; describe/call loads schemas and promotes them for this turn."
        },
        query: {
          type: "string",
          description: "Free-text query for action=search."
        },
        names: {
          type: "array",
          items: { type: "string" },
          description: "Tool names for action=describe or action=call."
        }
      },
      required: ["action"],
      additionalProperties: false
    }),
    strict: true
  };
}

export function buildVisibleToolDefinitions(input = {}) {
  const { resident, deferred } = partitionToolSurface(input.tools, input);
  const definitions = resident.map(toFunctionDefinition);
  if (deferred.length) {
    definitions.push(buildToolsResolveDefinition(deferred, input));
  }
  return definitions;
}

export function measureToolSurface(input = {}) {
  const { resident, deferred } = partitionToolSurface(input.tools, input);
  const visible = buildVisibleToolDefinitions(input);
  return {
    residentToolCount: resident.length,
    deferredToolCount: deferred.length,
    visibleToolCount: visible.length,
    residentSchemaBytes: utf8Bytes(resident.map(toFunctionDefinition)),
    deferredCatalogBytes: utf8Bytes(deferred.map(toCatalogEntry)),
    firstPacketBytes: utf8Bytes(visible)
  };
}

export function executeToolsResolve(input = {}) {
  const args = input.args && typeof input.args === "object" ? input.args : {};
  const action = String(args.action || "").trim().toLowerCase();
  const { resident, deferred } = partitionToolSurface(input.tools, input);
  const catalog = deferred.map(toCatalogEntry);
  const promotedNames = new Set(
    [...(input.promotedNames ?? [])].map((name) => String(name || "").trim()).filter(Boolean)
  );
  const byName = new Map(
    [...resident, ...deferred].map((tool) => [toolName(tool), tool])
  );

  if (action === "search") {
    const matches = rankDeferredTools(catalog, args.query, 8);
    return {
      ok: true,
      output: JSON.stringify({
        action: "search",
        query: String(args.query || ""),
        matches,
        hint: "Call tools.resolve with action=describe and names=[...] to load schemas, then call the tool by its real name."
      }),
      promotedNames: [...promotedNames]
    };
  }

  if (action === "describe" || action === "call") {
    const requested = [...new Set(
      (Array.isArray(args.names) ? args.names : [args.name, args.tool])
        .map((name) => String(name || "").trim())
        .filter(Boolean)
    )].slice(0, 12);
    if (!requested.length) {
      return {
        ok: false,
        output: "tools.resolve describe/call requires names[].",
        promotedNames: [...promotedNames]
      };
    }
    const tools = [];
    const missing = [];
    for (const name of requested) {
      const tool = byName.get(name);
      if (!tool) {
        missing.push(name);
        continue;
      }
      promotedNames.add(name);
      tools.push(toFunctionDefinition(tool));
    }
    return {
      ok: missing.length === 0,
      output: JSON.stringify({
        action,
        tools,
        promoted: requested.filter((name) => promotedNames.has(name) && byName.has(name)),
        missing,
        hint: "These tools are now callable by their real names. Schema validation, policy, and approval still apply."
      }),
      promotedNames: [...promotedNames]
    };
  }

  return {
    ok: false,
    output: "tools.resolve action must be search, describe, or call.",
    promotedNames: [...promotedNames]
  };
}

export function shouldAdvertiseToolsResolve(tools, options = {}) {
  if (options.allowedToolNames != null) {
    const emptyAllowlist = options.allowedToolNames instanceof Set
      ? options.allowedToolNames.size === 0
      : Array.isArray(options.allowedToolNames) && options.allowedToolNames.length === 0;
    if (emptyAllowlist) return false;
  }
  return partitionToolSurface(tools, options).deferred.length > 0;
}
