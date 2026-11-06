"""Build walk 1-4 from a 4-panel sheet whose tail stays on the right.

Whole-frame flips of contact/pass also mirror the tail, so it jumps
across the body. These sheets keep the tail on the viewer's right and
only S-curve it while the feet change.
"""
from collections import deque
from importlib.util import module_from_spec, spec_from_file_location
from pathlib import Path

import numpy as np
from PIL import Image, ImageFilter

ROOT = Path(__file__).resolve().parents[1]
ASSETS = ROOT / "assets"
SRC_DIR = Path(r"C:\Users\Administrator\.cursor\projects\C-workrpase-BRAIN\assets")
TMP = ASSETS / "_taillock_cells"

SHEETS = [
    (SRC_DIR / "xinxin-boy-walk-stride4.jpg", "boy-walk"),
    (SRC_DIR / "xinxin-girl-walk-stride4.jpg", "girl-walk"),
]

HELD_SHEETS = [
    (SRC_DIR / "xinxin-boy-held-4.jpg", "boy-held"),
    (SRC_DIR / "xinxin-girl-held-4.jpg", "girl-held"),
]


def load_module(name: str, path: Path):
    spec = spec_from_file_location(name, path)
    mod = module_from_spec(spec)
    spec.loader.exec_module(mod)
    return mod


SPLIT = load_module("split_walk_sheet", ROOT / "scripts" / "split-walk-sheet.py")
NORM = load_module("normalize_sprites", ROOT / "scripts" / "normalize-sprites.py")


def flood(seed_mask: np.ndarray, allowed: np.ndarray) -> np.ndarray:
    h, w = allowed.shape
    out = np.zeros_like(allowed, dtype=bool)
    q = deque()
    sy, sx = np.where(seed_mask & allowed)
    for y, x in zip(sy.tolist(), sx.tolist()):
        out[y, x] = True
        q.append((y, x))
    while q:
        y, x = q.popleft()
        for ny, nx in ((y - 1, x), (y + 1, x), (y, x - 1), (y, x + 1)):
            if 0 <= ny < h and 0 <= nx < w and allowed[ny, nx] and not out[ny, nx]:
                out[ny, nx] = True
                q.append((ny, nx))
    return out


def key_pink(src: Path, dst: Path) -> None:
    arr = np.array(Image.open(src).convert("RGBA")).astype(np.float32)
    r, g, b = arr[:, :, 0], arr[:, :, 1], arr[:, :, 2]
    # Rose / hot-pink screen: red+blue, almost no green. Red bibs stay
    # (blue too low); cream fur stays (green too high).
    likely_bg = (
        (r > 150)
        & (g < 90)
        & (b > 55)
        & ((r - g) > 70)
        & (b > g * 0.80)
        & (r + b > g * 3.4)
    )
    h, w = likely_bg.shape
    seed = np.zeros_like(likely_bg)
    seed[:6, :] = True
    seed[-6:, :] = True
    seed[:, :6] = True
    seed[:, -6:] = True
    # Only eat screen connected to the frame edge so inner ears, blush,
    # and the tail curl stay intact.
    bg = flood(seed, likely_bg)
    if bg.mean() < 0.20:
        bg = likely_bg
    img = Image.fromarray((bg.astype(np.uint8) * 255), "L")
    bg_soft = np.array(img.filter(ImageFilter.GaussianBlur(radius=1.6))).astype(np.float32) / 255.0
    alpha = np.clip(1.0 - bg_soft, 0.0, 1.0)
    alpha = np.where(alpha < 0.08, 0.0, alpha)

    spill = np.clip(np.minimum(r, b) - g, 0.0, None)
    factor = np.clip(spill / 90.0, 0.0, 1.0) * (alpha < 0.92)
    r2 = np.clip(r - spill * 0.75 * factor, 0, 255)
    b2 = np.clip(b - spill * 0.55 * factor, 0, 255)
    out = np.stack(
        [
            np.where(alpha == 0.0, 0.0, r2),
            np.where(alpha == 0.0, 0.0, g),
            np.where(alpha == 0.0, 0.0, b2),
            alpha * 255.0,
        ],
        axis=2,
    ).clip(0, 255).astype(np.uint8)
    ys, xs = np.where(out[:, :, 3] > 10)
    if len(xs) == 0:
        raise SystemExit(f"no foreground: {src}")
    pad = 10
    x0, x1 = max(0, int(xs.min()) - pad), min(out.shape[1], int(xs.max()) + pad + 1)
    y0, y1 = max(0, int(ys.min()) - pad), min(out.shape[0], int(ys.max()) + pad + 1)
    Image.fromarray(out[y0:y1, x0:x1], "RGBA").save(dst)
    print("keyed", dst.name, "bg", round(float(bg.mean()), 3), "fg", int((out[:, :, 3] > 10).sum()))


def process_sheet(src: Path, prefix: str, tmp: Path, overlap: float = 0.22) -> None:
    cells = SPLIT.split_sheet(src, even=True, overlap=overlap)
    print(src.name, "cells", len(cells), "overlap", overlap)
    for i, cell in enumerate(cells, start=1):
        raw = tmp / f"{prefix}-cell{i}.png"
        cell.save(raw)
        dest = ASSETS / f"{prefix}{i}.png"
        key_pink(raw, dest)
        SPLIT.keep_main_cat(dest)
        NORM.normalize_held(dest)
        print("  ready", dest.name)


def process() -> None:
    TMP.mkdir(parents=True, exist_ok=True)
    paint = load_module("paint_forehead_hearts", ROOT / "scripts" / "paint-forehead-hearts.py")
    for src, prefix in SHEETS:
        process_sheet(src, prefix, TMP)
    held_tmp = ASSETS / "_held_cells"
    held_tmp.mkdir(parents=True, exist_ok=True)
    for src, prefix in HELD_SHEETS:
        process_sheet(src, prefix, held_tmp, overlap=0.04)
    for name in ("boy-walk1.png", "boy-walk2.png", "boy-walk3.png", "boy-walk4.png"):
        paint.paint(ASSETS / name, False)
    for name in ("boy-held1.png", "boy-held4.png"):
        paint.paint(ASSETS / name, False)
    for name in ("girl-walk1.png", "girl-walk2.png", "girl-walk3.png", "girl-walk4.png"):
        path = ASSETS / name
        if path.exists():
            paint.paint(path, True)
    for name in ("girl-held1.png", "girl-held4.png"):
        path = ASSETS / name
        if path.exists():
            paint.paint(path, True)


def main() -> None:
    process()


if __name__ == "__main__":
    main()
