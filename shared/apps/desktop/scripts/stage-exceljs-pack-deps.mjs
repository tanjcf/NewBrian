#!/usr/bin/env node
/**
 * exceljs is kept external for the Electron main bundle, but electron-builder
 * only packs an allowlisted slice of node_modules. Under pnpm the transitive
 * tree (fast-csv / @fast-csv/* / archiver / ...) lives in the virtual store and
 * never reaches app.asar, so startup dies with:
 *   Error: Cannot find module '@fast-csv/format'
 *
 * This script materializes the production dependency closure of exceljs under
 * apps/desktop/node_modules so the package.json files allowlist can include it.
 */
import { createRequire } from "node:module";
import { cpSync, existsSync, lstatSync, mkdirSync, readFileSync, rmSync } from "node:fs";
import { dirname, join } from "node:path";

const root = process.cwd();
const require = createRequire(join(root, "package.json"));
const SKIP = new Set(["@types/node", "undici-types"]);

function packageDir(name) {
  try {
    return dirname(require.resolve(`${name}/package.json`));
  } catch {
    return null;
  }
}

function collectExceljsTree() {
  const seen = new Set();
  const queue = ["exceljs"];
  const names = [];
  while (queue.length) {
    const name = queue.shift();
    if (!name || seen.has(name) || SKIP.has(name)) continue;
    seen.add(name);
    const dir = packageDir(name);
    if (!dir) {
      throw new Error(`Cannot resolve exceljs pack dependency: ${name}`);
    }
    names.push(name);
    const manifest = JSON.parse(readFileSync(join(dir, "package.json"), "utf8"));
    for (const dep of Object.keys(manifest.dependencies || {})) {
      queue.push(dep);
    }
  }
  return names.sort();
}

function stagePackage(name) {
  const source = packageDir(name);
  if (!source) throw new Error(`Missing package source for ${name}`);
  const scoped = name.startsWith("@");
  const target = join(root, "node_modules", ...name.split("/"));
  const parent = dirname(target);
  mkdirSync(parent, { recursive: true });
  if (existsSync(target)) {
    // Replace pnpm symlinks / junctions with a real tree electron-builder can pack.
    rmSync(target, { recursive: true, force: true });
  } else if (scoped) {
    // Ensure scoped parent exists even when the leaf name is absent.
    try { lstatSync(parent); } catch { mkdirSync(parent, { recursive: true }); }
  }
  cpSync(source, target, { recursive: true, dereference: true });
}

const names = collectExceljsTree();
for (const name of names) {
  stagePackage(name);
}

const allowlist = names.map((name) => `node_modules/${name}/**`);
process.stdout.write(
  `${JSON.stringify({ ok: true, staged: names.length, files: allowlist }, null, 2)}\n`
);
