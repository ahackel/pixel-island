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
