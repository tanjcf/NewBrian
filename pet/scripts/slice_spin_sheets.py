from pathlib import Path
from PIL import Image


def place_on_canvas(crop: Image.Image) -> Image.Image:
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


def content_bbox(cell: Image.Image, edge_trim: float = 0.12):
    """Ignore left/right gutters so adjacent-panel bleed is dropped."""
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
                if x < minx:
                    minx = x
                if y < miny:
                    miny = y
                if x > maxx:
                    maxx = x
                if y > maxy:
                    maxy = y
    if not found:
        return None
    pad = 6
    return (
        max(x0, minx - pad),
        max(0, miny - pad),
        min(x1, maxx + 1 + pad),
        min(ch, maxy + 1 + pad),
    )


def slice_sheet(path: Path, out_prefix: str, out_dir: Path, count: int = 8) -> None:
    im = Image.open(path).convert("RGBA")
    w, h = im.size
    # leave a small overlap gap discarded between cells
    gap = max(4, w // 200)
    usable = w - gap * (count - 1)
    cell_w = usable // count
    cursor = 0
    for i in range(count):
        x0 = cursor
        x1 = cursor + cell_w
        cell = im.crop((x0, 0, x1, h))
        box = content_bbox(cell)
        crop = cell if box is None else cell.crop(box)
        canvas = place_on_canvas(crop)
        out = out_dir / f"{out_prefix}{i + 1}.png"
        canvas.save(out)
        print("wrote", out.name, "box", box)
        cursor = x1 + gap


def main() -> None:
    assets = Path(r"I:\G盘迁移备份\workrpase\BRAIN\pet\assets")
    base = Path(r"C:\Users\Administrator\.cursor\projects\i-G-workrpase-BRAIN\assets")
    slice_sheet(base / "boy-spin-turnaround-sheet.jpg", "boy-spin", assets)
    slice_sheet(base / "girl-spin-turnaround-sheet.jpg", "girl-spin", assets)
    print("done")


if __name__ == "__main__":
    main()
