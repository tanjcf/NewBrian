from collections import deque
from pathlib import Path

import numpy as np
from PIL import Image

ROOT = Path(r"C:\workrpase\BRAIN\pet\assets")
PROTO = Path(r"C:\workrpase\BRAIN\docs\prototypes\assets")
PROTO.mkdir(parents=True, exist_ok=True)


def flood_cut(src: Path, destinations: list[Path], tol: float, soft: float) -> None:
    im = Image.open(src).convert("RGBA")
    arr = np.asarray(im).astype(np.float32)
    h, w = arr.shape[:2]
    rgb = arr[:, :, :3]
    seeds = [(0, 0), (0, w - 1), (h - 1, 0), (h - 1, w - 1), (0, w // 2), (h - 1, w // 2), (h // 2, 0), (h // 2, w - 1)]
    bg_acc = []
    visited = np.zeros((h, w), dtype=bool)
    q = deque()
    for y, x in seeds:
        if not visited[y, x]:
            visited[y, x] = True
            q.append((y, x))
            bg_acc.append(rgb[y, x].copy())
    bg = np.median(np.stack(bg_acc), axis=0)

    while q:
        y, x = q.popleft()
        for ny, nx in ((y - 1, x), (y + 1, x), (y, x - 1), (y, x + 1)):
            if ny < 0 or nx < 0 or ny >= h or nx >= w or visited[ny, nx]:
                continue
            if float(np.linalg.norm(rgb[ny, nx] - bg)) <= tol:
                visited[ny, nx] = True
                q.append((ny, nx))

    dist = np.linalg.norm(rgb - bg, axis=2)
    # also kill leftover near-bg islands that flood missed (global proximity)
    near_bg = dist <= tol
    alpha = np.where(visited | near_bg, 0.0, np.clip((dist - (tol - soft)) / max(soft, 1.0), 0.0, 1.0) * 255.0)
    alpha = np.minimum(arr[:, :, 3], alpha)
    out = arr.copy()
    out[:, :, 3] = alpha.astype(np.uint8)
    result = Image.fromarray(out.astype(np.uint8), "RGBA")
    for dst in destinations:
        dst.parent.mkdir(parents=True, exist_ok=True)
        result.save(dst)
    opaque = float((out[:, :, 3] > 200).mean() * 100)
    print(f"{src.name} -> {[d.name for d in destinations]} opaque={opaque:.1f}%")


# 3D hatch portraits (beige)
flood_cut(
    ROOT / "xinxin-cat-boy-3d.jpg",
    [PROTO / "xinxin-boy-cut.png", ROOT / "xinxin-cat-boy-3d.png"],
    tol=32,
    soft=16,
)
flood_cut(
    ROOT / "xinxin-cat-girl-3d.jpg",
    [PROTO / "xinxin-girl-cut.png", ROOT / "xinxin-cat-girl-3d.png"],
    tol=32,
    soft=16,
)
# wave sprites (black)
flood_cut(
    ROOT / "boy-wave.png",
    [PROTO / "boy-wave-cut.png", ROOT / "boy-wave-cut.png"],
    tol=22,
    soft=12,
)
flood_cut(
    ROOT / "girl-wave.png",
    [PROTO / "girl-wave-cut.png", ROOT / "girl-wave-cut.png"],
    tol=22,
    soft=12,
)
print("done")
