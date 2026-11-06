export const COMPOSER_TEXTAREA_MIN_HEIGHT = 56;
export const COMPOSER_TEXTAREA_DEFAULT_HEIGHT = 56;
/** Hard pixel cap. Effective max is min(52vh, this value). */
export const COMPOSER_TEXTAREA_MAX_HEIGHT = 640;
export const COMPOSER_TEXTAREA_MAX_HEIGHT_VH = 0.52;
export const COMPOSER_TEXTAREA_HEIGHT_STORAGE_KEY = "newbrain.composer.textarea-height";

function resolveViewportHeight(viewportHeight?: number) {
  if (Number.isFinite(viewportHeight) && Number(viewportHeight) > 0) return Number(viewportHeight);
  if (typeof globalThis !== "undefined" && Number.isFinite((globalThis as { innerHeight?: number }).innerHeight)) {
    const inner = Number((globalThis as { innerHeight?: number }).innerHeight);
    if (inner > 0) return inner;
  }
  return 900;
}

export function composerTextareaMaxHeight(viewportHeight?: number) {
  const vh = resolveViewportHeight(viewportHeight);
  return Math.round(Math.max(
    COMPOSER_TEXTAREA_MIN_HEIGHT,
    Math.min(COMPOSER_TEXTAREA_MAX_HEIGHT, vh * COMPOSER_TEXTAREA_MAX_HEIGHT_VH)
  ));
}

export function clampComposerTextareaHeight(value: number, viewportHeight?: number) {
  if (!Number.isFinite(value)) return COMPOSER_TEXTAREA_DEFAULT_HEIGHT;
  const max = viewportHeight == null && typeof globalThis === "undefined"
    ? COMPOSER_TEXTAREA_MAX_HEIGHT
    : composerTextareaMaxHeight(viewportHeight);
  return Math.round(Math.max(
    COMPOSER_TEXTAREA_MIN_HEIGHT,
    Math.min(max, value)
  ));
}

export function readStoredComposerTextareaHeight(storage: Pick<Storage, "getItem"> | null | undefined, viewportHeight?: number) {
  try {
    const raw = storage?.getItem(COMPOSER_TEXTAREA_HEIGHT_STORAGE_KEY);
    if (!raw) return COMPOSER_TEXTAREA_DEFAULT_HEIGHT;
    return clampComposerTextareaHeight(Number(raw), viewportHeight);
  } catch {
    return COMPOSER_TEXTAREA_DEFAULT_HEIGHT;
  }
}

export function nextComposerTextareaHeight(
  startHeight: number,
  startClientY: number,
  clientY: number,
  viewportHeight?: number
) {
  // Dragging the top handle upward grows the box (WorkBuddy-style).
  return clampComposerTextareaHeight(startHeight + (startClientY - clientY), viewportHeight);
}

export function nextComposerTextareaAutoHeight(input: {
  content: string;
  scrollHeight?: number;
  viewportHeight?: number;
  manualFloor?: number;
}) {
  const empty = !String(input.content || "");
  if (empty) return COMPOSER_TEXTAREA_DEFAULT_HEIGHT;
  const measured = Number(input.scrollHeight);
  const contentHeight = Number.isFinite(measured) && measured > 0
    ? measured
    : COMPOSER_TEXTAREA_DEFAULT_HEIGHT;
  const floor = Number.isFinite(input.manualFloor) ? Number(input.manualFloor) : COMPOSER_TEXTAREA_DEFAULT_HEIGHT;
  return clampComposerTextareaHeight(Math.max(contentHeight, floor), input.viewportHeight);
}
