import type { AutoTaskClass } from "./model-auto-router.ts";
import { isGreetingText } from "./agent-orchestrator-policy.ts";
import {
  buildResearchMainLoopInstruction,
  buildResearchPlan
} from "./research-plan-policy.ts";

/** P0: never force Auto to agent.delegate. R4 optional spawn stays in collaboration copy. */
export function shouldAutoDelegateHeavyWork(_input: {
  taskClass?: AutoTaskClass | string;
  latestUserText?: string;
  /** When an Expert Marketplace expert is summoned, suppress generic Auto strong-delegate. */
  expertSummonActive?: boolean;
}): boolean {
  return false;
}

/** Greetings / short Auto chat stay on the zero-tool companion path. */
export function shouldUseLightCompanion(input: {
  taskClass?: AutoTaskClass | string;
  latestUserText?: string;
  expertSummonActive?: boolean;
}): boolean {
  if (input.expertSummonActive) return false;
  const taskClass = String(input.taskClass || "general");
  const text = String(input.latestUserText || "").trim();
  if (!text) return true;
  if (isGreetingText(text)) return true;
  return taskClass === "chat";
}

/** Lightweight companion path for greetings and short Auto chat. */
export function buildAutoModeLightCompanionInstruction(): string {
  return [
    "Auto mode (companion): handle this turn directly in concise Chinese.",
    "Do not delegate to child agents, do not spawn tools, and do not run project learning writes for greetings or short casual chat.",
    "Never call web.search or web.fetch_page for greetings or thanks.",
    "NewBrain knowledge learning runs separately via project-manager shadow on substantive tasks."
  ].join(" ");
}

/** Main-loop-first: the current Agent completes the task; delegate only under R4. */
export function buildAutoModeMainLoopInstruction(input?: {
  taskClass?: AutoTaskClass | string;
  latestUserText?: string;
}): string {
  const taskClass = String(input?.taskClass || "general");
  const researchBlock = taskClass === "research"
    ? buildResearchMainLoopInstruction(buildResearchPlan({ request: String(input?.latestUserText || "") }))
    : "For research turns, execute Search→Fetch yourself (web.search once via Spring /api/desktop/v1/web-search, then web.fetch_page) and cite URLs. Do not force a researcher child.";
  return [
    "Auto mode (main-loop-first): you are the primary worker for this turn, not a lightweight parent coordinator.",
    "Complete coding, research, multi-step delivery, long-form writing, and file changes yourself with the disclosed skills and tools.",
    "Call agent.delegate only when independent work streams can proceed in parallel, a separate verifier materially improves confidence, or the main context is about to overflow.",
    "Do not start the turn with planner/researcher/editor/verifier delegation. Image/video/music generation stays on parent tools.",
    "Preference and project knowledge learning still happen via project-manager shadow.",
    "If you do spawn children, start independent ones before agent.wait. If a child fails, merge evidence and finish; do not empty-loop re-delegate.",
    researchBlock
  ].join(" ");
}

/** @deprecated P0 alias of main-loop-first; do not restore strong-delegate copy. */
export function buildAutoModeOrchestratorInstruction(input?: {
  taskClass?: AutoTaskClass | string;
  latestUserText?: string;
}): string {
  return buildAutoModeMainLoopInstruction(input);
}

export function buildAutoModeRoleInstruction(input: {
  taskClass?: AutoTaskClass | string;
  latestUserText?: string;
  expertSummonActive?: boolean;
}): string {
  if (input.expertSummonActive) {
    return [
      "Auto mode (expert summoned): you are the summoned expert lead, not the generic Auto orchestrator.",
      "Follow the expert SOP for whether and when to agent.delegate to named member roles.",
      "Do not force planner/researcher/editor/verifier strong-delegate unless the expert SOP requires it."
    ].join(" ");
  }
  return shouldUseLightCompanion(input)
    ? buildAutoModeLightCompanionInstruction()
    : buildAutoModeMainLoopInstruction(input);
}

/** P0: never append a force-delegate turn constraint. */
export function buildAutoDelegateTurnConstraint(_input: {
  taskClass?: AutoTaskClass | string;
  latestUserText?: string;
  expertSummonActive?: boolean;
}): string {
  return "";
}

export function appendAutoDelegateTurnConstraint<T extends { role: string; content?: string }>(
  messages: T[],
  input: { taskClass?: AutoTaskClass | string; latestUserText?: string; expertSummonActive?: boolean }
): T[] {
  const constraint = buildAutoDelegateTurnConstraint(input);
  if (!constraint) return messages;
  let lastUserIndex = -1;
  for (let index = messages.length - 1; index >= 0; index -= 1) {
    if (messages[index]?.role === "user") {
      lastUserIndex = index;
      break;
    }
  }
  if (lastUserIndex < 0) return messages;
  const content = String(messages[lastUserIndex].content || "").trim();
  if (content.includes("【Auto 编排约束】") || content.includes("【Research 编排约束】")) return messages;
  return messages.map((message, index) =>
    index === lastUserIndex ? { ...message, content: `${constraint}\n\n${content}` } : message
  );
}
