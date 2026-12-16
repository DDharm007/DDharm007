import sharp from 'sharp';

/**
 * Convert an avatar photo into a 40x40 grid of shade indices (0 = empty background, 1..7 = face shades).
 * Preserves dark hair inside the portrait circle, auto-centers the silhouette in the 40x40 grid,
 * and enhances local contrast so facial features read crisply in both light and dark modes.
 */
export async function buildFaceGrid(imagePath, { gridSize = 40 } = {}) {
  const img = sharp(imagePath);
  const meta = await img.metadata();
  const w = meta.width;
  const h = meta.height;

  // Read at medium resolution first to find the true foreground bounding box (hair + face + upper neck)
  const sampleSize = 160;
  const { data: sData, info: sInfo } = await img
    .clone()
    .resize(sampleSize, sampleSize, { fit: 'cover', kernel: 'lanczos3' })
    .raw()
    .toBuffer({ resolveWithObject: true });

  const sCh = sInfo.channels;
  const sTotal = sampleSize * sampleSize;
  const sBg = new Uint8Array(sTotal);

  const isBgPixel = (data, ch, idx) => {
    const r = data[idx * ch];
    const g = data[idx * ch + 1];
    const b = data[idx * ch + 2];
    // Outer dark blue-navy border around circle (distinct from warm dark hair where r >= b)
    const darkNavyOuter = b > r + 6 && r < 46 && g < 44 && b < 85;
    // Vivid purple circle backdrop behind the portrait
    const purpleBackdrop = b > 120 && g < 95 && b - g > 62;
    return darkNavyOuter || purpleBackdrop;
  };

  // Flood-fill background from edges on the 160x160 sample
  const q = [];
  for (let x = 0; x < sampleSize; x += 1) {
    q.push(x, (sampleSize - 1) * sampleSize + x);
  }
  for (let y = 0; y < sampleSize; y += 1) {
    q.push(y * sampleSize, y * sampleSize + (sampleSize - 1));
  }
  while (q.length > 0) {
    const idx = q.pop();
    if (sBg[idx] || !isBgPixel(sData, sCh, idx)) continue;
    sBg[idx] = 1;
    const x = idx % sampleSize;
    const y = Math.floor(idx / sampleSize);
    if (x > 0) q.push(idx - 1);
    if (x < sampleSize - 1) q.push(idx + 1);
    if (y > 0) q.push(idx - sampleSize);
    if (y < sampleSize - 1) q.push(idx + sampleSize);
  }

  // Find head top and horizontal bounds (upper 68% of image covers head + face + neck, excluding wide shoulders)
  let minX = sampleSize;
  let maxX = 0;
  let minY = sampleSize;
  const headLimitY = Math.floor(sampleSize * 0.68);
  for (let y = 0; y < headLimitY; y += 1) {
    for (let x = 0; x < sampleSize; x += 1) {
      if (!sBg[y * sampleSize + x]) {
        if (x < minX) minX = x;
        if (x > maxX) maxX = x;
        if (y < minY) minY = y;
      }
    }
  }

  // Convert head bounds back to original pixel coordinates and build a tight, centered square crop
  const scaleX = w / sampleSize;
  const scaleY = h / sampleSize;
  const headCenterX = ((minX + maxX) / 2) * scaleX;
  const headTopY = minY * scaleY;
  const headWidth = (maxX - minX) * scaleX;
  const cropSize = Math.min(Math.min(w, h), Math.round(headWidth * 1.28));
  const left = Math.max(0, Math.min(w - cropSize, Math.round(headCenterX - cropSize / 2)));
  const top = Math.max(0, Math.min(h - cropSize, Math.round(headTopY - cropSize * 0.06)));

  const { data, info } = await sharp(imagePath)
    .extract({ left, top, width: cropSize, height: cropSize })
    .sharpen({ sigma: 0.9, m1: 1.2, m2: 1.8 })
    .resize(gridSize, gridSize, { kernel: 'lanczos3' })
    .raw()
    .toBuffer({ resolveWithObject: true });

  const ch = info.channels;
  const total = gridSize * gridSize;
  const bg = new Uint8Array(total);

  const queue = [];
  for (let x = 0; x < gridSize; x += 1) {
    queue.push(x, (gridSize - 1) * gridSize + x);
  }
  for (let y = 0; y < gridSize; y += 1) {
    queue.push(y * gridSize, y * gridSize + (gridSize - 1));
  }

  while (queue.length > 0) {
    const idx = queue.pop();
    if (bg[idx] || !isBgPixel(data, ch, idx)) continue;
    bg[idx] = 1;
    const x = idx % gridSize;
    const y = Math.floor(idx / gridSize);
    if (x > 0) queue.push(idx - 1);
    if (x < gridSize - 1) queue.push(idx + 1);
    if (y > 0) queue.push(idx - gridSize);
    if (y < gridSize - 1) queue.push(idx + gridSize);
  }

  // Keep only connected foreground components of size >= 15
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

  // Contrast-stretched luminance quantization into 7 shades
  const lums = new Float32Array(total);
  const fgValues = [];
  for (let i = 0; i < total; i += 1) {
    if (bg[i]) continue;
    const r = data[i * ch];
    const g = data[i * ch + 1];
    const b = data[i * ch + 2];
    const lum = (0.299 * r + 0.587 * g + 0.114 * b) / 255;
    lums[i] = lum;
    fgValues.push(lum);
  }

  fgValues.sort((a, b) => a - b);
  const pLow = fgValues[Math.floor(fgValues.length * 0.04)] ?? 0;
  const pHigh = fgValues[Math.floor(fgValues.length * 0.96)] ?? 1;
  const span = Math.max(0.18, pHigh - pLow);

  const lightGrid = Array.from({ length: gridSize }, () => Array(gridSize).fill(0));
  const darkGrid = Array.from({ length: gridSize }, () => Array(gridSize).fill(0));

  for (let y = 0; y < gridSize; y += 1) {
    for (let x = 0; x < gridSize; x += 1) {
      const i = y * gridSize + x;
      if (bg[i]) continue;
      // Gamma-adjusted contrast so midtones (eyes, eyebrows, nose, lips) separate clearly from hair & highlights
      const norm = Math.min(1, Math.max(0, (lums[i] - pLow) / span));
      const curved = Math.pow(norm, 0.92);
      const darkLevel = Math.min(7, Math.max(1, Math.round(curved * 6) + 1));
      const lightLevel = 8 - darkLevel;
      darkGrid[y][x] = darkLevel;
      lightGrid[y][x] = lightLevel;
    }
  }

  return { gridSize, lightGrid, darkGrid };
}
