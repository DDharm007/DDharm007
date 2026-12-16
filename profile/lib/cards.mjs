import crypto from 'node:crypto';
import { buildFontFaceCss } from './font.mjs';
import { renderIconSvg } from './icons.mjs';
import { buildNamePixelGrid } from './pixelFont.mjs';
import { buildWavingHandFrames, buildTypingCodeScene } from './pixelScenes.mjs';

const LANGUAGE_COLORS = [
  '#1E3A8A',
  '#2563EB',
  '#0284C7',
  '#4F46E5',
  '#60A5FA',
  '#38BDF8',
];

const LANGUAGE_COLORS_DARK = [
  '#60A5FA',
  '#3B82F6',
  '#38BDF8',
  '#818CF8',
  '#DBEAFE',
  '#93C5FD',
];

function esc(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function wrapText(text, maxChars, maxLines = 2) {
  const words = String(text).trim().split(/\s+/);
  const lines = [];
  let current = '';

  for (const word of words) {
    const candidate = current ? `${current} ${word}` : word;
    if (candidate.length <= maxChars) {
      current = candidate;
    } else {
      if (current) lines.push(current);
      current = word;
      if (lines.length === maxLines - 1) {
        // Put remaining text on final line and truncate if needed
        const restIdx = words.indexOf(word);
        const tail = words.slice(restIdx).join(' ');
        current = tail.length > maxChars ? `${tail.slice(0, maxChars - 1)}…` : tail;
        break;
      }
    }
  }
  if (current && lines.length < maxLines) {
    lines.push(current);
  }
  return lines;
}

function shortHash(text) {
  return crypto.createHash('sha1').update(String(text)).digest('hex').slice(0, 7);
}

function formatNumber(n) {
  return Number(n || 0).toLocaleString('en-US');
}

function formatDateShort(iso) {
  if (!iso) return 'N/A';
  const d = new Date(`${iso}T00:00:00Z`);
  return d.toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    timeZone: 'UTC',
  });
}

function wrapSvg({ width, height, label, fontText, css, body }) {
  return buildFontFaceCss(fontText).then((fontCss) => {
    return `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}" fill="none" role="img" aria-label="${esc(label)}">
  <style><![CDATA[
${fontCss}
${css}
@media (prefers-reduced-motion: reduce) {
  *, *::before, *::after {
    animation: none !important;
    transition: none !important;
  }
}
  ]]></style>
${body}
</svg>
`;
  });
}

function cardBaseRect(width, height, palette) {
  return `<rect x="0.5" y="0.5" width="${width - 1}" height="${height - 1}" rx="16" fill="${palette.card}" stroke="${palette.border}"/>`;
}

function sampleBadge(x, y, palette, isSample) {
  if (!isSample) return '';
  const w = 96;
  return `<g transform="translate(${x - w}, ${y})">
    <rect width="${w}" height="22" rx="5" fill="${palette.squares[0]}" stroke="${palette.border}"/>
    <text x="${w / 2}" y="14.5" text-anchor="middle" font-family="'JetBrains Mono', monospace" font-size="10.5" fill="${palette.secondary}">Sample data</text>
  </g>`;
}

/**
 * 1. Header Card (1280 x 420)
 * Left 40x40 square grid loops like a pixel GIF:
 *   0%-22%: Waving hand -> 22%-48%: Writing code (typing animation) -> 48%-97%: Face portrait
 * Resting state (prefers-reduced-motion) displays the finished face portrait.
 */
export async function renderHeaderCard(config, faceData, theme) {
  const W = 1280;
  const H = 420;
  const palette = config.colors[theme];
  const faceGrid = theme === 'light' ? faceData.lightGrid : faceData.darkGrid;
  const { gridSize } = faceData;

  const faceX = 48;
  const faceY = 50;
  const pitch = 8;
  const sqSize = 7.0;
  const coord = (x, y) => [
    (faceX + x * pitch).toFixed(1),
    (faceY + y * pitch).toFixed(1),
  ];

  // Static subtle 40x40 empty grid backdrop
  const backdropRects = [];
  for (let y = 0; y < gridSize; y += 1) {
    for (let x = 0; x < gridSize; x += 1) {
      const [rx, ry] = coord(x, y);
      backdropRects.push(
        `<rect x="${rx}" y="${ry}" width="${sqSize}" height="${sqSize}" rx="1.5" fill="${palette.faceShades[0]}" opacity="0.35"/>`
      );
    }
  }

  // Scene 1: Waving hand (2 alternating tilted frames)
  const { frameA, frameB } = buildWavingHandFrames();
  const renderGridRects = (grid) => {
    const rects = [];
    for (let y = 0; y < gridSize; y += 1) {
      for (let x = 0; x < gridSize; x += 1) {
        const s = grid[y][x];
        if (!s) continue;
        const [rx, ry] = coord(x, y);
        const shade = theme === 'light' ? 8 - s : s;
        rects.push(
          `<rect x="${rx}" y="${ry}" width="${sqSize}" height="${sqSize}" rx="1.5" fill="${palette.faceShades[shade]}"/>`
        );
      }
    }
    return rects.join('');
  };

  // Scene 2: Writing code with typing animation
  const codeScene = buildTypingCodeScene();
  const codeBaseRects = renderGridRects(codeScene.base);

  const TYPING_BUCKETS = 16;
  const typedRects = codeScene.typedSquares
    .map((t) => {
      const [rx, ry] = coord(t.x, t.y);
      const shade = theme === 'light' ? 8 - t.shade : t.shade;
      const bucket = Math.min(
        TYPING_BUCKETS - 1,
        Math.floor((t.step / Math.max(1, codeScene.totalSteps)) * TYPING_BUCKETS)
      );
      return `<rect class="t-b${bucket}" x="${rx}" y="${ry}" width="${sqSize}" height="${sqSize}" rx="1.5" fill="${palette.faceShades[shade]}"/>`;
    })
    .join('');

  const [curX, curY] = coord(codeScene.cursor.x, codeScene.cursor.y);
  const curShade = theme === 'light' ? 8 - codeScene.cursor.shade : codeScene.cursor.shade;
  const cursorRect = `<rect class="code-cursor" x="${curX}" y="${curY}" width="${sqSize}" height="${sqSize}" rx="1.5" fill="${palette.faceShades[curShade]}"/>`;

  const renderOverlayPoints = (pts) =>
    pts
      .map(([x, y, s]) => {
        const [rx, ry] = coord(x, y);
        const shade = theme === 'light' ? 8 - s : s;
        return `<rect x="${rx}" y="${ry}" width="${sqSize}" height="${sqSize}" rx="1.5" fill="${palette.faceShades[shade]}"/>`;
      })
      .join('');

  const handsARects = renderOverlayPoints(codeScene.typingHandsA);
  const handsBRects = renderOverlayPoints(codeScene.typingHandsB);

  // Scene 3: User's 40x40 face mosaic
  const faceRects = [];
  for (let y = 0; y < gridSize; y += 1) {
    for (let x = 0; x < gridSize; x += 1) {
      const shade = faceGrid[y][x];
      if (shade === 0) continue;
      const [rx, ry] = coord(x, y);
      const delay = ((x + y) * 0.011).toFixed(3);
      faceRects.push(
        `<rect class="face-sq" style="animation-delay:${delay}s" x="${rx}" y="${ry}" width="${sqSize}" height="${sqSize}" rx="1.5" fill="${palette.faceShades[shade]}"/>`
      );
    }
  }

  // Right: 5x7 name on contribution grid
  const { grid: nameGrid, rows, cols } = buildNamePixelGrid(config.shortName, {
    minCols: 39,
    rows: 11,
  });
  const gridX = 428;
  const gridY = 52;
  const nPitch = 20;
  const nSize = 15.5;

  const nameSquares = [];
  for (let r = 0; r < rows; r += 1) {
    for (let c = 0; c < cols; c += 1) {
      const px = gridX + c * nPitch;
      const py = gridY + r * nPitch;
      const seed = (r * 31 + c * 17 + r * c * 7) % 10;
      const initLevel = seed < 4 ? 0 : seed < 7 ? 1 : seed < 9 ? 2 : 3;

      if (nameGrid[r][c]) {
        const delay = (0.15 + c * 0.03).toFixed(3);
        nameSquares.push(
          `<rect class="name-sq" style="animation-delay:${delay}s" x="${px}" y="${py}" width="${nSize}" height="${nSize}" rx="3" fill="${palette.squares[4]}"/>`
        );
      } else {
        const bgDelay = ((c + r) * 0.01).toFixed(3);
        nameSquares.push(
          `<rect class="bg-sq bg-l${initLevel}" style="animation-delay:${bgDelay}s" x="${px}" y="${py}" width="${nSize}" height="${nSize}" rx="3" fill="${palette.squares[0]}"/>`
        );
      }
    }
  }

  const roleLines = wrapText(config.role, 64, 2);
  const roleStartY = 304;
  const roleEls = roleLines
    .map(
      (line, idx) =>
        `<text class="meta-fade" x="430" y="${roleStartY + idx * 26}" font-family="'JetBrains Mono', monospace" font-size="18" font-weight="400" fill="${palette.text}">${esc(line)}</text>`
    )
    .join('\n  ');

  const locY = roleStartY + roleLines.length * 26 + 14;
  const locText = `${config.location}  ·  @${config.username}`;

  const typingBucketCss = Array.from({ length: TYPING_BUCKETS }, (_, k) => {
    const start = (23.0 + k * 1.1).toFixed(2);
    const on = (23.4 + k * 1.1).toFixed(2);
    return `.t-b${k} { opacity: 0; animation: typeB${k} 13s linear infinite both; }
@keyframes typeB${k} {
  0%, ${start}% { opacity: 0; }
  ${on}%, 46.2% { opacity: 1; }
  47.5%, 100% { opacity: 0; }
}`;
  }).join('\n');

  const css = `
.wave-a { opacity: 0; animation: waveA 13s steps(1, end) infinite; }
.wave-b { opacity: 0; animation: waveB 13s steps(1, end) infinite; }
.code-base { opacity: 0; animation: codeWin 13s ease-in-out infinite; }
.hands-a { opacity: 0; animation: handsA 13s steps(1, end) infinite; }
.hands-b { opacity: 0; animation: handsB 13s steps(1, end) infinite; }
.code-cursor { opacity: 0; animation: cursorBlink 13s steps(1, end) infinite; }
${typingBucketCss}

.face-sq {
  opacity: 1;
  transform: scale(1);
  transform-box: fill-box;
  transform-origin: center;
  animation: facePop 13s cubic-bezier(0.22, 1, 0.36, 1) infinite both;
}
.bg-sq {
  opacity: 0.35;
  transform-box: fill-box;
  transform-origin: center;
}
.bg-l0 { animation: bgL0 13s ease-in-out infinite both; }
.bg-l1 { animation: bgL1 13s ease-in-out infinite both; }
.bg-l2 { animation: bgL2 13s ease-in-out infinite both; }
.bg-l3 { animation: bgL3 13s ease-in-out infinite both; }

.name-sq {
  opacity: 1;
  transform: scale(1);
  transform-box: fill-box;
  transform-origin: center;
  animation: nameSweep 13s ease-in-out infinite both;
}
.meta-fade {
  opacity: 1;
  animation: metaPop 13s ease-out infinite both;
  animation-delay: 0.7s;
}

@keyframes waveA {
  0%, 7%, 14% { opacity: 1; }
  3.5%, 10.5%, 17.5%, 21.5%, 100% { opacity: 0; }
}
@keyframes waveB {
  0% { opacity: 0; }
  3.5%, 10.5%, 17.5% { opacity: 1; }
  7%, 14%, 21.5%, 100% { opacity: 0; }
}
@keyframes codeWin {
  0%, 21.5% { opacity: 0; }
  23%, 46.5% { opacity: 1; }
  48%, 100% { opacity: 0; }
}
@keyframes handsA {
  0%, 22.5% { opacity: 0; }
  23%, 27.5%, 32%, 36.5%, 41% { opacity: 1; }
  25.2%, 29.8%, 34.2%, 38.8%, 45.5%, 100% { opacity: 0; }
}
@keyframes handsB {
  0%, 25.2% { opacity: 0; }
  25.2%, 29.8%, 34.2%, 38.8% { opacity: 1; }
  27.5%, 32%, 36.5%, 41%, 100% { opacity: 0; }
}
@keyframes cursorBlink {
  0%, 40.5% { opacity: 0; }
  41%, 43%, 45% { opacity: 1; }
  42%, 44%, 46.5%, 100% { opacity: 0; }
}
@keyframes facePop {
  0%, 48% { opacity: 0; transform: scale(0.25); }
  52% { opacity: 1; transform: scale(1.06); }
  55%, 94% { opacity: 1; transform: scale(1); }
  97.5%, 100% { opacity: 0; transform: scale(0.25); }
}
@keyframes bgL0 {
  0%, 10% { fill: ${palette.squares[0]}; opacity: 0.55; }
  18%, 92% { fill: ${palette.squares[0]}; opacity: 0.32; }
  96%, 100% { opacity: 0.12; }
}
@keyframes bgL1 {
  0%, 9% { fill: ${palette.squares[1]}; opacity: 0.85; }
  18%, 92% { fill: ${palette.squares[0]}; opacity: 0.32; }
  96%, 100% { opacity: 0.12; }
}
@keyframes bgL2 {
  0%, 9% { fill: ${palette.squares[2]}; opacity: 0.9; }
  18%, 92% { fill: ${palette.squares[0]}; opacity: 0.32; }
  96%, 100% { opacity: 0.12; }
}
@keyframes bgL3 {
  0%, 9% { fill: ${palette.squares[3]}; opacity: 0.95; }
  18%, 92% { fill: ${palette.squares[0]}; opacity: 0.32; }
  96%, 100% { opacity: 0.12; }
}
@keyframes nameSweep {
  0% { fill: ${palette.squares[1]}; opacity: 0.35; transform: scale(0.7); }
  8% { fill: ${palette.squares[4]}; opacity: 1; transform: scale(1.08); }
  12%, 22% { fill: ${palette.squares[4]}; opacity: 1; transform: scale(1); }
  26% { fill: ${theme === 'dark' ? '#FFFFFF' : '#DBEAFE'}; opacity: 1; transform: scale(1.06); }
  31%, 92% { fill: ${palette.squares[4]}; opacity: 1; transform: scale(1); }
  97%, 100% { opacity: 0; transform: scale(0.3); }
}
@keyframes metaPop {
  0% { opacity: 0; transform: translateY(6px); }
  8%, 92% { opacity: 1; transform: translateY(0); }
  97%, 100% { opacity: 0; transform: translateY(6px); }
}
@media (prefers-reduced-motion: reduce) {
  .wave-a, .wave-b, .code-base, .hands-a, .hands-b, .code-cursor,
  ${Array.from({ length: TYPING_BUCKETS }, (_, k) => `.t-b${k}`).join(', ')} {
    opacity: 0 !important;
  }
  .face-sq {
    opacity: 1 !important;
    transform: scale(1) !important;
  }
}`;

  const body = `  ${cardBaseRect(W, H, palette)}
  <g>${backdropRects.join('')}</g>
  <g class="wave-a">${renderGridRects(frameA)}</g>
  <g class="wave-b">${renderGridRects(frameB)}</g>
  <g class="code-base">${codeBaseRects}</g>
  <g>${typedRects}${cursorRect}</g>
  <g class="hands-a">${handsARects}</g>
  <g class="hands-b">${handsBRects}</g>
  <g>${faceRects.join('')}</g>
  <g>${nameSquares.join('')}</g>
  ${roleEls}
  <g class="meta-fade">
    <rect x="430" y="${locY - 12}" width="11" height="11" rx="2" fill="${palette.squares[3]}"/>
    <rect x="433.5" y="${locY - 8.5}" width="4" height="4" rx="1" fill="${palette.card}"/>
    <text x="450" y="${locY - 2}" font-family="'JetBrains Mono', monospace" font-size="14" fill="${palette.secondary}">${esc(locText)}</text>
  </g>`;

  return wrapSvg({
    width: W,
    height: H,
    label: `${config.shortName} — ${config.role} (${config.location})`,
    fontText: `${roleLines.join('')}${locText}`,
    css,
    body,
  });
}

/**
 * 2. About Card (1280 x 352) — bio + git log --graph
 */
export async function renderAboutCard(config, theme) {
  const W = 1280;
  const H = 352;
  const palette = config.colors[theme];
  const commits = config.about.slice(0, 4);
  const bioText =
    config.bio ||
    `${config.shortName} — ${config.role} (${config.location})`;

  const startY = 136;
  const rowGap = 54;
  const branchX = 56;
  const lineLen = (commits.length - 1) * rowGap;

  let fontText = `ABOUT // git log --graph --oneline (HEAD -> main) ${bioText}`;
  const rowsXml = commits
    .map((c, idx) => {
      const y = startY + idx * rowGap;
      const hash = shortHash(`${c.message}|${c.date}`);
      const isHead = idx === 0;
      const delay = (0.2 + idx * 0.28).toFixed(2);
      const headText = isHead ? '(HEAD -> main) ' : '';
      fontText += `${hash}${headText}${c.message}${c.date}`;

      const msgX = isHead ? 286 : 156;
      const msgLines = wrapText(c.message, isHead ? 88 : 100, 1);

      return `<g class="commit-row" style="animation-delay:${delay}s">
    ${isHead ? `<rect x="${branchX - 10}" y="${y - 10}" width="20" height="20" rx="4" fill="none" stroke="${palette.squares[4]}" stroke-width="2"/>` : ''}
    <rect x="${branchX - 6}" y="${y - 6}" width="12" height="12" rx="3" fill="${isHead ? palette.squares[4] : palette.squares[3]}"/>
    <text x="84" y="${y + 5}" font-family="'JetBrains Mono', monospace" font-size="14.5" font-weight="700" fill="${palette.squares[4]}">${hash}</text>
    ${isHead ? `<text x="156" y="${y + 5}" font-family="'JetBrains Mono', monospace" font-size="14" font-weight="700" fill="${palette.squares[3]}">(HEAD -&gt; main)</text>` : ''}
    <text x="${msgX}" y="${y + 5}" font-family="'JetBrains Mono', monospace" font-size="15" fill="${palette.text}">${esc(msgLines[0])}</text>
    <text x="1236" y="${y + 5}" text-anchor="end" font-family="'JetBrains Mono', monospace" font-size="13.5" fill="${palette.secondary}">${esc(c.date)}</text>
  </g>`;
    })
    .join('\n  ');

  const css = `
.bio-row {
  opacity: 1;
  animation: bioIn 12s ease-out infinite both;
}
.branch-line {
  stroke-dasharray: ${lineLen};
  stroke-dashoffset: 0;
  animation: drawBranch 12s ease-out infinite both;
}
.commit-row {
  opacity: 1;
  transform: translateX(0);
  animation: rowIn 12s cubic-bezier(0.22, 1, 0.36, 1) infinite both;
}
@keyframes bioIn {
  0% { opacity: 0; transform: translateY(-4px); }
  7%, 82% { opacity: 1; transform: translateY(0); }
  88%, 100% { opacity: 0; transform: translateY(-4px); }
}
@keyframes drawBranch {
  0% { stroke-dashoffset: ${lineLen}; }
  14%, 82% { stroke-dashoffset: 0; }
  88%, 100% { stroke-dashoffset: ${lineLen}; }
}
@keyframes rowIn {
  0% { opacity: 0; transform: translateX(-10px); }
  8%, 82% { opacity: 1; transform: translateX(0); }
  88%, 100% { opacity: 0; transform: translateX(-10px); }
}`;

  const body = `  ${cardBaseRect(W, H, palette)}
  <rect x="36" y="28" width="12" height="12" rx="3" fill="${palette.squares[4]}"/>
  <text x="58" y="39" font-family="'JetBrains Mono', monospace" font-size="14" font-weight="700" fill="${palette.secondary}">ABOUT // git log --graph --oneline</text>
  <line x1="36" y1="54" x2="1244" y2="54" stroke="${palette.border}"/>
  <g class="bio-row">
    <rect x="44" y="68" width="1196" height="36" rx="8" fill="${palette.squares[0]}" fill-opacity="0.55" stroke="${palette.border}"/>
    <rect x="56" y="81" width="10" height="10" rx="2" fill="${palette.squares[4]}"/>
    <text x="76" y="91" font-family="'JetBrains Mono', monospace" font-size="14" font-weight="700" fill="${palette.text}">${esc(bioText)}</text>
  </g>
  <line class="branch-line" x1="${branchX}" y1="${startY}" x2="${branchX}" y2="${startY + lineLen}" stroke="${palette.squares[2]}" stroke-width="3" stroke-linecap="round"/>
  ${rowsXml}`;

  return wrapSvg({
    width: W,
    height: H,
    label: `About — ${bioText}`,
    fontText,
    css,
    body,
  });
}

/**
 * 3. Stack Card (1280 x 320) — 8 square tiles per row, flipping in
 */
export async function renderStackCard(config, theme) {
  const W = 1280;
  const H = 324;
  const palette = config.colors[theme];
  const tools = config.stack.slice(0, 16);

  const cols = 8;
  const tileW = 136;
  const tileH = 104;
  const gap = 14;
  const startX = 47;
  const startY = 74;

  let fontText = `TECH STACK // ${tools.length} tools`;
  const tilesXml = tools
    .map((tool, idx) => {
      const r = Math.floor(idx / cols);
      const c = idx % cols;
      const x = startX + c * (tileW + gap);
      const y = startY + r * (tileH + gap);
      const delay = (idx * 0.065).toFixed(3);
      fontText += tool.name;

      const iconSvg = renderIconSvg(tool.slug, {
        x: x + tileW / 2 - 17,
        y: y + 20,
        size: 34,
        color: palette.squares[4],
      });

      return `<g class="tile" style="animation-delay:${delay}s">
    <rect x="${x}" y="${y}" width="${tileW}" height="${tileH}" rx="10" fill="${palette.squares[0]}" fill-opacity="0.55" stroke="${palette.border}"/>
    ${iconSvg}
    <text x="${x + tileW / 2}" y="${y + 82}" text-anchor="middle" font-family="'JetBrains Mono', monospace" font-size="12.5" font-weight="700" fill="${palette.text}">${esc(tool.name)}</text>
  </g>`;
    })
    .join('\n  ');

  const css = `
.tile {
  opacity: 1;
  transform: perspective(600px) rotateY(0deg) scale(1);
  transform-box: fill-box;
  transform-origin: center;
  animation: flipIn 12s cubic-bezier(0.22, 1, 0.36, 1) infinite both;
}
@keyframes flipIn {
  0% { opacity: 0; transform: perspective(600px) rotateY(90deg) scale(0.85); }
  8%, 82% { opacity: 1; transform: perspective(600px) rotateY(0deg) scale(1); }
  88%, 100% { opacity: 0; transform: perspective(600px) rotateY(-90deg) scale(0.85); }
}`;

  const body = `  ${cardBaseRect(W, H, palette)}
  <rect x="36" y="28" width="12" height="12" rx="3" fill="${palette.squares[4]}"/>
  <text x="58" y="39" font-family="'JetBrains Mono', monospace" font-size="14" font-weight="700" fill="${palette.secondary}">TECH STACK // ${tools.length} tools</text>
  <line x1="36" y1="54" x2="1244" y2="54" stroke="${palette.border}"/>
  ${tilesXml}`;

  return wrapSvg({
    width: W,
    height: H,
    label: `Tech stack: ${tools.map((t) => t.name).join(', ')}`,
    fontText,
    css,
    body,
  });
}

/**
 * 4. Stats Card (630 x 340) — Log-scale towers of stacked blocks dropping in
 */
export async function renderStatsCard(config, data, theme) {
  const W = 630;
  const H = 340;
  const palette = config.colors[theme];

  const metrics = [
    { label: 'Commits', value: data.commits },
    { label: 'PRs', value: data.pullRequests },
    { label: 'Issues', value: data.issues },
    { label: 'Stars', value: data.stars },
    { label: 'Repos', value: data.repos },
  ];

  const maxVal = Math.max(10, ...metrics.map((m) => m.value));
  const maxLog = Math.log10(maxVal + 1);
  const maxBlocks = 8;
  const baseLineY = 278;
  const blockW = 54;
  const blockH = 17;
  const blockGap = 5;
  const colPositions = [85, 200, 315, 430, 545];

  let fontText = 'GITHUB STATS Sample data ';
  const towersXml = metrics
    .map((m, colIdx) => {
      const cx = colPositions[colIdx];
      const bx = cx - blockW / 2;
      const count =
        m.value <= 0
          ? 0
          : Math.max(1, Math.min(maxBlocks, Math.round((Math.log10(m.value + 1) / maxLog) * maxBlocks)));

      const valText = formatNumber(m.value);
      fontText += `${m.label}${valText}`;

      const blocks = [];
      for (let b = 0; b < count; b += 1) {
        const y = baseLineY - (b + 1) * (blockH + blockGap);
        const shadeIdx = Math.min(4, 1 + Math.floor((b / Math.max(1, maxBlocks - 1)) * 3.9));
        const delay = (colIdx * 0.14 + b * 0.055).toFixed(3);
        blocks.push(
          `<rect class="drop-block" style="animation-delay:${delay}s" x="${bx}" y="${y}" width="${blockW}" height="${blockH}" rx="3.5" fill="${palette.squares[shadeIdx]}"/>`
        );
      }

      const topY = baseLineY - count * (blockH + blockGap) - 10;
      const numDelay = (colIdx * 0.14 + count * 0.055 + 0.08).toFixed(3);

      return `<g>
    ${blocks.join('\n    ')}
    <text class="num-pop" style="animation-delay:${numDelay}s" x="${cx}" y="${topY}" text-anchor="middle" font-family="'JetBrains Mono', monospace" font-size="16" font-weight="700" fill="${palette.text}">${valText}</text>
    <text x="${cx}" y="${baseLineY + 24}" text-anchor="middle" font-family="'JetBrains Mono', monospace" font-size="13" fill="${palette.secondary}">${esc(m.label)}</text>
  </g>`;
    })
    .join('\n  ');

  const css = `
.drop-block {
  opacity: 1;
  transform: translateY(0);
  animation: blockDrop 11s cubic-bezier(0.22, 1, 0.36, 1) infinite both;
}
.num-pop {
  opacity: 1;
  transform: translateY(0);
  animation: numReveal 11s ease-out infinite both;
}
@keyframes blockDrop {
  0% { opacity: 0; transform: translateY(-28px); }
  8%, 82% { opacity: 1; transform: translateY(0); }
  88%, 100% { opacity: 0; transform: translateY(10px); }
}
@keyframes numReveal {
  0% { opacity: 0; transform: translateY(-8px); }
  8%, 82% { opacity: 1; transform: translateY(0); }
  88%, 100% { opacity: 0; transform: translateY(-8px); }
}`;

  const body = `  ${cardBaseRect(W, H, palette)}
  <rect x="28" y="26" width="12" height="12" rx="3" fill="${palette.squares[4]}"/>
  <text x="48" y="37" font-family="'JetBrains Mono', monospace" font-size="14" font-weight="700" fill="${palette.secondary}">GITHUB STATS</text>
  ${sampleBadge(W - 24, 21, palette, data.isSample)}
  <line x1="28" y1="54" x2="${W - 28}" y2="54" stroke="${palette.border}"/>
  <line x1="36" y1="${baseLineY}" x2="${W - 36}" y2="${baseLineY}" stroke="${palette.border}"/>
  ${towersXml}`;

  return wrapSvg({
    width: W,
    height: H,
    label: `GitHub Stats — Commits: ${data.commits}, PRs: ${data.pullRequests}, Issues: ${data.issues}, Stars: ${data.stars}, Repos: ${data.repos}`,
    fontText,
    css,
    body,
  });
}

/**
 * 5. Languages Card (630 x 340) — 10x10 grid (1% per square) + legend
 */
export async function renderLanguagesCard(config, data, theme) {
  const W = 630;
  const H = 340;
  const palette = config.colors[theme];
  const colorSet = theme === 'light' ? LANGUAGE_COLORS : LANGUAGE_COLORS_DARK;

  const rawLangs = (data.languages || []).slice(0, 5);
  const totalPct = rawLangs.reduce((s, l) => s + l.percent, 0);
  const items = rawLangs.map((l, idx) => ({
    name: l.name,
    percent: l.percent,
    color: colorSet[idx % colorSet.length],
  }));

  if (totalPct < 99.5 && rawLangs.length > 0) {
    items.push({
      name: 'Other',
      percent: Number((100 - totalPct).toFixed(1)),
      color: palette.squares[1],
    });
  }

  // Normalize to exactly 100 integer squares via largest remainder method
  const sumItems = items.reduce((s, i) => s + i.percent, 0) || 1;
  const exact = items.map((i) => (i.percent / sumItems) * 100);
  const counts = exact.map((v) => Math.floor(v));
  let remainder = 100 - counts.reduce((s, c) => s + c, 0);
  const order = exact
    .map((v, idx) => ({ idx, frac: v - Math.floor(v) }))
    .sort((a, b) => b.frac - a.frac);
  for (let i = 0; i < remainder; i += 1) {
    counts[order[i % order.length].idx] += 1;
  }

  const cells = [];
  items.forEach((item, idx) => {
    for (let k = 0; k < counts[idx]; k += 1) {
      cells.push(item.color);
    }
  });
  while (cells.length < 100) cells.push(palette.squares[0]);

  const gridX = 32;
  const gridY = 82;
  const pitch = 22;
  const sq = 18;

  const gridXml = cells
    .slice(0, 100)
    .map((fill, idx) => {
      const r = Math.floor(idx / 10);
      const c = idx % 10;
      const x = gridX + c * pitch;
      const y = gridY + r * pitch;
      const delay = (idx * 0.015).toFixed(3);
      return `<rect class="lang-sq" style="animation-delay:${delay}s" x="${x}" y="${y}" width="${sq}" height="${sq}" rx="3.5" fill="${fill}"/>`;
    })
    .join('\n  ');

  let fontText = 'LANGUAGES // 1% per square Sample data ';
  const legendX = 286;
  const legendStartY = 98;
  const legendXml = items
    .map((item, idx) => {
      const y = legendStartY + idx * 36;
      const pctStr = `${counts[idx]}%`;
      fontText += `${item.name}${pctStr}`;
      const delay = (0.3 + idx * 0.12).toFixed(2);
      return `<g class="leg-row" style="animation-delay:${delay}s">
    <rect x="${legendX}" y="${y - 12}" width="15" height="15" rx="3.5" fill="${item.color}"/>
    <text x="${legendX + 26}" y="${y}" font-family="'JetBrains Mono', monospace" font-size="14.5" font-weight="700" fill="${palette.text}">${esc(item.name)}</text>
    <text x="${W - 34}" y="${y}" text-anchor="end" font-family="'JetBrains Mono', monospace" font-size="14" fill="${palette.secondary}">${pctStr}</text>
  </g>`;
    })
    .join('\n  ');

  const css = `
.lang-sq {
  opacity: 1;
  transform: scale(1);
  transform-box: fill-box;
  transform-origin: center;
  animation: cellPop 11s cubic-bezier(0.22, 1, 0.36, 1) infinite both;
}
.leg-row {
  opacity: 1;
  animation: legPop 11s ease-out infinite both;
}
@keyframes cellPop {
  0% { opacity: 0; transform: scale(0.2); }
  7%, 82% { opacity: 1; transform: scale(1); }
  88%, 100% { opacity: 0; transform: scale(0.2); }
}
@keyframes legPop {
  0% { opacity: 0; transform: translateX(8px); }
  8%, 82% { opacity: 1; transform: translateX(0); }
  88%, 100% { opacity: 0; transform: translateX(8px); }
}`;

  const body = `  ${cardBaseRect(W, H, palette)}
  <rect x="28" y="26" width="12" height="12" rx="3" fill="${palette.squares[4]}"/>
  <text x="48" y="37" font-family="'JetBrains Mono', monospace" font-size="14" font-weight="700" fill="${palette.secondary}">LANGUAGES // 1% per square</text>
  ${sampleBadge(W - 24, 21, palette, data.isSample)}
  <line x1="28" y1="54" x2="${W - 28}" y2="54" stroke="${palette.border}"/>
  ${gridXml}
  ${legendXml}`;

  return wrapSvg({
    width: W,
    height: H,
    label: `Top languages: ${items.map((i, idx) => `${i.name} ${counts[idx]}%`).join(', ')}`,
    fontText,
    css,
    body,
  });
}

/**
 * 6. Streak Card (1280 x 310) — Full year graph + longest streak animation + stats
 */
export async function renderStreakCard(config, data, theme) {
  const W = 1280;
  const H = 310;
  const palette = config.colors[theme];

  const weeks = (data.calendarWeeks || []).slice(-53);
  const allCounts = weeks.flatMap((w) => w.contributionDays.map((d) => d.contributionCount));
  const maxDay = Math.max(1, ...allCounts);

  const lStart = data.longestStreak?.start;
  const lEnd = data.longestStreak?.end;

  const graphX = 36;
  const graphY = 92;
  const pitch = 15.6;
  const sq = 12;

  // Track longest streak order for sequential lighting
  const streakDays = [];
  weeks.forEach((w, wi) => {
    w.contributionDays.forEach((d, di) => {
      if (lStart && lEnd && d.date >= lStart && d.date <= lEnd && d.contributionCount > 0) {
        streakDays.push(`${wi}-${di}`);
      }
    });
  });
  const streakIndexMap = new Map(streakDays.map((key, idx) => [key, idx]));

  const graphXml = [];
  weeks.forEach((w, wi) => {
    w.contributionDays.forEach((d, di) => {
      const x = (graphX + wi * pitch).toFixed(1);
      const y = (graphY + di * pitch).toFixed(1);
      const ratio = d.contributionCount / maxDay;
      const level =
        d.contributionCount === 0
          ? 0
          : ratio < 0.25
          ? 1
          : ratio < 0.5
          ? 2
          : ratio < 0.75
          ? 3
          : 4;

      const baseDelay = (wi * 0.02 + di * 0.008).toFixed(3);
      const streakOrder = streakIndexMap.get(`${wi}-${di}`);

      graphXml.push(
        `<rect class="cal-sq" style="animation-delay:${baseDelay}s" x="${x}" y="${y}" width="${sq}" height="${sq}" rx="2.5" fill="${palette.squares[level]}"/>`
      );

      if (streakOrder !== undefined) {
        const sDelay = (1.35 + streakOrder * 0.045).toFixed(3);
        graphXml.push(
          `<rect class="streak-sq" style="animation-delay:${sDelay}s" x="${x}" y="${y}" width="${sq}" height="${sq}" rx="2.5" fill="${palette.squares[4]}" stroke="${palette.text}" stroke-width="1.3"/>`
        );
      }
    });
  });

  // Right panel: 3 summary tiles
  const panelX = 892;
  const panelW = 352;
  const tiles = [
    {
      title: 'TOTAL CONTRIBUTIONS',
      value: formatNumber(data.totalContributions),
      sub: 'Last 12 months',
      highlight: false,
    },
    {
      title: 'CURRENT STREAK',
      value: `${data.currentStreak?.count ?? 0} days`,
      sub:
        data.currentStreak?.start && data.currentStreak?.end
          ? `${formatDateShort(data.currentStreak.start)} - ${formatDateShort(data.currentStreak.end)}`
          : 'No active streak',
      highlight: false,
    },
    {
      title: 'LONGEST STREAK',
      value: `${data.longestStreak?.count ?? 0} days`,
      sub:
        data.longestStreak?.start && data.longestStreak?.end
          ? `${formatDateShort(data.longestStreak.start)} - ${formatDateShort(data.longestStreak.end)}`
          : 'N/A',
      highlight: true,
    },
  ];

  let fontText = 'CONTRIBUTIONS & STREAK Less More Longest streak highlighted Sample data ';
  const tilesXml = tiles
    .map((t, idx) => {
      const y = 74 + idx * 72;
      fontText += `${t.title}${t.value}${t.sub}`;
      const delay = (0.35 + idx * 0.16).toFixed(2);
      return `<g class="stat-tile" style="animation-delay:${delay}s">
    <rect x="${panelX}" y="${y}" width="${panelW}" height="60" rx="10" fill="${palette.squares[0]}" fill-opacity="${t.highlight ? '0.85' : '0.48'}" stroke="${t.highlight ? palette.squares[4] : palette.border}"/>
    <text x="${panelX + 16}" y="${y + 23}" font-family="'JetBrains Mono', monospace" font-size="11" font-weight="700" fill="${palette.secondary}">${esc(t.title)}</text>
    <text x="${panelX + 16}" y="${y + 45}" font-family="'JetBrains Mono', monospace" font-size="18" font-weight="700" fill="${t.highlight ? palette.squares[4] : palette.text}">${esc(t.value)}</text>
    <text x="${panelX + panelW - 14}" y="${y + 44}" text-anchor="end" font-family="'JetBrains Mono', monospace" font-size="11" fill="${palette.secondary}">${esc(t.sub)}</text>
  </g>`;
    })
    .join('\n  ');

  // Legend below graph
  const legendY = 238;
  const legendSquares = palette.squares
    .map(
      (col, idx) =>
        `<rect x="${80 + idx * 17}" y="${legendY - 10}" width="12" height="12" rx="2.5" fill="${col}"/>`
    )
    .join('');

  const css = `
.cal-sq {
  opacity: 1;
  transform: scale(1);
  transform-box: fill-box;
  transform-origin: center;
  animation: calPop 13s cubic-bezier(0.22, 1, 0.36, 1) infinite both;
}
.streak-sq {
  opacity: 1;
  transform: scale(1);
  transform-box: fill-box;
  transform-origin: center;
  animation: streakLight 13s cubic-bezier(0.22, 1, 0.36, 1) infinite both;
}
.stat-tile {
  opacity: 1;
  animation: tileIn 13s ease-out infinite both;
}
@keyframes calPop {
  0% { opacity: 0; transform: scale(0.3); }
  7%, 84% { opacity: 1; transform: scale(1); }
  90%, 100% { opacity: 0; transform: scale(0.3); }
}
@keyframes streakLight {
  0% { opacity: 0; transform: scale(0.4); }
  5% { opacity: 1; transform: scale(1.22); }
  8%, 84% { opacity: 1; transform: scale(1); }
  90%, 100% { opacity: 0; transform: scale(0.4); }
}
@keyframes tileIn {
  0% { opacity: 0; transform: translateX(12px); }
  8%, 84% { opacity: 1; transform: translateX(0); }
  90%, 100% { opacity: 0; transform: translateX(12px); }
}`;

  const body = `  ${cardBaseRect(W, H, palette)}
  <rect x="36" y="26" width="12" height="12" rx="3" fill="${palette.squares[4]}"/>
  <text x="58" y="37" font-family="'JetBrains Mono', monospace" font-size="14" font-weight="700" fill="${palette.secondary}">CONTRIBUTIONS &amp; STREAK</text>
  ${sampleBadge(W - 36, 21, palette, data.isSample)}
  <line x1="36" y1="54" x2="${W - 36}" y2="54" stroke="${palette.border}"/>
  ${graphXml.join('')}
  <text x="36" y="${legendY}" font-family="'JetBrains Mono', monospace" font-size="11.5" fill="${palette.secondary}">Less</text>
  ${legendSquares}
  <text x="172" y="${legendY}" font-family="'JetBrains Mono', monospace" font-size="11.5" fill="${palette.secondary}">More</text>
  <rect x="234" y="${legendY - 10}" width="12" height="12" rx="2.5" fill="${palette.squares[4]}" stroke="${palette.text}" stroke-width="1.3"/>
  <text x="254" y="${legendY}" font-family="'JetBrains Mono', monospace" font-size="11.5" fill="${palette.secondary}">Longest streak highlighted</text>
  ${tilesXml}`;

  return wrapSvg({
    width: W,
    height: H,
    label: `Contribution streak: ${data.totalContributions} contributions, longest streak ${data.longestStreak?.count ?? 0} days`,
    fontText,
    css,
    body,
  });
}

function buildBatchKeyframes(batchCount) {
  const step = 100 / batchCount;
  const rules = [];
  for (let b = 0; b < batchCount; b += 1) {
    const start = b * step;
    const enter = start + step * 0.08;
    const hold = start + step * 0.86;
    const exit = start + step * 0.94;
    if (b === 0) {
      rules.push(`@keyframes batch0 {
  0% { opacity: 0; transform: translateY(6px); }
  ${enter.toFixed(2)}% { opacity: 1; transform: translateY(0); }
  ${hold.toFixed(2)}% { opacity: 1; transform: translateY(0); }
  ${exit.toFixed(2)}%, 100% { opacity: 0; transform: translateY(-6px); }
}`);
    } else {
      rules.push(`@keyframes batch${b} {
  0%, ${start.toFixed(2)}% { opacity: 0; transform: translateY(6px); }
  ${enter.toFixed(2)}% { opacity: 1; transform: translateY(0); }
  ${hold.toFixed(2)}% { opacity: 1; transform: translateY(0); }
  ${exit.toFixed(2)}%, 100% { opacity: 0; transform: translateY(-6px); }
}`);
    }
  }
  return rules.join('\n');
}

/**
 * 7a. Projects Heading Card (1280 x 84) — synchronized tier indicator
 */
export async function renderProjectsHeadingCard(config, batches, theme) {
  const W = 1280;
  const H = 84;
  const palette = config.colors[theme];
  const totalProjects = batches.reduce((s, b) => s + b.length, 0);
  const totalDur = batches.length * 6;
  const title = `ALL PROJECTS // ${totalProjects} repos · top-level to low-level`;

  let fontText = title;
  const tierLabels = batches.map((batch, b) => {
    const tier = batch[0]?.tier || `BATCH ${b + 1}`;
    const label = `${String(b + 1).padStart(2, '0')}/${String(batches.length).padStart(2, '0')} · ${tier}`;
    fontText += label;
    return `<g class="tier-item batch-${b}">
      <rect x="650" y="25" width="330" height="34" rx="8" fill="${palette.squares[0]}" stroke="${palette.border}"/>
      <text x="815" y="47" text-anchor="middle" font-family="'JetBrains Mono', monospace" font-size="12.5" font-weight="700" fill="${palette.squares[4]}">${esc(label)}</text>
    </g>`;
  });

  const mosaic = [];
  for (let i = 0; i < 14; i += 1) {
    const shade = (i % 4) + 1;
    const x = 1004 + i * 17;
    const delay = (i * 0.04).toFixed(2);
    mosaic.push(
      `<rect class="mos-sq" style="animation-delay:${delay}s" x="${x}" y="35" width="12" height="12" rx="2.5" fill="${palette.squares[shade]}"/>`
    );
  }

  const batchRules = buildBatchKeyframes(batches.length);
  const batchClasses = batches
    .map(
      (_, b) => `.batch-${b} { opacity: ${b === 0 ? 1 : 0}; animation: batch${b} ${totalDur}s ease-in-out infinite; }`
    )
    .join('\n');

  const css = `
.mos-sq {
  opacity: 1;
  transform: scale(1);
  transform-box: fill-box;
  transform-origin: center;
  animation: mosPop 6s ease-out infinite both;
}
${batchClasses}
${batchRules}
@keyframes mosPop {
  0% { opacity: 0; transform: scale(0.3); }
  14%, 84% { opacity: 1; transform: scale(1); }
  92%, 100% { opacity: 0; transform: scale(0.3); }
}
@media (prefers-reduced-motion: reduce) {
  .batch-0 { opacity: 1 !important; }
  ${batches.slice(1).map((_, i) => `.batch-${i + 1}`).join(', ')} { opacity: 0 !important; }
}`;

  const body = `  ${cardBaseRect(W, H, palette)}
  <rect x="36" y="34" width="14" height="14" rx="3" fill="${palette.squares[4]}"/>
  <text x="62" y="47" font-family="'JetBrains Mono', monospace" font-size="16" font-weight="700" fill="${palette.text}">${esc(title)}</text>
  ${tierLabels.join('\n  ')}
  ${mosaic.join('')}`;

  return wrapSvg({
    width: W,
    height: H,
    label: title,
    fontText,
    css,
    body,
  });
}

/**
 * 7b. Individual Synchronized Multi-Repo Project Card (630 x 220)
 * Simultaneously switches across batches from top-level to low-level every 6s.
 */
export async function renderProjectCard(config, slotProjects, slotIndex, theme) {
  const W = 630;
  const H = 220;
  const palette = config.colors[theme];
  const batchCount = slotProjects.length;
  const totalDur = batchCount * 6;

  let fontText = '';

  // Corner 5x3 square mosaic accent (runs in sync with 6s per batch)
  const mosaic = [];
  for (let r = 0; r < 3; r += 1) {
    for (let c = 0; c < 5; c += 1) {
      const active = (r + c + slotIndex) % 2 === 0;
      const shade = active ? ((r + c) % 3) + 2 : 0;
      const x = 516 + c * 16;
      const y = 26 + r * 16;
      const delay = (slotIndex * 0.08 + (r + c) * 0.04).toFixed(2);
      mosaic.push(
        `<rect class="p-sq" style="animation-delay:${delay}s" x="${x}" y="${y}" width="12" height="12" rx="2.5" fill="${palette.squares[shade]}" opacity="${active ? '0.95' : '0.35'}"/>`
      );
    }
  }

  const layersXml = slotProjects
    .map((project, b) => {
      const descLines = wrapText(
        project.description || `${project.language} project in DDharm007.`,
        58,
        2
      );
      const tags = (project.tags || []).slice(0, 3);
      const shortTier = (project.tier || '').split('·')[0].trim() || `TIER ${b + 1}`;
      const displayName =
        project.name.length > 24 ? `${project.name.slice(0, 23)}…` : project.name;
      fontText += `${displayName}${descLines.join('')}${project.language}${tags.join('')}${shortTier}`;

      let tagX = 204;
      const tagsXml = tags
        .map((tag) => {
          const w = Math.max(54, tag.length * 7.8 + 18);
          const x = tagX;
          tagX += w + 8;
          return `<g>
      <rect x="${x}" y="162" width="${w}" height="26" rx="6" fill="${palette.squares[0]}" stroke="${palette.border}"/>
      <text x="${x + w / 2}" y="179" text-anchor="middle" font-family="'JetBrains Mono', monospace" font-size="11.5" fill="${palette.secondary}">${esc(tag)}</text>
    </g>`;
        })
        .join('\n    ');

      return `<g class="batch-${b}">
    <rect x="28" y="31" width="14" height="14" rx="3" fill="${palette.squares[4]}"/>
    <text x="52" y="44" font-family="'JetBrains Mono', monospace" font-size="20" font-weight="700" fill="${palette.text}">${esc(displayName)}</text>
    <rect x="410" y="26" width="92" height="22" rx="5" fill="${palette.squares[0]}" stroke="${palette.border}"/>
    <text x="456" y="41" text-anchor="middle" font-family="'JetBrains Mono', monospace" font-size="10.5" font-weight="700" fill="${palette.squares[4]}">${esc(shortTier)}</text>
    ${descLines
      .map(
        (line, li) =>
          `<text x="28" y="${88 + li * 24}" font-family="'JetBrains Mono', monospace" font-size="13.5" fill="${palette.secondary}">${esc(line)}</text>`
      )
      .join('\n    ')}
    <rect x="28" y="168" width="12" height="12" rx="3" fill="${palette.squares[3]}"/>
    <text x="48" y="179" font-family="'JetBrains Mono', monospace" font-size="13" font-weight="700" fill="${palette.text}">${esc(project.language)}</text>
    ${tagsXml}
  </g>`;
    })
    .join('\n  ');

  const batchRules = buildBatchKeyframes(batchCount);
  const batchClasses = slotProjects
    .map(
      (_, b) => `.batch-${b} { opacity: ${b === 0 ? 1 : 0}; animation: batch${b} ${totalDur}s ease-in-out infinite; }`
    )
    .join('\n');

  const css = `
.p-sq {
  opacity: 1;
  transform: scale(1);
  transform-box: fill-box;
  transform-origin: center;
  animation: pPop 6s cubic-bezier(0.22, 1, 0.36, 1) infinite both;
}
${batchClasses}
${batchRules}
@keyframes pPop {
  0% { opacity: 0; transform: scale(0.25); }
  12%, 86% { opacity: 1; transform: scale(1); }
  94%, 100% { opacity: 0; transform: scale(0.25); }
}
@media (prefers-reduced-motion: reduce) {
  .batch-0 { opacity: 1 !important; }
  ${slotProjects.slice(1).map((_, i) => `.batch-${i + 1}`).join(', ')} { opacity: 0 !important; }
}`;

  const body = `  ${cardBaseRect(W, H, palette)}
  <g>${mosaic.join('')}</g>
  ${layersXml}`;

  return wrapSvg({
    width: W,
    height: H,
    label: `Repositories: ${slotProjects.map((p) => p.name).join(' / ')}`,
    fontText,
    css,
    body,
  });
}

/**
 * 8. Link Button Card (300 x 84)
 */
export async function renderLinkCard(config, link, index, theme) {
  const W = 300;
  const H = 84;
  const palette = config.colors[theme];

  const fontText = `${link.label}${link.handle}`;
  const iconSvg = renderIconSvg(link.slug, {
    x: 24,
    y: 26,
    size: 32,
    color: palette.squares[4],
  });

  const squares = [];
  for (let i = 0; i < 4; i += 1) {
    const shade = i + 1;
    const x = 264 - (i % 2) * 14;
    const y = 26 + Math.floor(i / 2) * 14;
    const delay = (index * 0.08 + i * 0.06).toFixed(2);
    squares.push(
      `<rect class="l-sq" style="animation-delay:${delay}s" x="${x}" y="${y}" width="10" height="10" rx="2" fill="${palette.squares[shade]}"/>`
    );
  }

  const css = `
.l-sq {
  opacity: 1;
  transform: scale(1);
  transform-box: fill-box;
  transform-origin: center;
  animation: lPop 10s cubic-bezier(0.22, 1, 0.36, 1) infinite both;
}
.l-text {
  opacity: 1;
  animation: lFade 10s ease-out infinite both;
  animation-delay: ${(index * 0.08).toFixed(2)}s;
}
@keyframes lPop {
  0% { opacity: 0; transform: scale(0.25); }
  10%, 82% { opacity: 1; transform: scale(1); }
  88%, 100% { opacity: 0; transform: scale(0.25); }
}
@keyframes lFade {
  0% { opacity: 0; transform: translateX(-6px); }
  10%, 82% { opacity: 1; transform: translateX(0); }
  88%, 100% { opacity: 0; transform: translateX(-6px); }
}`;

  const body = `  ${cardBaseRect(W, H, palette)}
  <g class="l-text">
    ${iconSvg}
    <text x="72" y="38" font-family="'JetBrains Mono', monospace" font-size="15.5" font-weight="700" fill="${palette.text}">${esc(link.label)}</text>
    <text x="72" y="59" font-family="'JetBrains Mono', monospace" font-size="12" fill="${palette.secondary}">${esc(link.handle)}</text>
  </g>
  ${squares.join('')}`;

  return wrapSvg({
    width: W,
    height: H,
    label: `${link.label}: ${link.handle}`,
    fontText,
    css,
    body,
  });
}

/**
 * 9. Footer Card (1280 x 140) — git push origin main + square bar + Everything up-to-date
 */
export async function renderFooterCard(config, theme) {
  const W = 1280;
  const H = 140;
  const palette = config.colors[theme];

  const cmdText = '$ git push origin main';
  const doneText = 'Everything up-to-date';
  const totalBars = 40;
  const barX = 38;
  const barY = 64;
  const pitch = 30.2;
  const sqW = 24;
  const sqH = 14;

  const barsXml = [];
  for (let i = 0; i < totalBars; i += 1) {
    const x = (barX + i * pitch).toFixed(1);
    const shade = Math.min(4, 1 + Math.floor((i / totalBars) * 3.9));
    const delay = (0.25 + i * 0.045).toFixed(3);
    barsXml.push(
      `<rect x="${x}" y="${barY}" width="${sqW}" height="${sqH}" rx="3" fill="${palette.squares[0]}" opacity="0.5"/>` +
        `<rect class="bar-sq" style="animation-delay:${delay}s" x="${x}" y="${barY}" width="${sqW}" height="${sqH}" rx="3" fill="${palette.squares[shade]}"/>`
    );
  }

  const css = `
.cmd-text {
  opacity: 1;
  animation: cmdIn 12s ease-out infinite both;
}
.bar-sq {
  opacity: 1;
  transform: scale(1);
  transform-box: fill-box;
  transform-origin: center;
  animation: barPop 12s cubic-bezier(0.22, 1, 0.36, 1) infinite both;
}
.done-text {
  opacity: 1;
  animation: doneIn 12s ease-out infinite both;
  animation-delay: 2.05s;
}
@keyframes cmdIn {
  0% { opacity: 0; }
  5%, 84% { opacity: 1; }
  90%, 100% { opacity: 0; }
}
@keyframes barPop {
  0% { opacity: 0; transform: scale(0.3); }
  5%, 84% { opacity: 1; transform: scale(1); }
  90%, 100% { opacity: 0; transform: scale(0.3); }
}
@keyframes doneIn {
  0% { opacity: 0; transform: translateY(4px); }
  6%, 72% { opacity: 1; transform: translateY(0); }
  78%, 100% { opacity: 0; transform: translateY(4px); }
}`;

  const body = `  ${cardBaseRect(W, H, palette)}
  <text class="cmd-text" x="38" y="44" font-family="'JetBrains Mono', monospace" font-size="16" font-weight="700" fill="${palette.text}">${esc(cmdText)}</text>
  ${barsXml.join('')}
  <g class="done-text">
    <rect x="38" y="99" width="10" height="10" rx="2" fill="${palette.squares[4]}"/>
    <text x="58" y="109" font-family="'JetBrains Mono', monospace" font-size="14.5" font-weight="700" fill="${palette.squares[4]}">${esc(doneText)}</text>
  </g>`;

  return wrapSvg({
    width: W,
    height: H,
    label: 'git push origin main — Everything up-to-date',
    fontText: `${cmdText}${doneText}`,
    css,
    body,
  });
}
