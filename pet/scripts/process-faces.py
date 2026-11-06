"""Split hot-pink expression sheets into QQ-pet complete frames."""
from importlib.util import module_from_spec, spec_from_file_location
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
ASSETS = ROOT / "assets"
SRC_DIR = Path(r"C:\Users\Administrator\.cursor\projects\C-workrpase-BRAIN\assets")
TMP = ASSETS / "_face_cells"

CYCLE_SHEETS = [
    (SRC_DIR / "xinxin-boy-happy-4.jpg", "boy-happy"),
    (SRC_DIR / "xinxin-boy-sad-4.jpg", "boy-sad"),
    (SRC_DIR / "xinxin-boy-angry-4.jpg", "boy-angry"),
    (SRC_DIR / "xinxin-girl-happy-4.jpg", "girl-happy"),
    (SRC_DIR / "xinxin-girl-sad-4.jpg", "girl-sad"),
    (SRC_DIR / "xinxin-girl-angry-4.jpg", "girl-angry"),
]

EXTRA_SHEETS = [
    (SRC_DIR / "xinxin-boy-extraface-4.jpg", "boy", ("shy", "surprise", "love", "pout")),
    (SRC_DIR / "xinxin-girl-extraface-4.jpg", "girl", ("shy", "surprise", "love", "pout")),
]

SCRATCH_SHEETS = [
    (SRC_DIR / "xinxin-boy-scratch-bliss-4.jpg", "boy-scratch"),
    (SRC_DIR / "xinxin-girl-scratch-bliss-4.jpg", "girl-scratch"),
]


def load_module(name: str, path: Path):
    spec = spec_from_file_location(name, path)
    mod = module_from_spec(spec)
    spec.loader.exec_module(mod)
    return mod


SPLIT = load_module("split_walk_sheet", ROOT / "scripts" / "split-walk-sheet.py")
NORM = load_module("normalize_sprites", ROOT / "scripts" / "normalize-sprites.py")
LOCK = load_module("lock_walk_tail", ROOT / "scripts" / "lock-walk-tail.py")


def finish(dest: Path) -> None:
    SPLIT.keep_main_cat(dest)
    NORM.normalize(dest)
    print("  ready", dest.name)


def process_cycles(sheets: list) -> None:
    TMP.mkdir(parents=True, exist_ok=True)
    for src, prefix in sheets:
        cells = SPLIT.split_sheet(src, even=True)
        print(src.name, "cells", len(cells), "->", prefix)
        for i, cell in enumerate(cells, start=1):
            raw = TMP / f"{prefix}-cell{i}.png"
            cell.save(raw)
            dest = ASSETS / f"{prefix}{i}.png"
            LOCK.key_pink(raw, dest)
            finish(dest)


def process() -> None:
    import sys

    if "scratch" in sys.argv:
        process_cycles(SCRATCH_SHEETS)
        return
    process_cycles(CYCLE_SHEETS)
    TMP.mkdir(parents=True, exist_ok=True)
    for src, gender, names in EXTRA_SHEETS:
        cells = SPLIT.split_sheet(src, even=True)
        print(src.name, "cells", len(cells), "->", names)
        for i, (cell, name) in enumerate(zip(cells, names), start=1):
            raw = TMP / f"{gender}-{name}-cell.png"
            cell.save(raw)
            dest = ASSETS / f"{gender}-{name}.png"
            LOCK.key_pink(raw, dest)
            finish(dest)


if __name__ == "__main__":
    process()
