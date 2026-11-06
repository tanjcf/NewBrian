function sampleEdgeColor(data, width, height) {
  const points = [
    0,
    (width - 1) * 4,
    (height - 1) * width * 4,
    ((height - 1) * width + width - 1) * 4
  ];
  let r = 0;
  let g = 0;
  let b = 0;
  for (const i of points) {
    r += data[i];
    g += data[i + 1];
    b += data[i + 2];
  }
  return { r: r / 4, g: g / 4, b: b / 4 };
}

function near(data, i, color, threshold) {
  return (
    Math.abs(data[i] - color.r) +
    Math.abs(data[i + 1] - color.g) +
    Math.abs(data[i + 2] - color.b)
  ) < threshold * 3;
}

export function keyPaperBackground(image, crop) {
  const sourceW = image.naturalWidth || image.width;
  const sourceH = image.naturalHeight || image.height;
  const sx = Math.round((crop?.x || 0) * sourceW);
  const sy = Math.round((crop?.y || 0) * sourceH);
  const sw = Math.round((crop?.w || 1) * sourceW);
  const sh = Math.round((crop?.h || 1) * sourceH);
  const canvas = document.createElement("canvas");
  canvas.width = sw;
  canvas.height = sh;
  const ctx = canvas.getContext("2d", { willReadFrequently: true });
  ctx.drawImage(image, sx, sy, sw, sh, 0, 0, sw, sh);
  const frame = ctx.getImageData(0, 0, sw, sh);
  const { data, width, height } = frame;
  const bg = sampleEdgeColor(data, width, height);
  const visited = new Uint8Array(width * height);
  const queue = [];
  const push = (x, y) => {
    if (x < 0 || y < 0 || x >= width || y >= height) return;
    const p = y * width + x;
    if (visited[p]) return;
    if (!near(data, p * 4, bg, 26)) return;
    visited[p] = 1;
    queue.push(p);
  };
  for (let x = 0; x < width; x += 1) {
    push(x, 0);
    push(x, height - 1);
  }
  for (let y = 0; y < height; y += 1) {
    push(0, y);
    push(width - 1, y);
  }
  while (queue.length) {
    const p = queue.pop();
    const i = p * 4;
    data[i + 3] = 0;
    const x = p % width;
    const y = (p - x) / width;
    push(x + 1, y);
    push(x - 1, y);
    push(x, y + 1);
    push(x, y - 1);
  }
  ctx.putImageData(frame, 0, 0);
  return canvas;
}

export function loadImage(src) {
  return new Promise((resolve, reject) => {
    const image = new Image();
    image.onload = () => resolve(image);
    image.onerror = () => reject(new Error("sprite missing: " + src));
    image.src = src;
  });
}
