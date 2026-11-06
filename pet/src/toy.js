const toyEl = document.getElementById("toy");
let start = null;
let moved = false;

toyEl.addEventListener("pointerdown", async (event) => {
  if (event.button !== 0) return;
  event.preventDefault();
  const bounds = await window.xinxin.toyBounds();
  start = { px: event.screenX, py: event.screenY, x: bounds.x, y: bounds.y };
  moved = false;
  toyEl.setPointerCapture(event.pointerId);
});

toyEl.addEventListener("pointermove", (event) => {
  if (!start) return;
  if (Math.abs(event.screenX - start.px) + Math.abs(event.screenY - start.py) > 4) moved = true;
  if (moved) {
    window.xinxin.toySetPosition(start.x + (event.screenX - start.px), start.y + (event.screenY - start.py));
  }
});

function endPointer() {
  if (moved) window.xinxin.toyDragEnd();
  start = null;
  moved = false;
}

toyEl.addEventListener("pointerup", endPointer);
toyEl.addEventListener("pointercancel", endPointer);
