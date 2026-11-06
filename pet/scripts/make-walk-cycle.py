from pathlib import Path

import numpy as np
from PIL import Image

ROOT = Path(__file__).resolve().parents[1]
ASSETS = ROOT / "assets"
SRC_DIR = Path(r"C:\Users\Administrator\.cursor\projects\C-workrpase-BRAIN\assets")
CANVAS = (760, 920)
FOOT_Y = 900


def key_magenta(path: Path) -> np.ndarray:
    arr = np.array(Image.open(path).convert("RGBA")).astype(np.float32)
    r, g, b = arr[:, :, 0], arr[:, :, 1], arr[:, :, 2]
    mag = np.minimum(r, b) - g
    dist = np.abs(r - 255) + np.abs(g - 0) + np.abs(b - 255)
    t0, t1 = 24.0, 92.0
    alpha = np.clip((t1 - mag) / (t1 - t0), 0.0, 1.0)
    alpha = np.where(dist < 64, 0.0, alpha)
    alpha = np.where((r > 170) & (b > 170) & (g < 100), np.minimum(alpha, 0.12), alpha)
    alpha = np.where(mag > 110, 0.0, alpha)
    spill = np.clip(np.minimum(r, b) - g, 0.0, None)
    factor = np.clip(spill / 90.0, 0.0, 1.0) * (alpha > 0)
    r2 = np.clip(r - spill * 0.85 * factor, 0, 255)
    b2 = np.clip(b - spill * 0.85 * factor, 0, 255)
    alpha = np.where(alpha < 0.08, 0.0, alpha)
    out = np.stack([
        np.where(alpha == 0.0, 0.0, r2),
        np.where(alpha == 0.0, 0.0, g),
        np.where(alpha == 0.0, 0.0, b2),
        alpha * 255.0
    ], axis=2).clip(0, 255).astype(np.uint8)
    ys, xs = np.where(out[:, :, 3] > 10)
    pad = 8
    return out[max(0, ys.min() - pad):ys.max() + pad + 1, max(0, xs.min() - pad):xs.max() + pad + 1]


def remap(arr: np.ndarray, dx: np.ndarray, dy: np.ndarray) -> np.ndarray:
    h, w = arr.shape[:2]
    yy, xx = np.mgrid[0:h, 0:w]
    sx = np.clip(np.rint(xx - dx).astype(np.int32), 0, w - 1)
    sy = np.clip(np.rint(yy - dy).astype(np.int32), 0, h - 1)
    out = arr[sy, sx]
    outside = (xx - dx < 0) | (xx - dx > w - 1) | (yy - dy < 0) | (yy - dy > h - 1)
    out = out.copy()
    out[outside] = 0
    return out


def walk_weights(shape):
    h, w = shape[:2]
    yy, xx = np.mgrid[0:h, 0:w]
    fy = yy / max(h - 1, 1)
    fx = xx / max(w - 1, 1)
    legs = np.clip((fy - 0.58) / 0.42, 0.0, 1.0) ** 1.2
    tail = np.exp(-(((fx - 0.16) / 0.18) ** 2) - (((fy - 0.52) / 0.28) ** 2))
    tail *= (fx < 0.42).astype(np.float32)
    arm = np.exp(-(((fx - 0.82) / 0.16) ** 2) - (((fy - 0.58) / 0.16) ** 2))
    return legs.astype(np.float32), tail.astype(np.float32), arm.astype(np.float32)


def make_frame(arr: np.ndarray, leg_x: float, tail_x: float, tail_y: float, arm_x: float, arm_y: float, bob: float) -> np.ndarray:
    legs, tail, arm = walk_weights(arr.shape)
    dx = legs * leg_x + tail * tail_x + arm * arm_x
    dy = np.full(arr.shape[:2], bob, dtype=np.float32) + tail * tail_y + arm * arm_y
    return remap(arr, dx, dy)


def pin(arr: np.ndarray) -> Image.Image:
    ys, xs = np.where(arr[:, :, 3] > 10)
    torso = arr.copy()
    torso[int(arr.shape[0] * 0.58):, :, 3] = 0
    ty, tx = np.where(torso[:, :, 3] > 10)
    cx = float(tx.mean()) if len(tx) else float(xs.mean())
    foot = int(ys.max())
    canvas = np.zeros((CANVAS[1], CANVAS[0], 4), dtype=np.uint8)
    dx = int(CANVAS[0] / 2 - cx)
    dy = int(FOOT_Y - foot)
    y1 = max(0, dy)
    x1 = max(0, dx)
    y2 = min(CANVAS[1], dy + arr.shape[0])
    x2 = min(CANVAS[0], dx + arr.shape[1])
    sy1 = y1 - dy
    sx1 = x1 - dx
    canvas[y1:y2, x1:x2] = arr[sy1:sy1 + (y2 - y1), sx1:sx1 + (x2 - x1)]
    return Image.fromarray(canvas, "RGBA")


# right-facing walk: front foot (right) extends, then pulls back
BOY_KEYS = [
    (34, -16, 24, 16, 14, 0),
    (8, 12, -18, 2, 2, 7),
    (-32, 18, -26, -16, -16, 0),
    (6, 4, 10, 6, 6, 5)
]
GIRL_KEYS = [
    (30, -16, 22, 16, 14, 0),
    (6, 12, -18, 2, 2, 7),
    (-30, 18, -24, -16, -14, 0),
    (5, 4, 10, 6, 6, 5)
]


def build(gender: str, src_name: str, keys) -> None:
    src = SRC_DIR / src_name
    master = key_magenta(src)
    for index, params in enumerate(keys, start=1):
        frame = make_frame(master, *params)
        out = pin(frame)
        dest = ASSETS / f"{gender}-walk{index}.png"
        out.save(dest)
        print(dest.name, out.size)


def main() -> None:
    build("boy", "xinxin-boy-walk-a-magenta.jpg", BOY_KEYS)
    build("girl", "xinxin-girl-walk-a-magenta.jpg", GIRL_KEYS)


if __name__ == "__main__":
    main()
