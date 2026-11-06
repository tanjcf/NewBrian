import assert from "node:assert/strict";
import test from "node:test";
import {
  COMPOSER_TEXTAREA_DEFAULT_HEIGHT,
  COMPOSER_TEXTAREA_MAX_HEIGHT,
  COMPOSER_TEXTAREA_MIN_HEIGHT,
  clampComposerTextareaHeight,
  composerTextareaMaxHeight,
  nextComposerTextareaAutoHeight,
  nextComposerTextareaHeight,
  readStoredComposerTextareaHeight
} from "./composer-resize.ts";

test("clamps composer textarea height between min and viewport-aware max", () => {
  assert.equal(clampComposerTextareaHeight(10, 1200), COMPOSER_TEXTAREA_MIN_HEIGHT);
  assert.equal(clampComposerTextareaHeight(9999, 2000), COMPOSER_TEXTAREA_MAX_HEIGHT);
  assert.equal(clampComposerTextareaHeight(180, 1200), 180);
  assert.equal(clampComposerTextareaHeight(Number.NaN, 1200), COMPOSER_TEXTAREA_DEFAULT_HEIGHT);
});

test("max height is min(52vh, 640)", () => {
  assert.equal(composerTextareaMaxHeight(800), Math.round(800 * 0.52));
  assert.equal(composerTextareaMaxHeight(2000), COMPOSER_TEXTAREA_MAX_HEIGHT);
  assert.equal(clampComposerTextareaHeight(9999, 800), Math.round(800 * 0.52));
});

test("dragging the top handle upward grows height", () => {
  assert.equal(nextComposerTextareaHeight(56, 400, 340, 1200), 116);
  assert.equal(nextComposerTextareaHeight(56, 400, 500, 1200), COMPOSER_TEXTAREA_MIN_HEIGHT);
  assert.equal(nextComposerTextareaHeight(300, 400, 0, 2000), COMPOSER_TEXTAREA_MAX_HEIGHT);
});

test("reads stored composer height with clamp", () => {
  assert.equal(readStoredComposerTextareaHeight({ getItem: () => "220" }, 1200), 220);
  assert.equal(readStoredComposerTextareaHeight({ getItem: () => "9999" }, 2000), COMPOSER_TEXTAREA_MAX_HEIGHT);
  assert.equal(readStoredComposerTextareaHeight({ getItem: () => null }, 1200), COMPOSER_TEXTAREA_DEFAULT_HEIGHT);
});

test("auto-grows with content then caps and keeps empty at 56px", () => {
  assert.equal(nextComposerTextareaAutoHeight({ content: "", scrollHeight: 240, viewportHeight: 1200 }), COMPOSER_TEXTAREA_DEFAULT_HEIGHT);
  assert.equal(nextComposerTextareaAutoHeight({ content: "hello\nworld", scrollHeight: 120, viewportHeight: 1200 }), 120);
  assert.equal(
    nextComposerTextareaAutoHeight({ content: "long", scrollHeight: 9999, viewportHeight: 2000 }),
    COMPOSER_TEXTAREA_MAX_HEIGHT
  );
  assert.equal(
    nextComposerTextareaAutoHeight({ content: "short", scrollHeight: 80, manualFloor: 200, viewportHeight: 1200 }),
    200
  );
});
