"""Normalize greet frames to idle canvas: transparent bg + same foot/scale."""
from pathlib import Path
from PIL import Image

ASSETS = Path(r"I:\G盘迁移备份\workrpase\BRAIN\pet\assets")
GEN = Path(r"C:\Users\Administrator\.cursor\projects\i-G-workrpase-BRAIN\assets")
W, H = 760, 920
# idle 角色大约落在这个高度带
TARGET_CONTENT_H = 528
FOOT_Y = 896


def key_black(im: Image.Image, thr: int = 18) -> Image.Image:
    im = im.convert("RGBA")
    px = im.load()
    w, h = im.size
    for y in range(h):
        for x in range(w):
            r, g, b, a = px[x, y]
            if a > 0 and r <= thr and g <= thr and b <= thr:
                px[x, y] = (0, 0, 0, 0)
    return im


def content_bbox(im: Image.Image):
    px = im.load()
    w, h = im.size
    minx, miny, maxx, maxy = w, h, 0, 0
    found = False
    for y in range(h):
        for x in range(w):
            r, g, b, a = px[x, y]
            if a > 20 and r + g + b > 40:
                found = True
                minx = min(minx, x)
                miny = min(miny, y)
                maxx = max(maxx, x)
                maxy = max(maxy, y)
    if not found:
        return None
    pad = 8
    return (
        max(0, minx - pad),
        max(0, miny - pad),
        min(w, maxx + 1 + pad),
        min(h, maxy + 1 + pad),
    )


def fit_like_idle(src: Path, flip: bool = False) -> Image.Image:
    im = key_black(Image.open(src))
    if flip:
        im = im.transpose(Image.Transpose.FLIP_LEFT_RIGHT)
    box = content_bbox(im)
    crop = im if box is None else im.crop(box)
    cw, ch = crop.size
    scale = TARGET_CONTENT_H / ch
    # 举手芭蕾会更高，允许略放大但不超过画布
    nw = max(1, int(cw * scale))
    nh = max(1, int(ch * scale))
    if nh > 820:
        scale = 820 / ch
        nw = max(1, int(cw * scale))
        nh = max(1, int(ch * scale))
    if nw > 700:
        scale = 700 / cw
        nw = max(1, int(cw * scale))
        nh = max(1, int(ch * scale))
    resized = crop.resize((nw, nh), Image.Resampling.LANCZOS)
    canvas = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    ox = (W - nw) // 2
    oy = FOOT_Y - nh
    if oy < 20:
        oy = 20
    canvas.paste(resized, (ox, oy), resized)
    return canvas


def save(img: Image.Image, name: str) -> None:
    out = ASSETS / name
    img.save(out)
    print("saved", out.name, "corner", img.getpixel((0, 0)))


def main() -> None:
    jobs = [
        ("boy-trump1.png", GEN / "boy-trump-wave1.jpg", False),
        ("boy-trump2.png", GEN / "boy-trump-wave2.jpg", False),
        ("boy-trump3.png", GEN / "boy-trump-wave3.jpg", False),
        ("girl-ballet1.png", GEN / "girl-ballet-f.jpg", False),
        ("girl-ballet2.png", GEN / "girl-ballet-r.jpg", False),
        ("girl-ballet3.png", GEN / "girl-ballet-b.jpg", False),
        ("girl-ballet4.png", GEN / "girl-ballet-l.jpg", False),
        ("girl-ballet5.png", GEN / "girl-ballet-f.jpg", True),
        ("girl-ballet-prep.png", ASSETS / "girl-happy1.png", False),
    ]
    for name, src, flip in jobs:
        if not src.exists():
            raise SystemExit(f"missing {src}")
        save(fit_like_idle(src, flip=flip), name)
    print("done")


if __name__ == "__main__":
    main()
