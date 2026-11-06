"""Replace the forehead circle with a heart: boy black, girl pink."""
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw, ImageFilter

ROOT = Path(__file__).resolve().parents[1]
ASSETS = ROOT / "assets"

BOY_RGB = np.array([46.0, 34.0, 28.0], dtype=np.float32)
GIRL_RGB = np.array([236.0, 118.0, 148.0], dtype=np.float32)


def dilate(mask: np.ndarray, n: int) -> np.ndarray:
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


def cat_bbox(alpha: np.ndarray) -> tuple[int, int, int, int]:
    ys, xs = np.where(alpha > 20)
    return int(xs.min()), int(ys.min()), int(xs.max()), int(ys.max())


def components(mask: np.ndarray) -> list[np.ndarray]:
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

    ys, xs = np.where(mask)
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
    if current == 0:
        return []
    roots = np.array([find(i) if i else 0 for i in range(current + 1)], dtype=np.int32)
    mapped = roots[labels]
    blobs = []
    for lab in np.unique(mapped):
        if lab == 0:
            continue
        blobs.append(mapped == lab)
    return blobs


def heart_points(cx: float, cy: float, width: float) -> list[tuple[float, float]]:
    t = np.linspace(0.0, 2.0 * np.pi, 220)
    x = 16.0 * np.sin(t) ** 3
    y = 13.0 * np.cos(t) - 5.0 * np.cos(2.0 * t) - 2.0 * np.cos(3.0 * t) - np.cos(4.0 * t)
    k = width / 32.0
    return list(zip(cx + x * k, cy - y * k))


def ear_anchor(alpha: np.ndarray, x0: int, y0: int, x1: int, y1: int) -> tuple[float, float, float]:
    h = max(1, y1 - y0)
    w = max(1, x1 - x0)
    top = np.full(alpha.shape[1], alpha.shape[0], dtype=np.int32)
    for x in range(x0, x1 + 1):
        col = np.where(alpha[:, x] > 20)[0]
        if col.size:
            top[x] = int(col.min())
    kernel = 9
    smooth = top.astype(np.float32).copy()
    for x in range(x0, x1 + 1):
        a = max(x0, x - kernel)
        b = min(x1, x + kernel)
        smooth[x] = float(top[a : b + 1].mean())
    span = max(18, int(w * 0.16))
    peaks = []
    for x in range(x0 + 8, x1 - 7):
        if smooth[x] <= smooth[x - 1] and smooth[x] <= smooth[x + 1]:
            if not peaks or x - peaks[-1][0] > span:
                peaks.append((x, smooth[x]))
            elif smooth[x] < peaks[-1][1]:
                peaks[-1] = (x, smooth[x])
    peaks.sort(key=lambda item: item[1])
    if len(peaks) >= 2:
        left, right = sorted(peaks[:2], key=lambda item: item[0])
        cx = (left[0] + right[0]) / 2.0
        cy = (left[1] + right[1]) / 2.0 + h * 0.085
        scale = max(16.0, min(42.0, (right[0] - left[0]) * 0.22))
        return cx, cy, scale
    return x0 + w * 0.48, y0 + h * 0.16, max(18.0, h * 0.055)


def boy_spot(arr: np.ndarray, x0: int, y0: int, x1: int, y1: int) -> tuple[float, float, float] | None:
    h = max(1, y1 - y0)
    w = max(1, x1 - x0)
    rgb = arr[:, :, :3].astype(np.float32)
    lum = rgb.mean(axis=2)
    alpha = arr[:, :, 3]
    yy0, yy1 = y0 + int(h * 0.04), y0 + int(h * 0.40)
    xx0, xx1 = x0 + int(w * 0.22), x0 + int(w * 0.72)
    band = np.zeros(alpha.shape, dtype=bool)
    band[yy0:yy1, xx0:xx1] = True
    dark = band & (alpha > 20) & (lum < 62)
    best = None
    best_score = -1.0
    face_cx = x0 + w * 0.46
    for blob in components(dark):
        area = int(blob.sum())
        if area < 280 or area > 9000:
            continue
        ys, xs = np.where(blob)
        bw = int(xs.max() - xs.min() + 1)
        bh = int(ys.max() - ys.min() + 1)
        compact = area / float(max(1, bw * bh))
        if compact < 0.32 or bw > w * 0.28 or bh > h * 0.18:
            continue
        cx = float(xs.mean())
        cy = float(ys.mean())
        score = area * compact / (1.0 + abs(cx - face_cx) / (w * 0.12))
        if score > best_score:
            best_score = score
            scale = max(bw, bh) * 0.62
            best = (cx, cy, scale, blob)
    if not best:
        return None
    return best[0], best[1], best[2], best[3]


def paint(path: Path, girl: bool) -> None:
    img = Image.open(path).convert("RGBA")
    arr = np.array(img)
    alpha = arr[:, :, 3]
    if not (alpha > 20).any():
        return
    x0, y0, x1, y1 = cat_bbox(alpha)
    rgb = arr[:, :, :3].astype(np.float32)
    spot_blob = None
    if girl:
        cx, cy, scale = ear_anchor(alpha, x0, y0, x1, y1)
        color = GIRL_RGB
    else:
        found = boy_spot(arr, x0, y0, x1, y1)
        if found:
            cx, cy, scale, spot_blob = found
        else:
            cx, cy, scale = ear_anchor(alpha, x0, y0, x1, y1)
        color = BOY_RGB
    width = float(np.clip(scale * (1.28 if girl else 1.85), 32.0, 64.0))
    if spot_blob is not None:
        ys, xs = np.where(spot_blob)
        cx = float(xs.mean())
        cy = float(ys.min() + (ys.max() - ys.min()) * 0.40)
        cover = dilate(spot_blob, 5)
        lum = rgb.mean(axis=2)
        ring = dilate(cover, 8) & ~cover & (alpha > 20) & (lum > 150)
        fur = rgb[ring].mean(axis=0) if ring.any() else np.array([232.0, 214.0, 196.0], dtype=np.float32)
        feather = np.array(
            Image.fromarray((cover.astype(np.uint8) * 255)).filter(ImageFilter.GaussianBlur(radius=2.2))
        ).astype(np.float32) / 255.0
        rgb = rgb * (1.0 - feather[:, :, None]) + fur[None, None, :] * feather[:, :, None]
        img = Image.fromarray(np.clip(np.dstack([rgb, arr[:, :, 3]]), 0, 255).astype(np.uint8), "RGBA")
    if not girl:
        cy -= width * 0.08
    overlay = Image.new("RGBA", img.size, (0, 0, 0, 0))
    draw = ImageDraw.Draw(overlay)
    fill = tuple(int(v) for v in color) + (255,)
    shadow = tuple(max(0, int(v * 0.55)) for v in color) + (255,)
    highlight = (
        min(255, int(color[0] + 52)),
        min(255, int(color[1] + 44)),
        min(255, int(color[2] + 40)),
        220,
    )
    pts = heart_points(cx, cy, width)
    draw.polygon([(x + 0.5, y + 0.7) for x, y in pts], fill=shadow)
    draw.polygon(pts, fill=fill)
    draw.polygon(heart_points(cx - width * 0.08, cy - width * 0.14, width * 0.34), fill=highlight)
    overlay = overlay.filter(ImageFilter.GaussianBlur(radius=0.45))
    composed = Image.alpha_composite(img, overlay)
    composed.save(path)
    print(path.name, "girl" if girl else "boy", "xy", round(cx), round(cy), "w", round(width, 1))


def main() -> None:
    for path in sorted(ASSETS.glob("boy-*.png")) + sorted(ASSETS.glob("girl-*.png")):
        if "puppet" in path.name:
            continue
        paint(path, path.name.startswith("girl-"))


if __name__ == "__main__":
    main()
