// The look every pixel interface shares: colours, the icon palette and how many screen pixels one interface pixel takes.

/** How many screen pixels one interface pixel takes: big enough to tap on an iPad, which the games are made for. */
export const S = 4;

/**
 * `paper` is a button's own colour; `panel` the slightly darker ground panels, popups and the header lay them on, so buttons
 * stand out. Every colour is one of the game palette's (engine/core/palette.ts; tests/images.test.ts checks), but `track`,
 * the faint ground of sliders and text fields, which takes the palette's one free slot, and the see-through `empty` and `shadow`.
 */
export const C = {
  ink: '#261c1c', paper: '#f6ecd2', panel: '#e9dcb9', empty: '#f6ecd28c', shadow: '#00000040', track: '#e2d3ae', hunger: '#ec8132', energy: '#4a93d5', low: '#d04b32',
  lit: '#ec8132', night: '#344172', moon: '#f6ecd2', white: '#ffffff',
};

/** The editor palette: the named colours of the editor and UI assets (the `icons` sheets, docs/image-spec.md), each a game palette colour. */
export const EDITOR_COLORS: Record<string, string> = {
  ink: C.ink, red: '#d04b32', navy: '#344172', ice: '#92d9d1', brown: '#945831', yellow: '#eac057', orange: '#ec8132', blue: '#4a93d5',
  cream: '#f6e4b4', sand: '#eac057', white: '#ffffff', silver: '#bfbfbf', grey: '#5b5c61', mint: '#a9d494', green: '#4f823d', maroon: '#9e3b38',
};

/** The letter each editor colour has in icon rows (`ICONS`, `drawRows`). */
export const PAINT_LETTERS: Record<string, string> = {
  x: 'ink', r: 'red', b: 'navy', g: 'ice', h: 'brown', y: 'yellow', o: 'orange', w: 'blue', m: 'cream', s: 'sand', t: 'white', l: 'silver', d: 'grey', e: 'mint', f: 'green', n: 'maroon',
};

/** What each character of an icon's rows paints; '.' is nothing. */
export const PAINT: Record<string, string> = Object.fromEntries(Object.entries(PAINT_LETTERS).map(([ch, name]) => [ch, EDITOR_COLORS[name]]));
