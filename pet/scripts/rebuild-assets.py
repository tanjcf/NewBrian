"""Rebuild transparent sprites from the latest generated sheets."""
import sys
from importlib.util import module_from_spec, spec_from_file_location
from pathlib import Path

import numpy as np
from PIL import Image

ROOT = Path(__file__).resolve().parents[1]
ASSETS = ROOT / "assets"
SRC_DIR = Path(r"C:\Users\Administrator\.cursor\projects\C-workrpase-BRAIN\assets")
ASSETS.mkdir(parents=True, exist_ok=True)


def load_module(name: str, path: Path):
    spec = spec_from_file_location(name, path)
    mod = module_from_spec(spec)
    spec.loader.exec_module(mod)
    return mod


SPLIT = load_module("split_walk_sheet", ROOT / "scripts" / "split-walk-sheet.py")
LOCK = load_module("lock_walk_tail", ROOT / "scripts" / "lock-walk-tail.py")
NORM = load_module("normalize_sprites", ROOT / "scripts" / "normalize-sprites.py")
KEY = load_module("key_magenta", ROOT / "scripts" / "key-magenta.py")
PAINT = load_module("paint_forehead_hearts", ROOT / "scripts" / "paint-forehead-hearts.py")
FACES = load_module("process_faces", ROOT / "scripts" / "process-faces.py")


FOUR_SHEETS = [
    (SRC_DIR / "xinxin-boy-idle-tail-4.jpg", "boy-idle", False),
    (SRC_DIR / "xinxin-girl-idle-tail-4.jpg", "girl-idle", False),
    (SRC_DIR / "xinxin-boy-talk-mouth-4.jpg", "boy-talk", False),
    (SRC_DIR / "xinxin-girl-talk-mouth-4.jpg", "girl-talk", False),
    (SRC_DIR / "xinxin-boy-eat-4.jpg", "boy-eat", False),
    (SRC_DIR / "xinxin-girl-eat-4.jpg", "girl-eat", False),
    (SRC_DIR / "xinxin-boy-bath-4.jpg", "boy-bath", False),
    (SRC_DIR / "xinxin-girl-bath-4.jpg", "girl-bath", False),
    (SRC_DIR / "xinxin-boy-play-4.jpg", "boy-play", False),
    (SRC_DIR / "xinxin-girl-play-4.jpg", "girl-play", False),
    (SRC_DIR / "xinxin-boy-sleep-4.jpg", "boy-sleep", False),
    (SRC_DIR / "xinxin-girl-sleep-4.jpg", "girl-sleep", False),
    (SRC_DIR / "xinxin-boy-lick-4.jpg", "boy-lick", False),
    (SRC_DIR / "xinxin-girl-lick-4.jpg", "girl-lick", False),
]

STILLS = [
    (SRC_DIR / "xinxin-boy-sit-magenta.jpg", "boy-sit.png"),
    (SRC_DIR / "xinxin-girl-sit-magenta.jpg", "girl-sit.png"),
    (SRC_DIR / "xinxin-boy-poke-magenta.jpg", "boy-poke.png"),
    (SRC_DIR / "xinxin-girl-poke-magenta.jpg", "girl-poke.png"),
    (SRC_DIR / "xinxin-boy-wave-arm.jpg", "boy-wave.png"),
    (SRC_DIR / "xinxin-girl-wave-arm.jpg", "girl-wave.png"),
]


EXTRA_SHEETS = [
    (SRC_DIR / "xinxin-boy-roll-4.jpg", "boy-roll", False, True),
    (SRC_DIR / "xinxin-boy-scarf-chute-4.jpg", "boy-chute", False, False),
    (SRC_DIR / "xinxin-boy-scarf-pack-4.jpg", "boy-chutePack", False, False),
    (SRC_DIR / "xinxin-boy-struggle-4.jpg", "boy-scared", True, True),
    (SRC_DIR / "xinxin-girl-profile-walk-4.jpg", "girl-walk", False, True),
    (SRC_DIR / "xinxin-boy-chute-bareneck-4.jpg", "boy-chute", False, False),
    (SRC_DIR / "xinxin-girl-chute-bareneck-4.jpg", "girl-chute", False, False),
    (SRC_DIR / "xinxin-girl-roll-4.jpg", "girl-roll", False, True),
    (SRC_DIR / "xinxin-boy-sit-tail-4.jpg", "boy-sit", False, True),
    (SRC_DIR / "xinxin-girl-sit-tail-4.jpg", "girl-sit", False, True),
    (SRC_DIR / "xinxin-girl-scarf-pack-4.jpg", "girl-chutePack", False, False),
]
EXTRA_STILLS = [
    (SRC_DIR / "xinxin-boy-peek.jpg", "boy-peek.png", True),
    (SRC_DIR / "xinxin-boy-paw.jpg", "boy-paw.png", True),
    (SRC_DIR / "xinxin-yarn-ball.jpg", "yarn-ball.png", False),
    (SRC_DIR / "xinxin-girl-peek.jpg", "girl-peek.png", True),
    (SRC_DIR / "xinxin-girl-paw.jpg", "girl-paw.png", True),
]


AIR_SHEETS = [
    (SRC_DIR / "xinxin-boy-scared-4.jpg", "boy-scared", True, True),
    (SRC_DIR / "xinxin-girl-scared-4.jpg", "girl-scared", True, True),
    (SRC_DIR / "xinxin-boy-chute-4.jpg", "boy-chute", False, False),
    (SRC_DIR / "xinxin-girl-chute-4.jpg", "girl-chute", False, False),
    (SRC_DIR / "xinxin-boy-chute-pack-4.jpg", "boy-chutePack", False, False),
    (SRC_DIR / "xinxin-girl-chute-pack-4.jpg", "girl-chutePack", False, False),
]


def finish_pink(src_cell: Path, dest: Path, held: bool, keep: bool = True, tall: bool = False) -> None:
    LOCK.key_pink(src_cell, dest)
    if keep:
        SPLIT.keep_main_cat(dest)
    if held:
        NORM.normalize_held(dest)
    elif tall:
        NORM.normalize(dest, target_h=NORM.HELD_TARGET_H)
    else:
        NORM.normalize(dest)


def process_four() -> None:
    tmp = ASSETS / "_rebuild_cells"
    tmp.mkdir(parents=True, exist_ok=True)
    for src, prefix, held in FOUR_SHEETS:
        if not src.exists():
            print("missing", src.name)
            continue
        cells = SPLIT.split_sheet(src, even=True, overlap=0.04)
        print(src.name, "cells", len(cells), "->", prefix)
        for i, cell in enumerate(cells, start=1):
            raw = tmp / f"{prefix}-cell{i}.png"
            cell.save(raw)
            finish_pink(raw, ASSETS / f"{prefix}{i}.png", held)


def paint_chute_underside(path: Path, girl: bool) -> None:
    arr = np.array(Image.open(path).convert("RGBA")).astype(np.float32)
    r, g, b, a = arr[:, :, 0], arr[:, :, 1], arr[:, :, 2], arr[:, :, 3]
    leftover = (
        (a > 18)
        & (r > 150)
        & (g < 110)
        & (b > 70)
        & ((r - g) > 55)
        & (b > g * 0.85)
    )
    if not leftover.any():
        return
    fill = (176.0, 72.0, 88.0) if girl else (48.0, 102.0, 112.0)
    for i, value in enumerate(fill):
        arr[:, :, i] = np.where(leftover, value, arr[:, :, i])
    Image.fromarray(arr.astype(np.uint8), "RGBA").save(path)
    print(path.name, "underside", int(leftover.sum()))


def process_air() -> None:
    tmp = ASSETS / "_rebuild_cells"
    tmp.mkdir(parents=True, exist_ok=True)
    for src, prefix, held, keep in AIR_SHEETS:
        if not src.exists():
            print("missing", src.name)
            continue
        cells = SPLIT.split_sheet(src, even=True, overlap=0.04)
        print(src.name, "cells", len(cells), "->", prefix, "held" if held else "feet", "keep" if keep else "full")
        girl = prefix.startswith("girl")
        for i, cell in enumerate(cells, start=1):
            raw = tmp / f"{prefix}-cell{i}.png"
            cell.save(raw)
            dest = ASSETS / f"{prefix}{i}.png"
            finish_pink(raw, dest, held, keep, tall="chute" in prefix.lower())
            if "chute" in prefix.lower() and not (prefix.endswith("Pack") and i >= 3):
                paint_chute_underside(dest, girl)


def process_extra() -> None:
    tmp = ASSETS / "_rebuild_cells"
    tmp.mkdir(parents=True, exist_ok=True)
    for src, prefix, held, keep in EXTRA_SHEETS:
        if not src.exists():
            print("missing", src.name)
            continue
        cells = SPLIT.split_sheet(src, even=True, overlap=0.04)
        print(src.name, "cells", len(cells), "->", prefix)
        for i, cell in enumerate(cells, start=1):
            raw = tmp / f"{prefix}-cell{i}.png"
            cell.save(raw)
            dest = ASSETS / f"{prefix}{i}.png"
            finish_pink(raw, dest, held, keep, tall="chute" in prefix.lower() and "Pack" not in prefix)
            if "chute" in prefix.lower() and "Pack" not in prefix:
                paint_chute_underside(dest, prefix.startswith("girl"))
    for src, dest_name, keep in EXTRA_STILLS:
        if not src.exists():
            print("missing", src.name)
            continue
        raw = tmp / dest_name
        Image.open(src).convert("RGBA").save(raw)
        dest = ASSETS / dest_name
        finish_pink(raw, dest, False, keep)
        print("still", dest_name)


def crop_alpha(path: Path, pad: int = 8) -> None:
    arr = np.array(Image.open(path).convert("RGBA"))
    alpha = arr[:, :, 3] > 10
    ys, xs = np.where(alpha)
    if len(xs) == 0:
        print("empty", path.name)
        return
    x0 = max(0, int(xs.min()) - pad)
    y0 = max(0, int(ys.min()) - pad)
    x1 = min(arr.shape[1], int(xs.max()) + pad + 1)
    y1 = min(arr.shape[0], int(ys.max()) + pad + 1)
    Image.fromarray(arr[y0:y1, x0:x1], "RGBA").save(path)


def paint_spirit(path: Path) -> None:
    img = Image.new("RGBA", (220, 140), (0, 0, 0, 0))
    overlay = Image.new("RGBA", img.size, (0, 0, 0, 0))
    from PIL import ImageDraw
    draw = ImageDraw.Draw(overlay)
    draw.ellipse((38, 58, 96, 92), fill=(48, 42, 58, 120))
    draw.ellipse((124, 58, 182, 92), fill=(48, 42, 58, 120))
    img = Image.alpha_composite(img, overlay)
    img.save(path)
    print("spirit", path.name)


def process_fx() -> None:
    tmp = ASSETS / "_rebuild_cells"
    tmp.mkdir(parents=True, exist_ok=True)
    src = SRC_DIR / "xinxin-status-fx-4.jpg"
    if src.exists():
        img = Image.open(src).convert("RGBA")
        w, h = img.size
        names = ["fx-dirt.png", "fx-cloud.png", "fx-sick.png", "fx-zzz.png"]
        boxes = [
            (0, 0, w // 2, h // 2),
            (w // 2, 0, w, h // 2),
            (0, h // 2, w // 2, h),
            (w // 2, h // 2, w, h),
        ]
        for name, box in zip(names, boxes):
            raw = tmp / name
            img.crop(box).save(raw)
            dest = ASSETS / name
            LOCK.key_pink(raw, dest)
            crop_alpha(dest, 6)
            print("fx", name)
    paint_spirit(ASSETS / "fx-spirit.png")
    furn = SRC_DIR / "xinxin-furniture-3.jpg"
    if furn.exists():
        img = Image.open(furn).convert("RGBA")
        w, h = img.size
        for i, name in enumerate(("furn-tree.png", "furn-stool.png", "furn-beach.png")):
            raw = tmp / name
            img.crop((int(w * i / 3), 0, int(w * (i + 1) / 3), h)).save(raw)
            dest = ASSETS / name
            LOCK.key_pink(raw, dest)
            crop_alpha(dest, 8)
            print("furn", name)


FINAL_SHEETS = [
    (SRC_DIR / "xinxin-girl-sidewalk-4.jpg", "girl-walk", False, True, False),
    (SRC_DIR / "xinxin-girl-eat-blackpaw-4.jpg", "girl-eat", False, True, False),
    (SRC_DIR / "xinxin-girl-bath-blackpaw-4.jpg", "girl-bath", False, True, False),
    (SRC_DIR / "xinxin-girl-play-blackpaw-4.jpg", "girl-play", False, True, False),
    (SRC_DIR / "xinxin-girl-held-normaleyes-4.jpg", "girl-held", True, True, False),
    (SRC_DIR / "xinxin-girl-chute-neckempty-4.jpg", "girl-chute", False, False, True),
    (SRC_DIR / "xinxin-boy-peek-tail-4.jpg", "boy-peek", False, True, False),
    (SRC_DIR / "xinxin-girl-peek-tail-4.jpg", "girl-peek", False, True, False),
    (SRC_DIR / "xinxin-boy-climb-4.jpg", "boy-climb", False, True, False),
    (SRC_DIR / "xinxin-girl-climb-4.jpg", "girl-climb", False, True, False),
    (SRC_DIR / "xinxin-boy-sun-4.jpg", "boy-sun", False, True, False),
    (SRC_DIR / "xinxin-girl-sun-4.jpg", "girl-sun", False, True, False),
]
FINAL_STILLS = [
    (SRC_DIR / "xinxin-boy-wave-bothblack.jpg", "boy-wave.png"),
    (SRC_DIR / "xinxin-girl-wave-bothblack.jpg", "girl-wave.png"),
]


def recolor_teal_to_rose(path: Path) -> None:
    arr = np.array(Image.open(path).convert("RGBA")).astype(np.float32)
    r, g, b, a = arr[:, :, 0], arr[:, :, 1], arr[:, :, 2], arr[:, :, 3]
    teal = (a > 18) & (g > r + 12) & (g > 70) & (b > 70) & (b > r)
    mag = (a > 18) & (r > 150) & (g < 120) & (b > 70) & ((r - g) > 50) & (b > g * 0.8)
    arr[:, :, 0] = np.where(teal, 196, r)
    arr[:, :, 1] = np.where(teal, 78, g)
    arr[:, :, 2] = np.where(teal, 88, b)
    arr[:, :, 3] = np.where(mag, 0, a)
    Image.fromarray(arr.astype(np.uint8), "RGBA").save(path)
    print(path.name, "teal", int(teal.sum()), "mag", int(mag.sum()))


def process_final() -> None:
    tmp = ASSETS / "_rebuild_cells"
    tmp.mkdir(parents=True, exist_ok=True)
    for src, prefix, held, keep, tall in FINAL_SHEETS:
        if not src.exists():
            print("missing", src.name)
            continue
        cells = SPLIT.split_sheet(src, even=True, overlap=0.04)
        print(src.name, "cells", len(cells), "->", prefix)
        for i, cell in enumerate(cells, start=1):
            raw = tmp / f"{prefix}-cell{i}.png"
            cell.save(raw)
            dest = ASSETS / f"{prefix}{i}.png"
            finish_pink(raw, dest, held, keep, tall=tall)
            if prefix == "girl-chute":
                recolor_teal_to_rose(dest)
    for src, dest_name in FINAL_STILLS:
        if not src.exists():
            print("missing", src.name)
            continue
        raw = tmp / dest_name
        Image.open(src).convert("RGBA").save(raw)
        finish_pink(raw, ASSETS / dest_name, False, True)
        print("still", dest_name)
    src = SRC_DIR / "xinxin-fx-overlays-v2.jpg"
    if src.exists():
        img = Image.open(src).convert("RGBA")
        w, h = img.size
        names = ["fx-dirt.png", "fx-cloud.png", "fx-spirit.png", "fx-sick.png"]
        boxes = [
            (0, 0, w // 2, h // 2),
            (w // 2, 0, w, h // 2),
            (0, h // 2, w // 2, h),
            (w // 2, h // 2, w, h),
        ]
        for name, box in zip(names, boxes):
            raw = tmp / name
            img.crop(box).save(raw)
            dest = ASSETS / name
            LOCK.key_pink(raw, dest)
            crop_alpha(dest, 6)
            print("fx", name)
    aliases()
    for gender in ("boy", "girl"):
        peek1 = ASSETS / f"{gender}-peek1.png"
        if peek1.exists():
            Image.open(peek1).save(ASSETS / f"{gender}-peek.png")


def process_stills() -> None:
    tmp = ASSETS / "_rebuild_cells"
    tmp.mkdir(parents=True, exist_ok=True)
    for src, dest_name in STILLS:
        if not src.exists():
            print("missing", src.name)
            continue
        raw = tmp / dest_name
        Image.open(src).convert("RGBA").save(raw)
        finish_pink(raw, ASSETS / dest_name, False)


def paint_marks() -> None:
    for gender, girl in (("boy", False), ("girl", True)):
        names = [
            f"{gender}-sit.png",
            f"{gender}-poke.png",
            f"{gender}-wave.png",
        ]
        for i in range(1, 5):
            names.extend(
                [
                    f"{gender}-idle{i}.png",
                    f"{gender}-walk{i}.png",
                    f"{gender}-talk{i}.png",
                    f"{gender}-eat{i}.png",
                    f"{gender}-bath{i}.png",
                    f"{gender}-play{i}.png",
                    f"{gender}-sleep{i}.png",
                    f"{gender}-lick{i}.png",
                ]
            )
        names.extend([f"{gender}-held1.png", f"{gender}-held4.png"])
        for name in names:
            path = ASSETS / name
            if path.exists():
                PAINT.paint(path, girl)


def aliases() -> None:
    pairs = [
        ("boy-idle1.png", "boy-idle.png"),
        ("girl-idle1.png", "girl-idle.png"),
        ("boy-talk1.png", "boy-talk.png"),
        ("girl-talk1.png", "girl-talk.png"),
        ("boy-eat1.png", "boy-eat.png"),
        ("girl-eat1.png", "girl-eat.png"),
        ("boy-held1.png", "boy-held.png"),
        ("girl-held1.png", "girl-held.png"),
        ("boy-play1.png", "boy-play.png"),
        ("girl-play1.png", "girl-play.png"),
        ("boy-bath1.png", "boy-bath.png"),
        ("girl-bath1.png", "girl-bath.png"),
        ("boy-sit1.png", "boy-sit.png"),
        ("girl-sit1.png", "girl-sit.png"),
    ]
    for src, dest in pairs:
        s, d = ASSETS / src, ASSETS / dest
        if s.exists():
            Image.open(s).save(d)


def main() -> None:
    if "final" in sys.argv:
        process_final()
        print("final rebuild done")
        return
    if "extra" in sys.argv:
        process_extra()
        process_fx()
        aliases()
        print("extra rebuild done")
        return
    if "fx" in sys.argv:
        process_fx()
        print("fx rebuild done")
        return
    only_air = "air" in sys.argv
    if only_air:
        process_air()
        print("air rebuild done")
        return
    process_stills()
    process_four()
    process_air()
    LOCK.process()
    FACES.process()
    FACES.process_cycles(FACES.SCRATCH_SHEETS)
    paint_marks()
    aliases()
    print("rebuild done", len(list(ASSETS.glob("*.png"))), "pngs")


if __name__ == "__main__":
    main()
