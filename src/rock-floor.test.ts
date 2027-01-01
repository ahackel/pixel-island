// The rock floor is painted as it looks on the screen (`screen` in its data): each of its pixels is one on the ground.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import engineTextures from '@pixel/engine/world/images/textures.png?sheet';
import textures from './content/images/textures.png?sheet';
import { hexOfColor, sheet } from '@pixel/engine/core/images.ts';

test('the rock floor lies on flat ground pixel for pixel', async () => {
  const img = sheet('textures', engineTextures, textures).images['rock-floor'];
  const { PAINTS, renderTerrain } = await import('@pixel/engine/world/terrain.ts');
  assert.equal(img.data.screen, true);
  const n = 10, level = 4;
  const out = renderTerrain({ w: n, h: n, levels: new Int8Array(n * n).fill(level), paint: new Uint8Array(n * n).fill(PAINTS.indexOf('rock') + 1), water: null });
  const hex = img.colors.map((c, i) => (i ? hexOfColor(img.palette, c) : ''));
  let same = 0, all = 0;
  // Round the middle of the map, clear of its edges; a few pixels there are pebbles.
  for (let y = 60; y < 100; y++) for (let x = -40; x < 40; x++) {
    const p = ((out.origin.y - level * 8 + y) * out.w + out.origin.x + x) * 4;
    const seen = '#' + [...out.rgba.slice(p, p + 3)].map((v) => v.toString(16).padStart(2, '0')).join('');
    if (seen === hex[img.px[(y % img.h) * img.w + ((x + img.w) % img.w)]]) same++;
    all++;
  }
  assert.ok(same > all * 0.93, `${same} of ${all} pixels as painted`);
});

test('cliffs are painted with the rock texture as seen on the screen, round their corners too', async () => {
  const img = sheet('textures', engineTextures, textures).images.rock;
  const { PAINTS, renderTerrain, SHADE_TAKES, shadowAlpha } = await import('@pixel/engine/world/terrain.ts');
  const rgb = (hex: string) => [1, 3, 5].map((q) => parseInt(hex.slice(q, q + 2), 16));
  const n = 9, high = 8, levels = new Int8Array(n * n);
  for (let j = 0; j < 5; j++) for (let i = 0; i < 5; i++) levels[j * n + i] = high;
  const out = renderTerrain({ w: n, h: n, levels, paint: new Uint8Array(n * n).fill(PAINTS.indexOf('rock') + 1), shape: new Uint8Array(n * n).fill(1), water: null });
  const near = (a: number[], b: number[]) => a.every((v, k) => Math.abs(v - b[k]) <= 1);
  // The corner at 5, 5 stands in the middle of the picture; its left face is lit, the right one a little darker and in shadow.
  for (const [side, light] of [[-1, 1], [1, 0.92]]) {
    let same = 0, all = 0;
    for (let k = 4; k < 60; k++) for (let up = 12; up < high * 8 - 8; up++) {
      const x = side < 0 ? -k : k - 1, y = 80 - Math.ceil(k / 2) - up;
      const p = ((out.origin.y + y) * out.w + out.origin.x + x) * 4;
      const c = img.px[(((y - 1) % img.h) + img.h) % img.h * img.w + ((x % img.w) + img.w) % img.w];
      const dark = out.shade[p / 4] ? shadowAlpha(out.shade[p / 4]) : 0;
      if (near([...out.rgba.slice(p, p + 3)], rgb(hexOfColor(img.palette, img.colors[c])).map((v, q) => v * light * (1 - dark * SHADE_TAKES[q])))) same++;
      all++;
    }
    assert.ok(same > all * 0.8, `side ${side}: ${same} of ${all} pixels as painted`);
  }
});

test('a ramp of rock that faces the viewer is slabs: mostly ground to walk on, with darker joints', async () => {
  const { PAINTS, renderTerrain } = await import('@pixel/engine/world/terrain.ts');
  const n = 9, high = 8;
  for (const d of [1, 3]) {
    // Rising along i or j, away from the viewer, over the three cells in the middle; one cell wide on each side is cliff.
    const levels = new Int8Array(n * n), shape = new Uint8Array(n * n).fill(1), cells: number[] = [];
    for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
      const s = n - 1 - (d === 1 ? i : j), c = d === 1 ? j : i, k = j * n + i;
      levels[k] = s > 5 ? high : 4;
      if (s >= 3 && s <= 5 && c >= 3 && c <= 5) { shape[k] = 2 + d; cells.push(k); }
    }
    const out = renderTerrain({ w: n, h: n, levels, paint: new Uint8Array(n * n).fill(PAINTS.indexOf('rock') + 1), shape, water: null });
    let light = 0, dark = 0, all = 0;
    out.cell.forEach((k, p) => {
      if (!cells.includes(k) || !out.tops[p]) return;
      const v = out.rgba[p * 4] * 0.3 + out.rgba[p * 4 + 1] * 0.59 + out.rgba[p * 4 + 2] * 0.11;
      all++; if (v > 130) light++; else if (v < 110) dark++;
    });
    assert.ok(light > all * 0.5 && dark > all * 0.04, `ramp ${d}: ${light} light and ${dark} dark of ${all}`);
  }
});
