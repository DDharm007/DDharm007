import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import subsetFont from 'subset-font';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const FONT_DIR = path.resolve(
  __dirname,
  '../../node_modules/@fontsource/jetbrains-mono/files'
);

let regularBufPromise = null;
let boldBufPromise = null;

function getRegularFont() {
  if (!regularBufPromise) {
    regularBufPromise = fs.readFile(
      path.join(FONT_DIR, 'jetbrains-mono-latin-400-normal.woff2')
    );
  }
  return regularBufPromise;
}

function getBoldFont() {
  if (!boldBufPromise) {
    boldBufPromise = fs.readFile(
      path.join(FONT_DIR, 'jetbrains-mono-latin-700-normal.woff2')
    );
  }
  return boldBufPromise;
}

/**
 * Subset JetBrains Mono to the exact characters used on a card and emit @font-face CSS.
 */
export async function buildFontFaceCss(text, { includeBold = true } = {}) {
  const uniqueChars = Array.from(new Set(` ${text}`)).join('');
  const regSubset = await subsetFont(await getRegularFont(), uniqueChars, {
    targetFormat: 'woff2',
  });
  const regB64 = Buffer.from(regSubset).toString('base64');

  let css = `@font-face {
  font-family: 'JetBrains Mono';
  font-style: normal;
  font-weight: 400;
  src: url('data:font/woff2;base64,${regB64}') format('woff2');
}`;

  if (includeBold) {
    const boldSubset = await subsetFont(await getBoldFont(), uniqueChars, {
      targetFormat: 'woff2',
    });
    const boldB64 = Buffer.from(boldSubset).toString('base64');
    css += `
@font-face {
  font-family: 'JetBrains Mono';
  font-style: normal;
  font-weight: 700;
  src: url('data:font/woff2;base64,${boldB64}') format('woff2');
}`;
  }

  return css;
}
