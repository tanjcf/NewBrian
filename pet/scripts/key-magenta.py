from pathlib import Path

import numpy as np
from PIL import Image

ROOT = Path(__file__).resolve().parents[1]
ASSETS = ROOT / "assets"
SRC_DIR = Path(r"C:\Users\Administrator\.cursor\projects\C-workrpase-BRAIN\assets")

POSES = ["idle", "poke", "eat", "bath", "play", "sit", "talk", "held"]

WALK_WAVE = [
    ("xinxin-boy-walk-a-magenta.jpg", "boy-walk1.png"),
    ("xinxin-boy-walk-pass-stride.jpg", "boy-walk2.png"),
    ("xinxin-boy-walk-opp-stride.jpg", "boy-walk3.png"),
    ("xinxin-boy-walk-d-magenta.jpg", "boy-walk4.png"),
    ("xinxin-boy-wave-arm.jpg", "boy-wave.png"),
    ("xinxin-girl-walk-a-magenta.jpg", "girl-walk1.png"),
    ("xinxin-girl-walk-pass-stride.jpg", "girl-walk2.png"),
    ("xinxin-girl-walk-opp-stride.jpg", "girl-walk3.png"),
    ("xinxin-girl-walk-b-magenta.jpg", "girl-walk4.png"),
    ("xinxin-girl-wave-arm.jpg", "girl-wave.png"),
]


def jobs():
    result = []
    for gender in ("boy", "girl"):
        for pose in POSES:
            src = SRC_DIR / f"xinxin-{gender}-{pose}-magenta.jpg"
            if src.exists():
                result.append((src, ASSETS / f"{gender}-{pose}.png"))
    for name, dest in WALK_WAVE:
        src = SRC_DIR / name
        if src.exists():
            result.append((src, ASSETS / dest))
    return result


def key_magenta(src: Path, dst: Path) -> None:
    arr = np.array(Image.open(src).convert("RGBA")).astype(np.float32)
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
    r2 = np.where(alpha == 0.0, 0.0, r2)
    g2 = np.where(alpha == 0.0, 0.0, g)
    b2 = np.where(alpha == 0.0, 0.0, b2)

    out = np.stack([r2, g2, b2, alpha * 255.0], axis=2).clip(0, 255).astype(np.uint8)
    ys, xs = np.where(out[:, :, 3] > 10)
    if len(xs) == 0:
        raise SystemExit(f"no foreground: {src}")
    pad = 12
    x0, x1 = max(0, int(xs.min()) - pad), min(out.shape[1], int(xs.max()) + pad + 1)
    y0, y1 = max(0, int(ys.min()) - pad), min(out.shape[0], int(ys.max()) + pad + 1)
    cropped = Image.fromarray(out[y0:y1, x0:x1], "RGBA")
    dst.parent.mkdir(parents=True, exist_ok=True)
    cropped.save(dst)
    print(dst.name, cropped.size)


def main() -> None:
    found = jobs()
    if not found:
        raise SystemExit("no magenta sources")
    for src, dst in found:
        key_magenta(src, dst)


if __name__ == "__main__":
    main()
