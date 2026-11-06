"""Recolor walk-frame paws to match sitting black paws."""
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


def dilate(mask: np.ndarray, n: int = 3) -> np.ndarray:
    out = mask.copy()
    h, w = mask.shape
    for _ in range(n):
        padded = np.pad(out, 1)
        nxt = np.zeros_like(out)
        for dy in (-1, 0, 1):
            for dx in (-1, 0, 1):
                nxt |= padded[1 + dy : h + 1 + dy, 1 + dx : w + 1 + dx]
        out = nxt
    return out


def erode(mask: np.ndarray, n: int = 2) -> np.ndarray:
    return ~dilate(~mask, n)


def drop_small(mask: np.ndarray, min_px: int = 500) -> np.ndarray:
    h, w = mask.shape
    labels = np.zeros((h, w), dtype=np.int32)
    parent = [0]
    current = 0

    def find(i: int) -> int:
        while parent[i] != i:
            parent[i] = parent[parent[i]]
            i = parent[i]
        return i

    def union(a: int, b: int) -> None:
        ra, rb = find(a), find(b)
        if ra != rb:
            parent[rb] = ra

    for y in range(h):
        for x in range(w):
            if not mask[y, x]:
                continue
            up = labels[y - 1, x] if y else 0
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
                labels[y, x] = current

    if current == 0:
        return mask
    roots = np.array([find(i) if i else 0 for i in range(current + 1)], dtype=np.int32)
    mapped = roots[labels]
    counts = np.bincount(mapped.reshape(-1), minlength=current + 1)
    keep_ids = np.where(counts >= min_px)[0]
    keep_ids = keep_ids[keep_ids > 0]
    return np.isin(mapped, keep_ids)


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
    mask = below & brown & (val < 95) & (sat > 15) & ~teal
    mask = dilate(erode(mask, 1), 1)
    return rgb[mask].mean(axis=0)


def walk_paw_mask(arr: np.ndarray) -> np.ndarray:
    alpha = arr[:, :, 3]
    x0, y0, x1, y1 = cat_bbox(alpha)
    bw = max(1, x1 - x0)
    bh = max(1, y1 - y0)
    hsv = hsv_arr(arr[:, :, :3])
    hue = hsv[:, :, 0].astype(np.int16)
    sat = hsv[:, :, 1].astype(np.int16)
    val = hsv[:, :, 2].astype(np.int16)
    y = np.arange(arr.shape[0])[:, None]
    x = np.arange(arr.shape[1])[None, :]
    below = (y > y0 + bh * 0.50) & (alpha > 20)
    brown = (hue < 30) | (hue > 232)
    teal = dilate((hue > 88) & (hue < 182) & (sat > 32) & (alpha > 20), 4)
    seed = below & brown & (sat > 42) & (val < 118) & ~teal
    seed = dilate(erode(seed, 1), 1)
    seed = drop_small(seed, 350)

    h, w = seed.shape
    labels = np.zeros((h, w), dtype=np.int32)
    parent = [0]
    current = 0

    def find(i: int) -> int:
        while parent[i] != i:
            parent[i] = parent[parent[i]]
            i = parent[i]
        return i

    def union(a: int, b: int) -> None:
        ra, rb = find(a), find(b)
        if ra != rb:
            parent[rb] = ra

    ys, xs = np.where(seed)
    for yi, xi in zip(ys.tolist(), xs.tolist()):
        up = labels[yi - 1, xi] if yi else 0
        left = labels[yi, xi - 1] if xi else 0
        if up and left:
            labels[yi, xi] = up
            union(up, left)
        elif up:
            labels[yi, xi] = up
        elif left:
            labels[yi, xi] = left
        else:
            current += 1
            parent.append(current)
            labels[yi, xi] = current

    keep = np.zeros_like(seed)
    if current:
        roots = np.array([find(i) if i else 0 for i in range(current + 1)], dtype=np.int32)
        mapped = roots[labels]
        for lab in np.unique(mapped):
            if lab == 0:
                continue
            my, mx = np.where(mapped == lab)
            area = my.size
            if area < 400:
                continue
            cx = (float(mx.mean()) - x0) / bw
            cy = (float(my.mean()) - y0) / bh
            box_w = max(1, int(mx.max()) - int(mx.min()) + 1)
            box_h = max(1, int(my.max()) - int(my.min()) + 1)
            compact = area / float(box_w * box_h)
            if compact < 0.28:
                continue
            foot = cy > 0.76
            left_hand = 0.50 <= cy <= 0.78 and cx < 0.38
            right_hand = 0.50 <= cy <= 0.78 and 0.58 <= cx <= 0.88
            if foot or left_hand or right_hand:
                keep[mapped == lab] = True

    pad = below & brown & (sat > 28) & (val < 220) & ~teal
    mask = dilate(keep, 2) & pad
    mask = drop_small(mask, 500)
    return mask


def recolor(src: Path, dest: Path, target: np.ndarray) -> None:
    arr = np.array(Image.open(src).convert("RGBA"))
    rgb = arr[:, :, :3].astype(np.float32)
    mask = walk_paw_mask(arr)
    lum = 0.299 * rgb[:, :, 0] + 0.587 * rgb[:, :, 1] + 0.114 * rgb[:, :, 2]
    paw_lum = lum[mask]
    median = float(np.median(paw_lum)) if paw_lum.size else 60.0
    target_lum = float(0.299 * target[0] + 0.587 * target[1] + 0.114 * target[2])
    chroma = target / max(target_lum, 1.0)
    scale = np.clip(lum / max(median, 1.0), 0.48, 1.18)
    new_lum = target_lum * scale
    painted = new_lum[:, :, None] * chroma[None, None, :]
    painted = np.clip(painted, 0, 255)

    feather = np.array(
        Image.fromarray((mask.astype(np.uint8) * 255)).filter(ImageFilter.GaussianBlur(radius=1.4))
    ).astype(np.float32) / 255.0
    blend = feather[:, :, None]
    out = rgb * (1.0 - blend) + painted * blend
    arr[:, :, :3] = np.clip(out, 0, 255).astype(np.uint8)
    Image.fromarray(arr, "RGBA").save(dest)
    print(dest.name, "paws", int(mask.sum()), "target", target.round(1))


def main() -> None:
    boy_t = sit_paw_color(ASSETS / "boy-sit.png")
    girl_t = sit_paw_color(ASSETS / "girl-sit.png")
    print("sit paw rgb", boy_t.round(1), girl_t.round(1))
    for name in ("boy-walk1.png", "boy-walk2.png", "boy-walk3.png", "boy-walk4.png"):
        recolor(ASSETS / name, ASSETS / name, boy_t)
    for name in ("girl-walk1.png", "girl-walk2.png", "girl-walk3.png", "girl-walk4.png"):
        recolor(ASSETS / name, ASSETS / name, girl_t)


if __name__ == "__main__":
    main()
