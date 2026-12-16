/**
 * Generate 40x40 pixel-art scenes for the Header square grid:
 * 1) Waving hand (2 alternating tilted frames + motion arcs)
 * 2) Writing code / typing animation (editor window, typing tokens, blinking cursor, keyboard & hands)
 */

// Base upright hand bitmap (22 cols x 24 rows), values 0..7 shade indices
const HAND_SPRITE = [
  '.........55..55.......',
  '........575.575..55...',
  '....55..575.575.575...',
  '...575..575.575.575...',
  '...575..575.575.575...',
  '...575..575.575.575...',
  '...575..575.575.575...',
  '...5755557555755575...',
  '...5775577557755775...',
  '...3577777777777753...',
  '....35777777777753..55',
  '....35777777777753.575',
  '....35777755777755575.',
  '....3577753357777775..',
  '....357775335777775...',
  '.....3577777777775....',
  '.....357777777775.....',
  '......3577777775......',
  '.......35777775.......',
  '........3555553.......',
  '........3444443.......',
  '........3466643.......',
  '........3444443.......',
  '........3333333.......',
];

function rotateSpriteToGrid(angleDeg, { gridSize = 40, pivotX = 19.5, pivotY = 27.5 } = {}) {
  const grid = Array.from({ length: gridSize }, () => Array(gridSize).fill(0));
  const rad = (-angleDeg * Math.PI) / 180;
  const cos = Math.cos(rad);
  const sin = Math.sin(rad);

  const spriteH = HAND_SPRITE.length;
  const spriteW = HAND_SPRITE[0].length;
  const spritePivotX = 11;
  const spritePivotY = 20;

  for (let gy = 0; gy < gridSize; gy += 1) {
    for (let gx = 0; gx < gridSize; gx += 1) {
      const dx = gx - pivotX;
      const dy = gy - pivotY;
      const sx = Math.round(dx * cos - dy * sin + spritePivotX);
      const sy = Math.round(dx * sin + dy * cos + spritePivotY);
      if (sy >= 0 && sy < spriteH && sx >= 0 && sx < spriteW) {
        const ch = HAND_SPRITE[sy][sx];
        if (ch !== '.') {
          grid[gy][gx] = Number(ch);
        }
      }
    }
  }
  return grid;
}

function addWaveArcs(grid, side) {
  const arcs =
    side === 'left'
      ? [
          [7, 8, 4], [6, 10, 6], [6, 12, 6], [7, 14, 4],
          [4, 9, 3], [4, 12, 3],
          [32, 10, 4], [33, 12, 6], [32, 14, 4],
        ]
      : [
          [32, 8, 4], [33, 10, 6], [33, 12, 6], [32, 14, 4],
          [35, 9, 3], [35, 12, 3],
          [7, 10, 4], [6, 12, 6], [7, 14, 4],
        ];
  for (const [x, y, shade] of arcs) {
    if (grid[y]?.[x] === 0) grid[y][x] = shade;
  }
  return grid;
}

export function buildWavingHandFrames() {
  const frameA = addWaveArcs(rotateSpriteToGrid(-13), 'left');
  const frameB = addWaveArcs(rotateSpriteToGrid(13), 'right');
  return { frameA, frameB };
}

/**
 * Build the 40x40 "writing code with typing animation" scene.
 */
export function buildTypingCodeScene() {
  const gridSize = 40;
  const base = Array.from({ length: gridSize }, () => Array(gridSize).fill(0));

  // Monitor / IDE window frame: x 2..37, y 3..25
  for (let x = 2; x <= 37; x += 1) {
    base[3][x] = 3;
    base[6][x] = 2;
    base[25][x] = 3;
  }
  for (let y = 3; y <= 25; y += 1) {
    base[y][2] = 3;
    base[y][37] = 3;
  }
  // Crisp 1x1 window titlebar dots
  base[4][4] = 6;
  base[4][6] = 5;
  base[4][8] = 4;

  // Code lines (y, segments: [startX, len, shade])
  const codeLines = [
    { y: 8, segs: [[5, 4, 6], [10, 6, 4], [17, 3, 7], [21, 5, 5]] },
    { y: 10, segs: [[7, 5, 6], [13, 8, 5], [22, 6, 4]] },
    { y: 12, segs: [[7, 3, 7], [11, 7, 5], [19, 9, 6]] },
    { y: 14, segs: [[9, 6, 4], [16, 5, 7], [22, 7, 5]] },
    { y: 16, segs: [[9, 4, 6], [14, 10, 5], [25, 4, 7]] },
    { y: 18, segs: [[7, 6, 5], [14, 7, 6], [22, 6, 4]] },
    { y: 20, segs: [[5, 4, 6], [10, 5, 7], [16, 8, 5]] },
    { y: 22, segs: [[5, 6, 4], [12, 9, 6]] },
  ];

  const typedSquares = [];
  let step = 0;
  for (const line of codeLines) {
    base[line.y][3] = 2;
    for (const [sx, len, shade] of line.segs) {
      for (let dx = 0; dx < len; dx += 1) {
        typedSquares.push({ x: sx + dx, y: line.y, shade, step });
        step += 1;
      }
      step += 1;
    }
  }

  const cursor = { x: 22, y: 22, shade: 7 };

  // Keyboard base (x 6..33, y 29..36)
  for (let x = 6; x <= 33; x += 1) {
    base[29][x] = 2;
    base[36][x] = 2;
  }
  for (let y = 29; y <= 36; y += 1) {
    base[y][6] = 2;
    base[y][33] = 2;
  }
  for (const ky of [31, 33]) {
    for (let kx = 8; kx <= 31; kx += 2) {
      base[ky][kx] = 3;
    }
  }
  for (let kx = 14; kx <= 25; kx += 1) {
    base[35][kx] = 4;
  }

  const typingHandsA = [
    [10, 28, 6], [11, 28, 6], [12, 28, 6],
    [10, 29, 7], [11, 29, 7], [12, 29, 7], [13, 29, 6],
    [11, 30, 5], [12, 30, 5],
    [24, 30, 6], [25, 30, 6], [26, 30, 6],
    [24, 31, 7], [25, 31, 7], [26, 31, 7], [27, 31, 6],
    [25, 32, 7],
  ];
  const typingHandsB = [
    [10, 30, 6], [11, 30, 6], [12, 30, 6],
    [10, 31, 7], [11, 31, 7], [12, 31, 7], [13, 31, 6],
    [11, 32, 7],
    [24, 28, 6], [25, 28, 6], [26, 28, 6],
    [24, 29, 7], [25, 29, 7], [26, 29, 7], [27, 29, 6],
    [25, 30, 5], [26, 30, 5],
  ];

  return {
    base,
    typedSquares,
    totalSteps: step,
    cursor,
    typingHandsA,
    typingHandsB,
  };
}
