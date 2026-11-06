from pathlib import Path

import numpy as np
from PIL import Image

ROOT = Path(__file__).resolve().parents[1]
ASSETS = ROOT / "assets"
CANVAS_W = 760
CANVAS_H = 920
FOOT_Y = 898
# Grounded poses match the held-doll width (~420px). Held/air stay taller.
TARGET_H = 530
HELD_TARGET_H = 780
MAX_W = 700
POSES = [
    "idle", "sit", "poke", "eat", "bath", "play", "talk", "held",
    "walk1", "walk2", "walk3", "walk4", "wave"
]


def place_on_canvas(resized: Image.Image, cx: int) -> tuple[Image.Image, int, int]:
    margin = 16
    rw, rh = resized.size
    max_w = CANVAS_W - 2 * margin
    if rw > max_w:
        scale = max_w / rw
        resized = resized.resize(
            (max(1, int(round(rw * scale))), max(1, int(round(rh * scale)))),
            Image.Resampling.LANCZOS,
        )
        cx = int(round(cx * scale))
        rw, rh = resized.size
    x = CANVAS_W // 2 - cx
    y = FOOT_Y - rh
    if y < 0:
        y = 0
    x = min(max(x, margin), CANVAS_W - margin - rw)
    canvas = Image.new("RGBA", (CANVAS_W, CANVAS_H), (0, 0, 0, 0))
    canvas.paste(resized, (x, y), resized)
    return canvas, x, rw


def normalize(path: Path, target_h: int | None = None) -> None:
    arr = np.array(Image.open(path).convert("RGBA"))
    alpha = arr[:, :, 3] > 10
    ys, xs = np.where(alpha)
    if len(xs) == 0:
        print("skip empty", path.name)
        return
    x0, y0, x1, y1 = int(xs.min()), int(ys.min()), int(xs.max()), int(ys.max())
    crop = Image.fromarray(arr[y0:y1 + 1, x0:x1 + 1], "RGBA")
    bw, bh = crop.size
    goal = TARGET_H if target_h is None else target_h
    scale = goal / bh
    if bw * scale > MAX_W:
        scale = MAX_W / bw
    size = (max(1, int(round(bw * scale))), max(1, int(round(bh * scale))))
    resized = crop.resize(size, Image.Resampling.LANCZOS)
    rarr = np.array(resized)
    ralpha = rarr[:, :, 3] > 10
    rys, rxs = np.where(ralpha)
    foot_y = int(rys.max())
    band = rys >= foot_y - max(14, int(size[1] * 0.08))
    paws = band & (rxs < int(size[0] * 0.74))
    foot_cx = int(round(rxs[paws].mean())) if paws.any() else (
        int(round(rxs[band].mean())) if band.any() else size[0] // 2
    )
    canvas, x, rw = place_on_canvas(resized, foot_cx)
    canvas.save(path)
    print(path.name, "->", canvas.size, "cat", (rw, canvas.size[1]), "footx", foot_cx, "x", x)


def normalize_held(path: Path) -> None:
    arr = np.array(Image.open(path).convert("RGBA"))
    alpha = arr[:, :, 3] > 10
    ys, xs = np.where(alpha)
    if len(xs) == 0:
        print("skip empty", path.name)
        return
    x0, y0, x1, y1 = int(xs.min()), int(ys.min()), int(xs.max()), int(ys.max())
    crop = Image.fromarray(arr[y0:y1 + 1, x0:x1 + 1], "RGBA")
    bw, bh = crop.size
    scale = HELD_TARGET_H / bh
    if bw * scale > MAX_W:
        scale = MAX_W / bw
    size = (max(1, int(round(bw * scale))), max(1, int(round(bh * scale))))
    resized = crop.resize(size, Image.Resampling.LANCZOS)
    rarr = np.array(resized)
    ralpha = rarr[:, :, 3] > 10
    rys, rxs = np.where(ralpha)
    body = rys < int(size[1] * 0.62)
    body_cx = int(round(rxs[body].mean())) if body.any() else size[0] // 2
    canvas, x, rw = place_on_canvas(resized, body_cx)
    canvas.save(path)
    print(path.name, "held", canvas.size, "cat", (rw, size[1]), "bodyx", body_cx, "x", x)


AIR_KEYS = ("held", "scared", "chute")


def shrink_grounded() -> None:
    for path in sorted(ASSETS.glob("*.png")):
        stem = path.stem
        if not (stem.startswith("boy-") or stem.startswith("girl-")):
            continue
        if any(key in stem for key in AIR_KEYS):
            continue
        normalize(path)


def main() -> None:
    import sys
    if "grounded" in sys.argv:
        shrink_grounded()
        return
    for gender in ("boy", "girl"):
        for pose in POSES:
            path = ASSETS / f"{gender}-{pose}.png"
            if path.exists():
                normalize(path)


if __name__ == "__main__":
    main()
