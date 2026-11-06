"""Paint hanging/raised paws black to match the sitting pose.

Only the left/right body-run bulge is recolored, so scarf, face, and
tail stay cream.
"""
from __future__ import annotations

from pathlib import Path

import numpy as np
from PIL import Image, ImageFilter

ROOT = Path(__file__).resolve().parents[1]
ASSETS = ROOT / "assets"


def hsv_arr(rgb: np.ndarray) -> np.ndarray:
    return np.array(Image.fromarray(rgb.astype(np.uint8), "RGB").convert("HSV"))


def cat_bbox(alpha: np.ndarray) -> tuple[int, int, int, int]:
    ys, xs = np.where(alpha > 20)
    return int(xs.min()), int(ys.min()), int(xs.max()), int(ys.max())


def row_runs(row: np.ndarray) -> list[tuple[int, int, int]]:
    segs: list[tuple[int, int, int]] = []
    start = None
    for i, v in enumerate(row.tolist()):
        if v and start is None:
            start = i
        elif not v and start is not None:
            segs.append((start, i - 1, i - start))
            start = None
    if start is not None:
        segs.append((start, len(row) - 1, len(row) - start))
    return segs


def longest_run(row: np.ndarray) -> tuple[int, int, int] | None:
    segs = row_runs(row)
    if not segs:
        return None
    return max(segs, key=lambda s: s[2])


def sit_paw_color(path: Path) -> np.ndarray:
    arr = np.array(Image.open(path).convert("RGBA"))
    alpha = arr[:, :, 3]
    rgb = arr[:, :, :3].astype(np.float32)
    x0, y0, x1, y1 = cat_bbox(alpha)
    hsv = hsv_arr(arr[:, :, :3])
    hue = hsv[:, :, 0].astype(np.int16)
    sat = hsv[:, :, 1].astype(np.int16)
    val = hsv[:, :, 2].astype(np.int16)
    y = np.arange(arr.shape[0])[:, None]
    below = (y > y0 + (y1 - y0) * 0.70) & (alpha > 20)
    brown = (hue < 40) | (hue > 220)
    teal = (hue > 90) & (hue < 180) & (sat > 35)
    mask = below & brown & (val < 95) & (sat > 12) & ~teal
    if not mask.any():
        return np.array([46.0, 34.0, 28.0], dtype=np.float32)
    return rgb[mask].mean(axis=0)


def torso_edges(vis: np.ndarray, y0: int, y1: int) -> tuple[int, int]:
    bh = max(1, y1 - y0)

    def run_at(fy: float) -> tuple[int, int, int] | None:
        y = int(y0 + bh * fy)
        if y < 0 or y >= vis.shape[0]:
            return None
        run = longest_run(vis[y])
        if run is None or run[2] < 80:
            return None
        return run

    chest = run_at(0.50) or run_at(0.48)
    waist = run_at(0.64) or run_at(0.66)
    if chest is None and waist is None:
        xs = np.where(vis)[1]
        return int(xs.min()), int(xs.max())
    if chest is None:
        return waist[0], waist[1]
    if waist is None:
        return chest[0], chest[1]
    torso_l = waist[0] if chest[0] < waist[0] - 30 else chest[0]
    torso_r = waist[1] if chest[1] > waist[1] + 30 else chest[1]
    return int(torso_l), int(torso_r)


def front_held_mask(vis: np.ndarray, keep: np.ndarray, y0: int, y1: int) -> np.ndarray:
    """Paws on the front-facing held pose.

    The arms are a silhouette bulge on the torso, not a separate limb.
    Take the body line just above the arms, then paint each side only
    while that bulge stays continuous, so the tail (which sticks out
    again lower down) is left alone.
    """
    bh = max(1, y1 - y0)
    run = longest_run(vis[int(y0 + bh * 0.49)])
    if run is None:
        return np.zeros_like(vis)
    base_l, base_r = run[0], run[1]
    y_a0 = int(y0 + bh * 0.52)
    y_a1 = int(y0 + bh * 0.72)
    out = np.zeros_like(vis)

    def side(which: str) -> int:
        started = False
        last = -1
        for y in range(y_a0, y_a1 + 1):
            segs = row_runs(vis[y])
            if not segs:
                if started:
                    break
                continue
            if which == "left":
                edge = segs[0][0]
                depth = base_l - edge
                if depth > 4:
                    out[y, edge:base_l] = True
                    started = True
                    last = y
                elif started:
                    break
            else:
                edge = segs[-1][1]
                depth = edge - base_r
                if depth > 4:
                    out[y, base_r + 1 : edge + 1] = True
                    started = True
                    last = y
                elif started:
                    break
        return last

    side("left")
    side("right")
    return out & vis & keep


def hanging_mask(vis: np.ndarray, keep: np.ndarray, x0: int, y0: int, x1: int, y1: int) -> np.ndarray:
    bw = max(1, x1 - x0)
    bh = max(1, y1 - y0)
    torso_l, torso_r = torso_edges(vis, y0, y1)
    paw_w = max(38, int(bw * 0.09))
    max_bulge = max(48, int(bw * 0.13))
    out = np.zeros_like(vis)
    y_a0 = int(y0 + bh * 0.64)
    y_a1 = int(y0 + bh * 0.80)
    left_rows: list[int] = []
    right_rows: list[int] = []
    for y in range(y_a0, y_a1 + 1):
        run = longest_run(vis[y])
        if run is None:
            continue
        if 5 <= torso_l - run[0] <= max_bulge:
            left_rows.append(y)
        if 5 <= run[1] - torso_r <= max_bulge:
            right_rows.append(y)

    def lower(rows: list[int]) -> list[int]:
        if len(rows) < 6:
            return rows
        cut = rows[0] + int((rows[-1] - rows[0]) * 0.40)
        return [y for y in rows if y >= cut]

    for y in lower(left_rows):
        run = longest_run(vis[y])
        if run is not None:
            out[y, run[0] : min(torso_l, run[0] + paw_w)] = True
    for y in lower(right_rows):
        run = longest_run(vis[y])
        if run is not None:
            out[y, max(torso_r + 1, run[1] - paw_w) : run[1] + 1] = True
    return out & keep


def raised_mask(vis: np.ndarray, keep: np.ndarray, x0: int, y0: int, x1: int, y1: int) -> np.ndarray:
    bw = max(1, x1 - x0)
    bh = max(1, y1 - y0)
    head_lefts: list[int] = []
    for fy in (0.14, 0.18, 0.22, 0.26):
        run = longest_run(vis[int(y0 + bh * fy)])
        if run is not None:
            head_lefts.append(run[0])
    if not head_lefts:
        return np.zeros_like(vis)
    head_l = min(head_lefts)
    paw_w = max(70, int(bw * 0.16))
    paw_h = max(52, int(bh * 0.12))
    y_r0 = int(y0 + bh * 0.28)
    y_r1 = int(y0 + bh * 0.52)
    min_x = 10**9
    min_y = 0
    for y in range(y_r0, y_r1 + 1):
        segs = row_runs(vis[y])
        if not segs:
            continue
        body = max(segs, key=lambda s: s[2])
        left = body[0]
        for x_a, x_b, width in segs:
            if width >= 28 and x_b < body[0] - 2:
                left = min(left, x_a)
        if left < min_x:
            min_x = left
            min_y = y
    if min_x >= head_l - 18:
        return np.zeros_like(vis)
    out = np.zeros_like(vis)
    out[max(0, min_y - paw_h) : min_y + paw_h + 1, min_x : min_x + paw_w] = True
    return out & keep & vis


def pose_kind(name: str) -> str:
    n = name.lower()
    for key in ("walk", "wave", "talk", "held", "idle", "poke", "play"):
        if f"-{key}" in n:
            return key
    return "other"


def hand_mask(arr: np.ndarray, name: str) -> np.ndarray:
    alpha = arr[:, :, 3]
    vis = alpha > 20
    hsv = hsv_arr(arr[:, :, :3])
    hue = hsv[:, :, 0].astype(np.int16)
    sat = hsv[:, :, 1].astype(np.int16)
    teal = (hue > 88) & (hue < 182) & (sat > 32) & vis
    red = ((hue < 16) | (hue > 245)) & (sat > 70) & vis
    keep = vis & ~teal & ~red
    x0, y0, x1, y1 = cat_bbox(alpha)
    kind = pose_kind(name)
    mask = np.zeros(arr.shape[:2], dtype=bool)
    if kind == "held":
        mask |= front_held_mask(vis, vis & ~teal, y0, y1)
        lum = 0.299 * arr[:, :, 0] + 0.587 * arr[:, :, 1] + 0.114 * arr[:, :, 2]
        claw = (lum < 78) & vis & ~teal
        grown = np.array(Image.fromarray((mask.astype(np.uint8) * 255)).filter(ImageFilter.MaxFilter(21))) > 0
        mask |= grown & claw
    elif kind in {"idle", "wave", "talk", "poke", "play", "walk"}:
        mask |= hanging_mask(vis, keep, x0, y0, x1, y1)
    if kind == "wave":
        mask |= raised_mask(vis, keep, x0, y0, x1, y1)
    return mask & keep


def recolor(src: Path, dest: Path, target: np.ndarray) -> int:
    arr = np.array(Image.open(src).convert("RGBA"))
    rgb = arr[:, :, :3].astype(np.float32)
    mask = hand_mask(arr, src.name)
    count = int(mask.sum())
    if count < 120:
        print(f"  skip {src.name}: {count}px")
        return count
    lum = 0.299 * rgb[:, :, 0] + 0.587 * rgb[:, :, 1] + 0.114 * rgb[:, :, 2]
    median = float(np.median(lum[mask]))
    target_lum = float(0.299 * target[0] + 0.587 * target[1] + 0.114 * target[2])
    chroma = target / max(target_lum, 1.0)
    scale = np.clip(lum / max(median, 1.0), 0.55, 1.18)
    painted = np.clip((target_lum * scale)[:, :, None] * chroma[None, None, :], 0, 255)
    blur = 2.0 if "held" in src.name else 1.0
    feather = (
        np.array(Image.fromarray((mask.astype(np.uint8) * 255)).filter(ImageFilter.GaussianBlur(radius=blur))).astype(
            np.float32
        )
        / 255.0
    )
    out = rgb * (1.0 - feather[:, :, None]) + painted * feather[:, :, None]
    arr[:, :, :3] = np.clip(out, 0, 255).astype(np.uint8)
    dest.parent.mkdir(parents=True, exist_ok=True)
    Image.fromarray(arr, "RGBA").save(dest)
    print(f"  {src.name}: {count}px")
    return count


def main() -> None:
    import sys

    preview = "--preview" in sys.argv
    only = [a for a in sys.argv[1:] if not a.startswith("--")]
    boy_t = sit_paw_color(ASSETS / "boy-sit.png")
    girl_t = sit_paw_color(ASSETS / "girl-sit.png")
    print("sit", boy_t.round(1), girl_t.round(1))
    names = only or [
        p.name
        for p in sorted(ASSETS.glob("boy-*.png")) + sorted(ASSETS.glob("girl-*.png"))
        if any(k in p.stem for k in ("idle", "walk", "wave", "talk", "held", "poke", "play"))
        and "cell" not in p.name
    ]
    out_root = ASSETS / "_hand_out" if preview else ASSETS
    for name in names:
        src = ASSETS / name
        if not src.exists():
            continue
        recolor(src, out_root / name, girl_t if name.startswith("girl-") else boy_t)


if __name__ == "__main__":
    main()
