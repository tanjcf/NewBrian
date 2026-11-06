import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

test("software Tools terminal is an interactive xterm instead of a send box", () => {
  const workspace = readFileSync(new URL("./SoftwareWorkspace.tsx", import.meta.url), "utf8");
  const modules = readFileSync(new URL("./WorkspaceModules.tsx", import.meta.url), "utf8");
  const styles = readFileSync(new URL("../styles.css", import.meta.url), "utf8");
  const panel = readFileSync(new URL("./SoftwareInteractiveTerminal.tsx", import.meta.url), "utf8");
  assert.match(workspace, /SoftwareInteractiveTerminal/);
  assert.match(workspace, /writeTerminalInput\(data\)/);
  assert.match(workspace, /onTerminalData/);
  assert.match(workspace, /resizeTerminalSession/);
  assert.match(workspace, /variant === "bottom"/);
  assert.doesNotMatch(workspace, /发送/);
  assert.doesNotMatch(workspace, /brain-software-terminal-output/);
  assert.match(modules, /setBottomTerminalOpen/);
  assert.match(modules, /variant="bottom"/);
  assert.match(modules, /tabKey === "terminal"/);
  assert.match(styles, /\.brain-bottom-terminal\s*\{[^}]*grid-column:\s*1\s*\/\s*-1/s);
  assert.match(styles, /\.workspace-frame:has\(\s*>\s*\.brain-bottom-terminal\s*\)\s*\{[^}]*grid-template-rows:\s*minmax\(0,\s*1fr\)\s*28vh/s);
  assert.match(panel, /@xterm\/xterm/);
  assert.match(panel, /FitAddon/);
  assert.match(panel, /term\.onData/);
  assert.match(panel, /cursorBlink: true/);
  assert.match(panel, /convertEol:\s*false/);
  assert.match(panel, /requestAnimationFrame/);
  assert.match(panel, /clientWidth/);
});
