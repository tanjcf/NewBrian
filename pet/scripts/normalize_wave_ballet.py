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
    # 先把近黑不透明底抠成透明，避免孵化窗出现黑块
    px = im.load()
    w, h = im.size
    for y in range(h):
        for x in range(w):
            r, g, b, a = px[x, y]
            if a > 0 and r <= 12 and g <= 12 and b <= 12:
                px[x, y] = (0, 0, 0, 0)
    box = content_bbox(im)
    crop = im if box is None else im.crop(box)
    canvas = Image.new("RGBA", (760, 920), (0, 0, 0, 0))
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
    # boy: 原版短腿挥手；左手用镜像，腿长绝不改
    save(normalize(ASSETS / "boy-wave.png"), "boy-wave-right.png")
    save(normalize(ASSETS / "boy-wave.png", flip=True), "boy-wave-left.png")

    # girl ballet short legs
    mapping = [
        ("girl-ballet1.png", GEN / "girl-ballet-front-short.jpg", False),
        ("girl-ballet2.png", GEN / "girl-ballet-side-r-short.jpg", False),
        ("girl-ballet3.png", GEN / "girl-ballet-back-short.jpg", False),
        ("girl-ballet4.png", GEN / "girl-ballet-side-l-short.jpg", False),
        ("girl-ballet5.png", GEN / "girl-ballet-front-short.jpg", True),
    ]
    for name, src, flip in mapping:
        save(normalize(src, flip=flip), name)
    # prep: short-leg happy/idle based — use girl-happy1 proportions (original)
    save(normalize(ASSETS / "girl-happy1.png"), "girl-ballet-prep.png")
    print("done")


if __name__ == "__main__":
    main()
