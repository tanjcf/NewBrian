from pathlib import Path
import importlib.util

import numpy as np
from PIL import Image

ROOT = Path(__file__).resolve().parents[1]
ASSETS = ROOT / "assets"
SRC_DIR = Path(r"C:\Users\Administrator\.cursor\projects\C-workrpase-BRAIN\assets")

SPEC = importlib.util.spec_from_file_location("key_magenta", ROOT / "scripts" / "key-magenta.py")
KEY = importlib.util.module_from_spec(SPEC)
SPEC.loader.exec_module(KEY)

NORM_SPEC = importlib.util.spec_from_file_location("normalize_sprites", ROOT / "scripts" / "normalize-sprites.py")
NORM = importlib.util.module_from_spec(NORM_SPEC)
NORM_SPEC.loader.exec_module(NORM)

SHEETS = [
    (SRC_DIR / "xinxin-boy-tail-wag-4.jpg", "boy-walk"),
    (SRC_DIR / "xinxin-girl-tail-wag-4.jpg", "girl-walk"),
    (SRC_DIR / "xinxin-boy-idle-tail-4.jpg", "boy-idle"),
    (SRC_DIR / "xinxin-girl-idle-tail-4.jpg", "girl-idle"),
]

STRIDE_SHEETS = [
    (SRC_DIR / "xinxin-boy-walk-tailright.jpg", "boy-walk"),
    (SRC_DIR / "xinxin-girl-walk-tailright.jpg", "girl-walk"),
]

HELD_SHEETS = [
    (SRC_DIR / "xinxin-boy-held-4.jpg", "boy-held"),
    (SRC_DIR / "xinxin-girl-held-4.jpg", "girl-held"),
]

CARE_SHEETS = [
    (SRC_DIR / "xinxin-boy-eat-4.jpg", "boy-eat"),
    (SRC_DIR / "xinxin-boy-bath-4.jpg", "boy-bath"),
    (SRC_DIR / "xinxin-boy-play-4.jpg", "boy-play"),
    (SRC_DIR / "xinxin-boy-sleep-4.jpg", "boy-sleep"),
    (SRC_DIR / "xinxin-girl-eat-4.jpg", "girl-eat"),
    (SRC_DIR / "xinxin-girl-bath-4.jpg", "girl-bath"),
    (SRC_DIR / "xinxin-girl-play-4.jpg", "girl-play"),
    (SRC_DIR / "xinxin-girl-sleep-4.jpg", "girl-sleep"),
]

GROOM_SHEETS = [
    (SRC_DIR / "xinxin-boy-lick-4.jpg", "boy-lick"),
    (SRC_DIR / "xinxin-boy-scratch-4.jpg", "boy-scratch"),
    (SRC_DIR / "xinxin-girl-lick-4.jpg", "girl-lick"),
    (SRC_DIR / "xinxin-girl-scratch-4.jpg", "girl-scratch"),
]


def split_sheet(src: Path, even: bool = False, overlap: float = 0.0) -> list[Image.Image]:
    img = Image.open(src).convert("RGBA")
    arr = np.array(img).astype(np.float32)
    r, g, b = arr[:, :, 0], arr[:, :, 1], arr[:, :, 2]
    mag = np.minimum(r, b) - g
    fg = mag < 36
    cols = fg.any(axis=0)
    runs = []
    start = None
    for i, on in enumerate(cols):
        if on and start is None:
            start = i
        elif not on and start is not None:
            if i - start > 24:
                runs.append((start, i))
            start = None
    if start is not None and img.width - start > 24:
        runs.append((start, img.width))
    if even or len(runs) < 4:
        w = img.width
        extra = int(round((w / 4) * max(0.0, overlap)))
        runs = [
            (int(w * i / 4), min(w, int(w * (i + 1) / 4) + extra))
            for i in range(4)
        ]
    else:
        runs = sorted(runs, key=lambda item: item[1] - item[0], reverse=True)[:4]
        runs.sort(key=lambda item: item[0])
    pad = 4
    cells = []
    for x0, x1 in runs:
        left = max(0, x0 - pad)
        right = min(img.width, x1 + pad)
        cells.append(img.crop((left, 0, right, img.height)))
    return cells


def keep_main_cat(path: Path) -> None:
    arr = np.array(Image.open(path).convert("RGBA"))
    alpha = arr[:, :, 3] > 10
    h, w = alpha.shape
    labels = np.zeros((h, w), dtype=np.int32)
    current = 0
    sizes = [0]
    parent = [0]

    def find(i: int) -> int:
        while parent[i] != i:
            parent[i] = parent[parent[i]]
            i = parent[i]
        return i

    def union(a: int, b: int) -> None:
        ra, rb = find(a), find(b)
        if ra == rb:
            return
        parent[rb] = ra
        sizes[ra] += sizes[rb]
        sizes[rb] = 0

    for y in range(h):
        row = alpha[y]
        prev = labels[y - 1] if y else None
        for x in range(w):
            if not row[x]:
                continue
            up = prev[x] if prev is not None else 0
            left = labels[y, x - 1] if x else 0
            if up and left:
                labels[y, x] = up
                union(up, left)
            elif up:
                labels[y, x] = up
            elif left:
                labels[y, x] = left
            else:
                current += 1
                parent.append(current)
                sizes.append(1)
                labels[y, x] = current

    if current == 0:
        return
    roots = [find(i) if i else 0 for i in range(current + 1)]
    counts = np.zeros(current + 1, dtype=np.int32)
    for i in range(1, current + 1):
        counts[roots[i]] += sizes[i] if parent[i] == i else 0
    # recount from labels for safety
    flat = labels.reshape(-1)
    mapped = np.array([roots[v] if v else 0 for v in range(current + 1)], dtype=np.int32)
    compact = mapped[labels]
    counts = np.bincount(compact.reshape(-1), minlength=current + 1)
    counts[0] = 0
    main = int(counts.argmax())
    ys, xs = np.where(compact == main)
    x0, x1 = int(xs.min()), int(xs.max())
    y0, y1 = int(ys.min()), int(ys.max())
    keep = compact == main
    for lab in range(1, current + 1):
        if lab == main or counts[lab] == 0:
            continue
        iys, ixs = np.where(compact == lab)
        cx, cy = float(ixs.mean()), float(iys.mean())
        inside = (x0 - 36) <= cx <= (x1 + 36) and (y0 - 36) <= cy <= (y1 + 36)
        edge = int(ixs.min()) <= 6 or int(ixs.max()) >= w - 7
        if inside and not edge:
            keep |= compact == lab
        elif inside and counts[lab] >= 120 and not (edge and counts[lab] < counts[main] * 0.05):
            keep |= compact == lab
    arr[:, :, 3] = np.where(keep, arr[:, :, 3], 0)
    arr[:, :, 0] = np.where(keep, arr[:, :, 0], 0)
    arr[:, :, 1] = np.where(keep, arr[:, :, 1], 0)
    arr[:, :, 2] = np.where(keep, arr[:, :, 2], 0)
    Image.fromarray(arr, "RGBA").save(path)


def process(sheets: list[tuple[Path, str]], tmp_name: str, even: bool = False, held: bool = False) -> None:
    tmp = ROOT / "assets" / tmp_name
    tmp.mkdir(parents=True, exist_ok=True)
    for src, prefix in sheets:
        cells = split_sheet(src, even=even)
        print(src.name, "cells", len(cells), "->", prefix)
        for i, cell in enumerate(cells, start=1):
            raw = tmp / f"{prefix}-cell{i}.png"
            cell.save(raw)
            dest = ASSETS / f"{prefix}{i}.png"
            KEY.key_magenta(raw, dest)
            keep_main_cat(dest)
            if held:
                NORM.normalize_held(dest)
            else:
                NORM.normalize(dest)


def main() -> None:
    import sys

    if "care" in sys.argv:
        process(CARE_SHEETS, "_care_cells")
        return
    if "groom" in sys.argv:
        process(GROOM_SHEETS, "_groom_cells", even=True)
        return
    if "held" in sys.argv:
        process(HELD_SHEETS, "_held_cells", even=True, held=True)
        return
    if "stride" in sys.argv:
        process(STRIDE_SHEETS, "_stride_cells", even=True, held=True)
        return
    process(SHEETS, "_walk_cells")


if __name__ == "__main__":
    main()
