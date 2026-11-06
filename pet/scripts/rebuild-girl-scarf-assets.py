"""Slice regenerated girl scarf sheets into pet/assets girl-*.png (760x920)."""
from __future__ import annotations

from pathlib import Path

import numpy as np
from PIL import Image

ROOT = Path(__file__).resolve().parents[1]
ASSETS = ROOT / "assets"
SRC = Path(r"C:\Users\Administrator\.cursor\projects\C-workrpase-BRAIN\assets")
CANVAS_W, CANVAS_H = 760, 920
FOOT_Y = 898
TARGET_H = 530
HELD_TARGET_H = 780
MAX_W = 700

# sheet filename -> (frame_count, output name builder)
SHEETS: list[tuple[str, int, list[str]]] = [
    ("xinxin-girl-idle-scarf-4.jpg", 4, ["girl-idle1.png", "girl-idle2.png", "girl-idle3.png", "girl-idle4.png"]),
    ("xinxin-girl-sit-scarf-4.jpg", 4, ["girl-sit1.png", "girl-sit2.png", "girl-sit3.png", "girl-sit4.png"]),
    ("xinxin-girl-walk-scarf-4.jpg", 4, ["girl-walk1.png", "girl-walk2.png", "girl-walk3.png", "girl-walk4.png"]),
    ("xinxin-girl-talk-scarf-4.jpg", 4, ["girl-talk1.png", "girl-talk2.png", "girl-talk3.png", "girl-talk4.png"]),
    ("xinxin-girl-eat-scarf-4.jpg", 4, ["girl-eat1.png", "girl-eat2.png", "girl-eat3.png", "girl-eat4.png"]),
    ("xinxin-girl-bath-scarf-4.jpg", 4, ["girl-bath1.png", "girl-bath2.png", "girl-bath3.png", "girl-bath4.png"]),
    ("xinxin-girl-play-scarf-4.jpg", 4, ["girl-play1.png", "girl-play2.png", "girl-play3.png", "girl-play4.png"]),
    ("xinxin-girl-held-scarf-4.jpg", 4, ["girl-held1.png", "girl-held2.png", "girl-held3.png", "girl-held4.png"]),
    ("xinxin-girl-peek-scarf-4.jpg", 4, ["girl-peek1.png", "girl-peek2.png", "girl-peek3.png", "girl-peek4.png"]),
    ("xinxin-girl-sleep-scarf-4.jpg", 4, ["girl-sleep1.png", "girl-sleep2.png", "girl-sleep3.png", "girl-sleep4.png"]),
    ("xinxin-girl-climb-scarf-4.jpg", 4, ["girl-climb1.png", "girl-climb2.png", "girl-climb3.png", "girl-climb4.png"]),
    ("xinxin-girl-chute-scarf-4.jpg", 4, ["girl-chute1.png", "girl-chute2.png", "girl-chute3.png", "girl-chute4.png"]),
    ("xinxin-girl-chutePack-scarf-4.jpg", 4, ["girl-chutePack1.png", "girl-chutePack2.png", "girl-chutePack3.png", "girl-chutePack4.png"]),
    ("xinxin-girl-happy-scarf-4.jpg", 4, ["girl-happy1.png", "girl-happy2.png", "girl-happy3.png", "girl-happy4.png"]),
    ("xinxin-girl-sad-scarf-4.jpg", 4, ["girl-sad1.png", "girl-sad2.png", "girl-sad3.png", "girl-sad4.png"]),
    ("xinxin-girl-angry-scarf-4.jpg", 4, ["girl-angry1.png", "girl-angry2.png", "girl-angry3.png", "girl-angry4.png"]),
    ("xinxin-girl-scared-scarf-4.jpg", 4, ["girl-scared1.png", "girl-scared2.png", "girl-scared3.png", "girl-scared4.png"]),
    ("xinxin-girl-scratch-scarf-4.jpg", 4, ["girl-scratch1.png", "girl-scratch2.png", "girl-scratch3.png", "girl-scratch4.png"]),
    ("xinxin-girl-lick-scarf-4.jpg", 4, ["girl-lick1.png", "girl-lick2.png", "girl-lick3.png", "girl-lick4.png"]),
    ("xinxin-girl-roll-scarf-4.jpg", 4, ["girl-roll1.png", "girl-roll2.png", "girl-roll3.png", "girl-roll4.png"]),
    ("xinxin-girl-sun-scarf-4.jpg", 4, ["girl-sun1.png", "girl-sun2.png", "girl-sun3.png", "girl-sun4.png"]),
    ("xinxin-girl-wave-scarf-4.jpg", 4, ["girl-wave.png", "girl-wave-cut.png", "girl-wave-left.png", "girl-wave-right.png"]),
    ("xinxin-girl-singles-scarf-4.jpg", 4, ["girl-poke.png", "girl-pout.png", "girl-shy.png", "girl-love.png"]),
    ("xinxin-girl-extra-scarf-4.jpg", 4, ["girl-surprise.png", "girl-paw.png", "girl-ballet-prep.png", "girl-love.png"]),
    ("xinxin-girl-ballet-scarf-6.jpg", 6, [f"girl-ballet{i}.png" for i in range(1, 7)]),
    ("xinxin-girl-spin-scarf-8.jpg", 8, [f"girl-spin{i}.png" for i in range(1, 9)]),
    (
        "xinxin-girl-puppet-scarf-5.jpg",
        5,
        [
            "girl-puppet-body.png",
            "girl-puppet-arm.png",
            "girl-puppet-leg-front.png",
            "girl-puppet-leg-back.png",
            "girl-puppet-tail.png",
        ],
    ),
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
    r2 = np.where(alpha == 0.0, 0.0, r2)
    g2 = np.where(alpha == 0.0, 0.0, g)
    b2 = np.where(alpha == 0.0, 0.0, b2)
    out = np.stack([r2, g2, b2, alpha * 255.0], axis=2).clip(0, 255).astype(np.uint8)
    return Image.fromarray(out, "RGBA")


def content_bbox(cell: Image.Image, edge_trim: float = 0.08):
    px = cell.load()
    cw, ch = cell.size
    x0 = int(cw * edge_trim)
    x1 = int(cw * (1 - edge_trim))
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
    return (
        max(x0, minx - pad),
        max(0, miny - pad),
        min(x1, maxx + 1 + pad),
        min(ch, maxy + 1 + pad),
    )


def place_on_canvas(crop: Image.Image, *, held: bool = False, black: bool = True) -> Image.Image:
    arr = np.array(crop)
    alpha = arr[:, :, 3] > 10
    ys, xs = np.where(alpha)
    if len(xs) == 0:
        bg = (0, 0, 0, 255) if black else (0, 0, 0, 0)
        return Image.new("RGBA", (CANVAS_W, CANVAS_H), bg)
    x0, y0, x1, y1 = int(xs.min()), int(ys.min()), int(xs.max()), int(ys.max())
    crop = Image.fromarray(arr[y0 : y1 + 1, x0 : x1 + 1], "RGBA")
    bw, bh = crop.size
    goal = HELD_TARGET_H if held else TARGET_H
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
    margin = 16
    rw, rh = resized.size
    x = CANVAS_W // 2 - foot_cx
    y = FOOT_Y - rh if not held else max(16, (CANVAS_H - rh) // 2)
    if y < 0:
        y = 0
    x = min(max(x, margin), CANVAS_W - margin - rw)
    bg = (0, 0, 0, 255) if black else (0, 0, 0, 0)
    canvas = Image.new("RGBA", (CANVAS_W, CANVAS_H), bg)
    canvas.paste(resized, (x, y), resized)
    return canvas


def slice_sheet(path: Path, count: int) -> list[Image.Image]:
    keyed = key_magenta(Image.open(path))
    w, h = keyed.size
    gap = max(4, w // 200)
    usable = w - gap * (count - 1)
    cell_w = usable // count
    frames: list[Image.Image] = []
    cursor = 0
    for _ in range(count):
        cell = keyed.crop((cursor, 0, cursor + cell_w, h))
        box = content_bbox(cell)
        crop = cell if box is None else cell.crop(box)
        frames.append(crop)
        cursor += cell_w + gap
    return frames


def process_master() -> None:
    master = SRC / "xinxin-girl-scarf-master.jpg"
    if not master.exists():
        print("missing master", master)
        return
    keyed = key_magenta(Image.open(master))
    box = content_bbox(keyed, edge_trim=0.02)
    crop = keyed if box is None else keyed.crop(box)
    canvas = place_on_canvas(crop)
    out = ASSETS / "girl-idle.png"
    canvas.save(out)
    print("wrote", out.name)


def main() -> None:
    ASSETS.mkdir(parents=True, exist_ok=True)
    process_master()
    missing = []
    for name, count, outs in SHEETS:
        src = SRC / name
        if not src.exists():
            missing.append(name)
            print("MISSING", name)
            continue
        frames = slice_sheet(src, count)
        for frame, out_name in zip(frames, outs):
            held = "held" in out_name
            black = not out_name.startswith("girl-puppet-")
            canvas = place_on_canvas(frame, held=held, black=black)
            dst = ASSETS / out_name
            canvas.save(dst)
            print("wrote", dst.name)
    for alias, src_name in ALIASES.items():
        src = ASSETS / src_name
        if src.exists():
            Image.open(src).save(ASSETS / alias)
            print("alias", alias, "<-", src_name)
    if missing:
        raise SystemExit(f"missing sheets: {missing}")
    print("done")


if __name__ == "__main__":
    main()
