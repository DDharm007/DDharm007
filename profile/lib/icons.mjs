import * as simpleIcons from 'simple-icons';

const FALLBACK_LINE_ICONS = {
  globe: {
    title: 'Portfolio',
    elements: [
      { tag: 'circle', attrs: 'cx="12" cy="12" r="9.5"' },
      { tag: 'path', attrs: 'd="M2.5 12h19"' },
      { tag: 'path', attrs: 'd="M12 2.5a14 14 0 0 1 0 19"' },
      { tag: 'path', attrs: 'd="M12 2.5a14 14 0 0 0 0 19"' },
    ],
  },
  linkedin: {
    title: 'LinkedIn',
    elements: [
      { tag: 'rect', attrs: 'x="2" y="2" width="20" height="20" rx="4"' },
      { tag: 'path', attrs: 'd="M7 10v7"' },
      { tag: 'path', attrs: 'd="M7 7v.01"' },
      { tag: 'path', attrs: 'd="M11 17v-7"' },
      { tag: 'path', attrs: 'd="M11 13a3 3 0 0 1 6 0v4"' },
    ],
  },
  mail: {
    title: 'Email',
    elements: [
      { tag: 'rect', attrs: 'x="2" y="4" width="20" height="16" rx="3"' },
      { tag: 'path', attrs: 'd="m3 6 9 7 9-7"' },
    ],
  },
  default: {
    title: 'Tool',
    elements: [
      { tag: 'rect', attrs: 'x="3" y="3" width="8" height="8" rx="1.5"' },
      { tag: 'rect', attrs: 'x="13" y="3" width="8" height="8" rx="1.5"' },
      { tag: 'rect', attrs: 'x="3" y="13" width="8" height="8" rx="1.5"' },
      { tag: 'rect', attrs: 'x="13" y="13" width="8" height="8" rx="1.5"' },
    ],
  },
};

function toExportKey(slug) {
  return `si${slug.charAt(0).toUpperCase()}${slug.slice(1)}`;
}

/**
 * Render an icon into an SVG <g> centered inside a 24x24 viewBox at (x, y) with given size.
 */
export function renderIconSvg(slug, { x, y, size, color }) {
  const icon = simpleIcons[toExportKey(slug)];
  const scale = size / 24;

  if (icon?.path) {
    return `<g transform="translate(${x}, ${y}) scale(${scale.toFixed(4)})"><path d="${icon.path}" fill="${color}"/></g>`;
  }

  const fallback = FALLBACK_LINE_ICONS[slug] || FALLBACK_LINE_ICONS.default;
  const inner = fallback.elements
    .map((el) => `<${el.tag} ${el.attrs} fill="none" stroke="${color}" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>`)
    .join('');

  return `<g transform="translate(${x}, ${y}) scale(${scale.toFixed(4)})">${inner}</g>`;
}
