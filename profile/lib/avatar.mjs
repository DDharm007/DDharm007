import sharp from 'sharp';

/**
 * Convert an avatar photo into a 40x40 grid of shade indices (0 = empty background, 1..7 = face shades).
 * Light mode maps dark features -> high shade index (7), light skin -> low shade index (1).
 * Dark mode flips the shades so bright skin -> high shade index (7), dark features -> low shade index (1).
 */
export async function buildFaceGrid(imagePath, { gridSize = 40 } = {}) {
  const img = sharp(imagePath);
  const meta = await img.metadata();
  const minDim = Math.min(meta.width, meta.height);
  const cropSize = Math.round(minDim * 0.58);
  const left = Math.max(0, Math.round((meta.width - cropSize) / 2));
  const top = Math.max(0, Math.round(meta.height * 0.08));

  const { data, info } = await img
    .extract({ left, top, width: cropSize, height: cropSize })
    .resize(gridSize, gridSize, { kernel: 'lanczos3' })
    .raw()
    .toBuffer({ resolveWithObject: true });

  const ch = info.channels;
  const total = gridSize * gridSize;
  const bg = new Uint8Array(total);

  // Sample corner color to support general solid backgrounds too
  const cornerR = data[0];
  const cornerG = data[1];
  const cornerB = data[2];

  const isBgCandidate = (idx) => {
    const r = data[idx * ch];
    const g = data[idx * ch + 1];
    const b = data[idx * ch + 2];
    const nearCorner =
      Math.abs(r - cornerR) < 28 &&
      Math.abs(g - cornerG) < 28 &&
      Math.abs(b - cornerB) < 34;
    const darkOuter = r < 48 && g < 48 && b < 85 && b >= r;
    const purpleCircle = b > 125 && g < 95 && b - g > 65;
    return nearCorner || darkOuter || purpleCircle;
  };

  // Flood-fill from all four edges so interior hair/eyes stay intact
  const queue = [];
  for (let x = 0; x < gridSize; x += 1) {
    queue.push(x, (gridSize - 1) * gridSize + x);
  }
  for (let y = 0; y < gridSize; y += 1) {
    queue.push(y * gridSize, y * gridSize + (gridSize - 1));
  }

  while (queue.length > 0) {
    const idx = queue.pop();
    if (bg[idx] || !isBgCandidate(idx)) continue;
    bg[idx] = 1;
    const x = idx % gridSize;
    const y = Math.floor(idx / gridSize);
    if (x > 0) queue.push(idx - 1);
    if (x < gridSize - 1) queue.push(idx + 1);
    if (y > 0) queue.push(idx - gridSize);
    if (y < gridSize - 1) queue.push(idx + gridSize);
  }

  // Keep only connected foreground components of size >= 15 (removes stray edge speckles)
  const visited = new Uint8Array(total);
  for (let i = 0; i < total; i += 1) {
    if (bg[i] || visited[i]) continue;
    const comp = [];
    const stack = [i];
    visited[i] = 1;
    while (stack.length > 0) {
      const cur = stack.pop();
      comp.push(cur);
      const x = cur % gridSize;
      const y = Math.floor(cur / gridSize);
      const neighbors = [];
      if (x > 0) neighbors.push(cur - 1);
      if (x < gridSize - 1) neighbors.push(cur + 1);
      if (y > 0) neighbors.push(cur - gridSize);
      if (y < gridSize - 1) neighbors.push(cur + gridSize);
      for (const n of neighbors) {
        if (!bg[n] && !visited[n]) {
          visited[n] = 1;
          stack.push(n);
        }
      }
    }
    if (comp.length < 15) {
      for (const idx of comp) bg[idx] = 1;
    }
  }

  // Compute luminance range across foreground pixels for strong 7-shade contrast
  const lums = new Float32Array(total);
  let minLum = 1;
  let maxLum = 0;

  for (let i = 0; i < total; i += 1) {
    if (bg[i]) continue;
    const r = data[i * ch];
    const g = data[i * ch + 1];
    const b = data[i * ch + 2];
    const lum = (0.299 * r + 0.587 * g + 0.114 * b) / 255;
    lums[i] = lum;
    if (lum < minLum) minLum = lum;
    if (lum > maxLum) maxLum = lum;
  }

  const span = Math.max(0.15, maxLum - minLum);
  const lightGrid = Array.from({ length: gridSize }, () => Array(gridSize).fill(0));
  const darkGrid = Array.from({ length: gridSize }, () => Array(gridSize).fill(0));

  for (let y = 0; y < gridSize; y += 1) {
    for (let x = 0; x < gridSize; x += 1) {
      const i = y * gridSize + x;
      if (bg[i]) continue;
      const norm = Math.min(1, Math.max(0, (lums[i] - minLum) / span));
      const darkLevel = Math.min(7, Math.max(1, Math.round(norm * 6) + 1));
      const lightLevel = 8 - darkLevel; // flipped between light and dark mode
      darkGrid[y][x] = darkLevel;
      lightGrid[y][x] = lightLevel;
    }
  }

  return { gridSize, lightGrid, darkGrid };
}
