"""Rebuild girl sprites from thin-scarf sheets (neck collar only, bare torso)."""
from __future__ import annotations

from pathlib import Path

import numpy as np
from PIL import Image

ROOT = Path(__file__).resolve().parents[1]
ASSETS = ROOT / "assets"
SRC = Path(r"C:\Users\Administrator\.cursor\projects\C-workrpase-BRAIN\assets")
CANVAS_W, CANVAS_H, FOOT_Y = 760, 920, 898
TARGET_H, HELD_TARGET_H, MAX_W = 530, 780, 700

SHEETS: list[tuple[str, int, list[str]]] = [
    ("xinxin-girl-idle-thinscarf-4.jpg", 4, [f"girl-idle{i}.png" for i in range(1, 5)]),
    ("xinxin-girl-sit-thinscarf-4.jpg", 4, [f"girl-sit{i}.png" for i in range(1, 5)]),
    ("xinxin-girl-walk-thinscarf-4.jpg", 4, [f"girl-walk{i}.png" for i in range(1, 5)]),
    ("xinxin-girl-talk-thinscarf-4.jpg", 4, [f"girl-talk{i}.png" for i in range(1, 5)]),
    ("xinxin-girl-eat-thinscarf-4.jpg", 4, [f"girl-eat{i}.png" for i in range(1, 5)]),
    ("xinxin-girl-bath-thinscarf-4.jpg", 4, [f"girl-bath{i}.png" for i in range(1, 5)]),
    ("xinxin-girl-play-thinscarf-4.jpg", 4, [f"girl-play{i}.png" for i in range(1, 5)]),
    ("xinxin-girl-held-thinscarf-4.jpg", 4, [f"girl-held{i}.png" for i in range(1, 5)]),
    ("xinxin-girl-peek-thinscarf-4.jpg", 4, [f"girl-peek{i}.png" for i in range(1, 5)]),
    ("xinxin-girl-sleep-thinscarf-4.jpg", 4, [f"girl-sleep{i}.png" for i in range(1, 5)]),
    ("xinxin-girl-wave-thinscarf-4.jpg", 4, ["girl-wave.png", "girl-wave-cut.png", "girl-wave-left.png", "girl-wave-right.png"]),
    ("xinxin-girl-happy-thinscarf-4.jpg", 4, [f"girl-happy{i}.png" for i in range(1, 5)]),
    ("xinxin-girl-singles-thinscarf-4.jpg", 4, ["girl-poke.png", "girl-pout.png", "girl-shy.png", "girl-surprise.png"]),
    ("xinxin-girl-ballet-thinscarf-6.jpg", 6, [f"girl-ballet{i}.png" for i in range(1, 7)]),
    ("xinxin-girl-spin-thinscarf-8.jpg", 8, [f"girl-spin{i}.png" for i in range(1, 9)]),
    ("xinxin-girl-emotions-thinscarf-a.jpg", 4, ["girl-happy1.png", "girl-sad1.png", "girl-angry1.png", "girl-scared1.png"]),
    ("xinxin-girl-emotions-thinscarf-b.jpg", 4, ["girl-scratch1.png", "girl-lick1.png", "girl-roll1.png", "girl-sun1.png"]),
    ("xinxin-girl-climb-chute-thinscarf.jpg", 4, ["girl-climb1.png", "girl-climb2.png", "girl-chute1.png", "girl-chute2.png"]),
]

ALIASES = {
    "girl-idle.png": "girl-idle1.png",
    "girl-sit.png": "girl-sit1.png",
    "girl-talk.png": "girl-talk1.png",
    "girl-eat.png": "girl-eat1.png",
    "girl-bath.png": "girl-bath1.png",
    "girl-play.png": "girl-play1.png",
    "girl-held.png": "girl-held1.png",
    "girl-peek.png": "girl-peek1.png",
}


def key_magenta(im: Image.Image) -> Image.Image:
    arr = np.array(im.convert("RGBA")).astype(np.float32)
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
    out = np.stack(
        [
            np.where(alpha == 0, 0, r2),
            np.where(alpha == 0, 0, g),
            np.where(alpha == 0, 0, b2),
            alpha * 255,
        ],
        axis=2,
    ).clip(0, 255).astype(np.uint8)
    return Image.fromarray(out, "RGBA")


def content_bbox(cell: Image.Image, edge_trim: float = 0.08):
    px = cell.load()
    cw, ch = cell.size
    x0, x1 = int(cw * edge_trim), int(cw * (1 - edge_trim))
    minx, miny, maxx, maxy = cw, ch, 0, 0
    found = False
    for y in range(ch):
        for x in range(x0, x1):
            r, g, b, a = px[x, y]
            if a > 10 and (r + g + b) > 45:
                found = True
                minx, miny = min(minx, x), min(miny, y)
                maxx, maxy = max(maxx, x), max(maxy, y)
    if not found:
        return None
    pad = 6
    return max(x0, minx - pad), max(0, miny - pad), min(x1, maxx + 1 + pad), min(ch, maxy + 1 + pad)


def place_on_canvas(crop: Image.Image, *, held: bool = False, black: bool = True) -> Image.Image:
    arr = np.array(crop)
    ys, xs = np.where(arr[:, :, 3] > 10)
    bg = (0, 0, 0, 255) if black else (0, 0, 0, 0)
    if len(xs) == 0:
        return Image.new("RGBA", (CANVAS_W, CANVAS_H), bg)
    crop = Image.fromarray(arr[ys.min() : ys.max() + 1, xs.min() : xs.max() + 1], "RGBA")
    bw, bh = crop.size
    goal = HELD_TARGET_H if held else TARGET_H
    scale = goal / bh
    if bw * scale > MAX_W:
        scale = MAX_W / bw
    size = (max(1, int(round(bw * scale))), max(1, int(round(bh * scale))))
    resized = crop.resize(size, Image.Resampling.LANCZOS)
    rarr = np.array(resized)
    rys, rxs = np.where(rarr[:, :, 3] > 10)
    foot_y = int(rys.max())
    band = rys >= foot_y - max(14, int(size[1] * 0.08))
    paws = band & (rxs < int(size[0] * 0.74))
    foot_cx = int(round(rxs[paws].mean())) if paws.any() else (
        int(round(rxs[band].mean())) if band.any() else size[0] // 2
    )
    margin = 16
    rw, rh = resized.size
    x = min(max(CANVAS_W // 2 - foot_cx, margin), CANVAS_W - margin - rw)
    y = max(0, FOOT_Y - rh) if not held else max(16, (CANVAS_H - rh) // 2)
    canvas = Image.new("RGBA", (CANVAS_W, CANVAS_H), bg)
    canvas.paste(resized, (x, y), resized)
    return canvas


def slice_sheet(path: Path, count: int) -> list[Image.Image]:
    keyed = key_magenta(Image.open(path))
    w, h = keyed.size
    gap = max(4, w // 200)
    usable = w - gap * (count - 1)
    cell_w = usable // count
    frames = []
    cursor = 0
    for _ in range(count):
        cell = keyed.crop((cursor, 0, cursor + cell_w, h))
        box = content_bbox(cell)
        frames.append(cell if box is None else cell.crop(box))
        cursor += cell_w + gap
    return frames


def duplicate_missing(prefix: str, have: int = 1, need: int = 4) -> None:
    src = ASSETS / f"{prefix}{have}.png"
    if not src.exists():
        return
    im = Image.open(src)
    for i in range(have + 1, need + 1):
        dst = ASSETS / f"{prefix}{i}.png"
        if not dst.exists() or dst.stat().st_mtime < src.stat().st_mtime:
            im.save(dst)
            print("dup", dst.name)


def main() -> None:
    # master idle
    master = SRC / "xinxin-girl-thin-scarf-master.jpg"
    if master.exists():
        keyed = key_magenta(Image.open(master))
        box = content_bbox(keyed, 0.02)
        crop = keyed if box is None else keyed.crop(box)
        place_on_canvas(crop).save(ASSETS / "girl-idle.png")
        print("master -> girl-idle.png")

    for name, count, outs in SHEETS:
        src = SRC / name
        if not src.exists():
            print("MISSING", name)
            continue
        for frame, out_name in zip(slice_sheet(src, count), outs):
            held = "held" in out_name
            black = not out_name.startswith("girl-puppet")
            place_on_canvas(frame, held=held, black=black).save(ASSETS / out_name)
            print("wrote", out_name)

    for prefix in ("girl-sad", "girl-angry", "girl-scared", "girl-scratch", "girl-lick", "girl-roll", "girl-sun", "girl-climb", "girl-chute"):
        duplicate_missing(prefix)

    # chutePack / ballet-prep / love / paw from nearest
    for alias_src, alias_dst in (
        ("girl-chute1.png", "girl-chutePack1.png"),
        ("girl-chute2.png", "girl-chutePack2.png"),
        ("girl-idle1.png", "girl-ballet-prep.png"),
        ("girl-happy1.png", "girl-love.png"),
        ("girl-idle1.png", "girl-paw.png"),
    ):
        s, d = ASSETS / alias_src, ASSETS / alias_dst
        if s.exists():
            Image.open(s).save(d)
            print("alias", alias_dst)

    for i in range(3, 5):
        for prefix in ("girl-chutePack",):
            s = ASSETS / f"{prefix}1.png"
            if s.exists():
                Image.open(s).save(ASSETS / f"{prefix}{i}.png")

    for alias, src_name in ALIASES.items():
        s = ASSETS / src_name
        if s.exists():
            Image.open(s).save(ASSETS / alias)
            print("alias", alias)

    print("done")


if __name__ == "__main__":
    main()
