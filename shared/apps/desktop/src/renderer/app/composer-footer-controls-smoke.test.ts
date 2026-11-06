/**
 * COMPOSER-FOOTER-CONTROLS-SMOKE-001
 * Packaging must run this case and stop when it fails.
 * Composer footer must keep one modern control strip (approval/skill/project/mode/branch
 * hooks) and hide the legacy sibling row that used to double the footer.
 */
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

export const CASE_ID = "COMPOSER-FOOTER-CONTROLS-SMOKE-001";

test(`${CASE_ID} modern composer controls keep required hooks`, () => {
  const source = readFileSync(new URL("./WorkspaceModules.tsx", import.meta.url), "utf8");
  const modernStart = source.indexOf('className="composer-modern-controls"');
  assert.ok(modernStart >= 0, "composer-modern-controls must exist");
  const modernEnd = source.indexOf("</div>", source.indexOf('data-testid="composer-reasoning-menu"', modernStart));
  const modern = source.slice(modernStart, modernEnd > modernStart ? modernEnd : modernStart + 8_000);

  assert.match(modern, /data-testid="composer-permission-button"/);
  assert.match(modern, /data-testid="composer-skill-button"/);
  assert.match(modern, /data-testid="composer-add-button"/);
  assert.match(modern, /composer-reasoning-button/);

  // Project / mode / branch pickers stay inside the same modern control strip.
  assert.match(modern, /new-chat-project-inline/);
  assert.match(modern, /data-testid="composer-choose-project-button"/);
  assert.match(modern, /openNewChatProjectMenu\("workspace"\)/);
  assert.match(modern, /openNewChatProjectMenu\("local"\)/);
  assert.match(modern, /openNewChatProjectMenu\("branch"\)/);
  assert.match(modern, /new-chat-project-menu branch-menu/);
  assert.doesNotMatch(source, /className=\{`new-chat-project-row/);
});

test(`${CASE_ID} CSS hides legacy composer-tools siblings so the footer is not double-layered`, () => {
  const styles = readFileSync(new URL("../styles.css", import.meta.url), "utf8");
  assert.match(
    styles,
    /\.composer-tools\s*>\s*button:not\(\.send-btn\),\s*\n\.composer-tools\s*>\s*\.composer-picker-wrap,\s*\n\.composer-tools\s*>\s*\.spacer,\s*\n\.composer-tools\s*>\s*span:not\(\.spacer\)\s*\{\s*\n\s*display:\s*none;/s
  );
  assert.match(styles, /\.composer-modern-controls\s*\{[^}]*display:\s*flex/s);
});

test(`${CASE_ID} model menu opens synchronously and refreshes catalog in the background`, () => {
  const source = readFileSync(new URL("./WorkspaceModules.tsx", import.meta.url), "utf8");
  const start = source.indexOf("const openModelMenu = ");
  assert.ok(start >= 0, "openModelMenu must exist");
  const end = source.indexOf("const contextMeter =", start);
  const body = source.slice(start, end > start ? end : start + 2_000);
  assert.match(body, /setComposerMenu\("reasoning"\)/);
  assert.match(body, /setReasoningSubmenu\("model"\)/);
  assert.match(body, /MODEL_CATALOG_REFRESH_TTL_MS\s*=\s*60_000/);
  assert.match(body, /modelCatalogRefreshAtRef/);
  assert.match(body, /getModelConfig/);
  assert.doesNotMatch(body, /await\s+api(?:\?\.|\.)getModelConfig/);
  assert.match(body, /const refresh = api\?\.getModelConfig/);
  assert.match(body, /startTransition/);
});
