"""Normalize generated spin angle frames into pet/assets boy-spinN / girl-spinN."""
from pathlib import Path
from PIL import Image

ASSETS = Path(r"I:\G盘迁移备份\workrpase\BRAIN\pet\assets")
GEN = Path(r"C:\Users\Administrator\.cursor\projects\i-G-workrpase-BRAIN\assets")


def content_bbox(im: Image.Image):
    px = im.load()
    w, h = im.size
    minx, miny, maxx, maxy = w, h, 0, 0
    found = False
    for y in range(h):
        for x in range(w):
            r, g, b, a = px[x, y]
            if a > 8 and (r + g + b) > 40:
                found = True
                minx = min(minx, x)
                miny = min(miny, y)
                maxx = max(maxx, x)
                maxy = max(maxy, y)
    if not found:
        return None
    pad = 10
    return (
        max(0, minx - pad),
        max(0, miny - pad),
        min(w, maxx + 1 + pad),
        min(h, maxy + 1 + pad),
    )


def normalize(src: Path, flip: bool = False) -> Image.Image:
    im = Image.open(src).convert("RGBA")
    if flip:
        im = im.transpose(Image.Transpose.FLIP_LEFT_RIGHT)
    box = content_bbox(im)
    crop = im if box is None else im.crop(box)
    canvas = Image.new("RGBA", (760, 920), (0, 0, 0, 255))
    cw, ch = crop.size
    scale = min(680 / cw, 800 / ch)
    nw = max(1, int(cw * scale))
    nh = max(1, int(ch * scale))
    resized = crop.resize((nw, nh), Image.Resampling.LANCZOS)
    ox = (760 - nw) // 2
    oy = 920 - nh - 48
    canvas.paste(resized, (ox, oy), resized)
    return canvas


def save(img: Image.Image, name: str) -> None:
    out = ASSETS / name
    img.save(out)
    print("saved", out.name)


def main() -> None:
    boy_map = [
        ("boy-spin1.png", ASSETS / "boy-idle.png", False),
        ("boy-spin2.png", GEN / "boy-spin-q1.jpg", False),
        ("boy-spin3.png", GEN / "boy-spin-side-r.jpg", False),
        ("boy-spin4.png", GEN / "boy-spin-q2.jpg", False),
        ("boy-spin5.png", GEN / "boy-spin-back.jpg", False),
        ("boy-spin6.png", GEN / "boy-spin-q3.jpg", False),
        ("boy-spin7.png", GEN / "boy-spin-side-l.jpg", False),
        ("boy-spin8.png", GEN / "boy-spin-q1.jpg", True),  # 3/4 front-left via mirror
    ]
    girl_map = [
        ("girl-spin1.png", ASSETS / "girl-idle.png", False),
        ("girl-spin2.png", GEN / "girl-spin-q1.jpg", False),
        ("girl-spin3.png", GEN / "girl-spin-side-r.jpg", False),
        ("girl-spin4.png", GEN / "girl-spin-q2.jpg", False),
        ("girl-spin5.png", GEN / "girl-spin-back.jpg", False),
        ("girl-spin6.png", GEN / "girl-spin-q3.jpg", False),
        ("girl-spin7.png", GEN / "girl-spin-side-l.jpg", False),
        ("girl-spin8.png", GEN / "girl-spin-q1.jpg", True),
    ]
    for name, src, flip in boy_map + girl_map:
        if not src.exists():
            raise SystemExit(f"missing {src}")
        save(normalize(src, flip=flip), name)
    print("done")


if __name__ == "__main__":
    main()
