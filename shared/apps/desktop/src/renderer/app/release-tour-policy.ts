import { compareAppUpdateVersions } from "./app-update-progress-copy.ts";

export const RELEASE_TOUR_STORAGE_KEY = "newbrain.release-tour.v1.5";
export const RELEASE_TOUR_SERIES = { major: 1, minor: 5 } as const;

export type ReleaseTourCompletion = "done" | "skipped" | "";

export interface ReleaseTourStep {
  id: "auto" | "scene-tools" | "memory";
  title: string;
  body: string;
  /** CSS selectors tried in order; empty means a centered card with no spotlight. */
  selectors: string[];
}

export const RELEASE_TOUR_STEPS_1_5: readonly ReleaseTourStep[] = [
  {
    id: "auto",
    title: "Auto 自己干完",
    body: "写代码、查资料时，NewBrain 会先自己做完，不再一上来就拆给子代理。直接在下方输入框说你要什么即可。",
    selectors: ['[data-tour="composer"]', ".composer-card", '[data-testid="composer-input"]']
  },
  {
    id: "scene-tools",
    title: "场景右侧就是 Tools",
    body: "当前工作台常用能力就在右侧面板，直接点就能用；少见的能力需要时才会再展开。",
    selectors: ['[data-tour="scene-tools"]', ".brain-resource-panel", '[data-tour="scene-switcher"]', ".brain-workspace-trigger"]
  },
  {
    id: "memory",
    title: "说定的才会记住",
    body: "你明确说定的习惯和纠正会留下来；寒暄、随口一提、还没说定的话，不会当成长期规则。",
    selectors: []
  }
];

/** True when version is in the 1.5.x series (not 1.4 or 1.6). */
export function isReleaseTourVersion(version?: string | null): boolean {
  const label = String(version || "").trim();
  if (!label) return false;
  return compareAppUpdateVersions(label, "1.5.0") >= 0
    && compareAppUpdateVersions(label, "1.6.0") < 0;
}

/**
 * 1.5 major-minor upgrade celebration: from < 1.5, or a fresh landing on 1.5.0.
 * Patch upgrades inside 1.5 stay static.
 */
export function shouldCelebrateMilestoneUpgrade(input: {
  fromVersion?: string | null;
  toVersion?: string | null;
}): boolean {
  const toVersion = String(input.toVersion || "").trim();
  if (!isReleaseTourVersion(toVersion)) return false;
  const fromVersion = String(input.fromVersion || "").trim();
  if (!fromVersion) return true;
  return compareAppUpdateVersions(fromVersion, "1.5.0") < 0;
}

export function readReleaseTourCompletion(): ReleaseTourCompletion {
  try {
    const raw = String(localStorage.getItem(RELEASE_TOUR_STORAGE_KEY) || "").trim();
    if (raw === "done" || raw === "completed") return "done";
    if (raw === "skipped") return "skipped";
    return "";
  } catch {
    return "";
  }
}

export function markReleaseTourCompletion(value: "done" | "skipped"): void {
  try {
    localStorage.setItem(RELEASE_TOUR_STORAGE_KEY, value);
  } catch {
    // Ignore quota / private-mode failures; the tour may reappear once.
  }
}

/**
 * Auto-start the 1.5 tour once: fresh 1.5 install, or after the success dialog is gone.
 * Completed / skipped storage, non-1.5 builds, and an open success dialog all suppress it.
 * Pass `force` when the user clicks「查看新功能」.
 */
export function shouldStartReleaseTour(input: {
  currentVersion?: string | null;
  appliedVisible?: boolean;
  completion?: string | null;
  force?: boolean;
}): boolean {
  const completion = String(input.completion || "").trim();
  if (completion === "done" || completion === "skipped" || completion === "completed") {
    return false;
  }
  if (!isReleaseTourVersion(input.currentVersion)) return false;
  if (input.force) return true;
  if (input.appliedVisible) return false;
  return true;
}

export function resolveReleaseTourAnchor(selectors: readonly string[]): HTMLElement | null {
  if (typeof document === "undefined") return null;
  for (const selector of selectors) {
    const node = document.querySelector(selector);
    if (!(node instanceof HTMLElement)) continue;
    const rect = node.getBoundingClientRect();
    if (rect.width < 8 || rect.height < 8) continue;
    return node;
  }
  return null;
}
