import json
from collections import deque
from pathlib import Path

import numpy as np
from PIL import Image, ImageFilter

ROOT = Path(__file__).resolve().parents[1]
ASSETS = ROOT / "assets"


def load(path: Path) -> np.ndarray:
    return np.array(Image.open(path).convert("RGBA"))


def opaque(arr: np.ndarray) -> np.ndarray:
    return arr[:, :, 3] > 10


def bbox_of(mask: np.ndarray):
    ys, xs = np.where(mask)
    return int(xs.min()), int(ys.min()), int(xs.max()), int(ys.max())


def dilate(mask: np.ndarray, radius: int) -> np.ndarray:
    img = Image.fromarray((mask.astype(np.uint8) * 255), "L")
    img = img.filter(ImageFilter.MaxFilter(radius * 2 + 1))
    return np.array(img) > 0


def flood(seed_mask: np.ndarray, allowed: np.ndarray) -> np.ndarray:
    h, w = allowed.shape
    out = np.zeros_like(allowed, dtype=bool)
    q = deque()
    sy, sx = np.where(seed_mask & allowed)
    for y, x in zip(sy.tolist(), sx.tolist()):
        q.append((y, x))
        out[y, x] = True
    while q:
        y, x = q.popleft()
        for ny, nx in ((y - 1, x), (y + 1, x), (y, x - 1), (y, x + 1), (y - 1, x - 1), (y - 1, x + 1), (y + 1, x - 1), (y + 1, x + 1)):
            if ny < 0 or nx < 0 or ny >= h or nx >= w:
                continue
            if out[ny, nx] or not allowed[ny, nx]:
                continue
            out[ny, nx] = True
            q.append((ny, nx))
    return out


def layer(arr: np.ndarray, mask: np.ndarray) -> np.ndarray:
    out = np.zeros_like(arr)
    out[mask] = arr[mask]
    return out


def split_one(src: Path, prefix: str) -> dict:
    arr = load(src)
    h, w = arr.shape[:2]
    cat = opaque(arr)
    x0, y0, x1, y1 = bbox_of(cat)
    bw, bh = x1 - x0, y1 - y0

    yy, xx = np.mgrid[0:h, 0:w]
    fx = (xx - x0) / max(bw, 1)
    fy = (yy - y0) / max(bh, 1)

    tail_allow = cat & (fx < 0.38) & (fy > 0.22) & (fy < 0.80)
    tail_seed = cat & (fx < 0.07) & (fy > 0.32) & (fy < 0.76)
    tail = flood(tail_seed, tail_allow)
    tail = dilate(tail, 1) & cat

    legs = cat & (fy > 0.72) & ~tail
    leg_back = dilate(legs & (fx < 0.49), 1) & cat & ~tail
    leg_front = dilate(legs & (fx >= 0.47), 1) & cat & ~tail

    arm_allow = cat & (fx > 0.72) & (fy > 0.50) & (fy < 0.70) & ~legs
    arm_seed = arm_allow & (fx > 0.88)
    arm = flood(arm_seed, arm_allow)
    if not arm.any():
        arm = arm_allow
    arm = dilate(arm, 1) & cat & ~legs

    body = cat & ~tail & ~leg_back & ~leg_front & ~arm

    Image.fromarray(layer(arr, body)).save(ASSETS / f"{prefix}-puppet-body.png")
    Image.fromarray(layer(arr, tail)).save(ASSETS / f"{prefix}-puppet-tail.png")
    Image.fromarray(layer(arr, arm)).save(ASSETS / f"{prefix}-puppet-arm.png")
    Image.fromarray(layer(arr, leg_back)).save(ASSETS / f"{prefix}-puppet-leg-back.png")
    Image.fromarray(layer(arr, leg_front)).save(ASSETS / f"{prefix}-puppet-leg-front.png")

    def pivot(mask: np.ndarray, kind: str):
        ys, xs = np.where(mask)
        if len(xs) == 0:
            return [int(x0 + bw * 0.5), int(y0 + bh * 0.5)]
        if kind == "tail":
            return [int(np.percentile(xs, 82)), int(np.percentile(ys, 42))]
        if kind == "arm":
            return [int(np.percentile(xs, 18)), int(np.percentile(ys, 12))]
        return [int(np.mean(xs)), int(np.percentile(ys, 8))]

    meta = {
        "width": w,
        "height": h,
        "tail": pivot(tail, "tail"),
        "arm": pivot(arm, "arm"),
        "legBack": pivot(leg_back, "leg"),
        "legFront": pivot(leg_front, "leg")
    }
    print(prefix, meta)
    return meta


def main() -> None:
    data = {
        "boy": split_one(ASSETS / "boy-walk1.png", "boy"),
        "girl": split_one(ASSETS / "girl-walk1.png", "girl")
    }
    (ASSETS / "walk-puppet.json").write_text(json.dumps(data), encoding="utf-8")


if __name__ == "__main__":
    main()
