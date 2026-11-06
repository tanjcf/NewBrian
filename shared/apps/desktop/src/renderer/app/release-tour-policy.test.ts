/**
 * RELEASE-TOUR-1-5-SMOKE-001
 * 1.5 celebration + tour only fire on the 1.5 series; completion never repeats.
 */
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import test from "node:test";
import {
  RELEASE_TOUR_STEPS_1_5,
  RELEASE_TOUR_STORAGE_KEY,
  isReleaseTourVersion,
  shouldCelebrateMilestoneUpgrade,
  shouldStartReleaseTour
} from "./release-tour-policy.ts";

export const CASE_ID = "RELEASE-TOUR-1-5-SMOKE-001";

function brainSourceRoot() {
  const envRoot = String(process.env.NEWBRAIN_SOURCE_ROOT || "").trim();
  if (envRoot && existsSync(path.join(envRoot, "platforms", "windows"))) return envRoot;
  let current = path.dirname(fileURLToPath(import.meta.url));
  for (let i = 0; i < 12; i += 1) {
    if (existsSync(path.join(current, "platforms", "windows")) && existsSync(path.join(current, "shared"))) {
      return current;
    }
    const parent = path.dirname(current);
    if (parent === current) break;
    current = parent;
  }
  return "";
}

function readFirst(candidates: string[]) {
  for (const filePath of candidates) {
    if (existsSync(filePath)) return readFileSync(filePath, "utf8");
  }
  throw new Error(`Missing source: ${candidates.join(" | ")}`);
}

test(`${CASE_ID} only 1.5 upgrades celebrate`, () => {
  assert.equal(isReleaseTourVersion("1.5.0"), true);
  assert.equal(isReleaseTourVersion("v1.5.1"), true);
  assert.equal(isReleaseTourVersion("1.4.40"), false);
  assert.equal(isReleaseTourVersion("1.6.0"), false);
  assert.equal(shouldCelebrateMilestoneUpgrade({ fromVersion: "1.4.40", toVersion: "1.5.0" }), true);
  assert.equal(shouldCelebrateMilestoneUpgrade({ fromVersion: "1.4.39", toVersion: "v1.5.0" }), true);
  assert.equal(shouldCelebrateMilestoneUpgrade({ fromVersion: "", toVersion: "1.5.0" }), true);
  assert.equal(shouldCelebrateMilestoneUpgrade({ fromVersion: "1.5.0", toVersion: "1.5.1" }), false);
  assert.equal(shouldCelebrateMilestoneUpgrade({ fromVersion: "1.4.40", toVersion: "1.4.41" }), false);
  assert.equal(shouldCelebrateMilestoneUpgrade({ fromVersion: "1.5.0", toVersion: "1.6.0" }), false);
});

test(`${CASE_ID} tour starts once on 1.5 and never after completion`, () => {
  assert.equal(shouldStartReleaseTour({
    currentVersion: "1.5.0",
    appliedVisible: false,
    completion: ""
  }), true);
  assert.equal(shouldStartReleaseTour({
    currentVersion: "1.5.0",
    appliedVisible: true,
    completion: ""
  }), false);
  assert.equal(shouldStartReleaseTour({
    currentVersion: "1.5.0",
    appliedVisible: true,
    completion: "",
    force: true
  }), true);
  assert.equal(shouldStartReleaseTour({
    currentVersion: "1.5.0",
    appliedVisible: false,
    completion: "done"
  }), false);
  assert.equal(shouldStartReleaseTour({
    currentVersion: "1.5.0",
    appliedVisible: false,
    completion: "skipped"
  }), false);
  assert.equal(shouldStartReleaseTour({
    currentVersion: "1.4.40",
    appliedVisible: false,
    completion: ""
  }), false);
  assert.equal(shouldStartReleaseTour({
    currentVersion: "1.6.0",
    appliedVisible: false,
    completion: "",
    force: true
  }), false);
});

test(`${CASE_ID} three user-facing steps never mention Budget internals`, () => {
  assert.equal(RELEASE_TOUR_STEPS_1_5.length, 3);
  assert.equal(RELEASE_TOUR_STEPS_1_5[0].id, "auto");
  assert.equal(RELEASE_TOUR_STEPS_1_5[1].id, "scene-tools");
  assert.equal(RELEASE_TOUR_STEPS_1_5[2].id, "memory");
  const blob = JSON.stringify(RELEASE_TOUR_STEPS_1_5);
  assert.doesNotMatch(blob, /Budget|tools\.resolve|Capability/i);
  assert.equal(RELEASE_TOUR_STORAGE_KEY, "newbrain.release-tour.v1.5");
});

test(`${CASE_ID} success dialog and tour are wired in WorkspaceModules`, () => {
  const root = brainSourceRoot();
  assert.ok(root, "BRAIN source root required");
  const dialog = readFirst([
    path.join(root, "shared", "apps", "desktop", "src", "renderer", "app", "AppUpdateDialog.tsx"),
    fileURLToPath(new URL("./AppUpdateDialog.tsx", import.meta.url))
  ]);
  assert.match(dialog, /shouldCelebrateMilestoneUpgrade/);
  assert.match(dialog, /开始使用/);
  assert.match(dialog, /查看新功能/);
  assert.match(dialog, /onViewNewFeatures/);
  const workspace = readFirst([
    path.join(root, "shared", "apps", "desktop", "src", "renderer", "app", "WorkspaceModules.tsx"),
    fileURLToPath(new URL("./WorkspaceModules.tsx", import.meta.url))
  ]);
  assert.match(workspace, /ReleaseTour15/);
  assert.match(workspace, /onViewNewFeatures/);
  assert.match(workspace, /markReleaseTourCompletion\("skipped"\)/);
  assert.match(workspace, /data-tour="composer"/);
  assert.match(workspace, /data-tour="scene-tools"/);
});
