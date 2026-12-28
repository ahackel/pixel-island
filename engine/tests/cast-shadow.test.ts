// A ground shadow has one tone, darker towards where the thing touches the ground, and starts from the thing's whole base.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { castShadow, sunShadow } from '../engine/world/island.ts';
import { CONTACT_ALPHA, CONTACT_M, createHeightMap, renderTerrain, SHADE_ALPHA, SHADOW_STEPS, shadowAlpha, shadowStep } from '../engine/world/terrain.ts';

const H = 80, foot = { x: 0, y: H - 1 };
const pole = { get: (x: number, y: number) => (x === 0 && y >= 0 && y < H ? '#000000' : null) };

test('a shadow is as dark as the ground\'s own, and darkens near the ground', () => {
  assert.equal(shadowAlpha(shadowStep(CONTACT_M)), SHADE_ALPHA);
  assert.equal(shadowAlpha(shadowStep(5 * CONTACT_M)), SHADE_ALPHA);
  assert.ok(Math.abs(shadowAlpha(shadowStep(0)) - CONTACT_ALPHA) < 1e-9);
  const xy = sunShadow(pole, 1, H, foot), steps = [...xy].filter((_, k) => k % 3 === 2);
  // The picture is read from the top down, so its shadow only gets darker.
  assert.deepEqual([...steps].sort((a, b) => a - b), steps);
  assert.equal(steps[0], 1);
  assert.equal(steps.at(-1), SHADOW_STEPS - 1);
});

test('where two shadows overlap the darker one counts, whichever is cast first', () => {
  const cast = (order: number[]) => {
    const mask = new Uint8Array(200 * 200);
    for (const dx of order) castShadow(mask, 200, 200, pole, 1, H, dx, 60, foot);
    return mask;
  };
  assert.deepEqual(cast([50, 55]), cast([55, 50]));
});

test('what is painted below the foot is base too: the shadow is darkest from the lowest pixel back to the foot', () => {
  const at = { x: 0, y: H - 11 }, xy = sunShadow(pole, 1, H, at), darkest = new Set<number>();
  for (let k = 0; k < xy.length; k += 3) if (xy[k + 2] === SHADOW_STEPS - 1) darkest.add(xy[k + 1]);
  for (let y = at.y; y < H; y++) assert.ok(darkest.has(y), `row ${y}`);
});

test('a cliff shades the ground and the sea beside it, darkest at its foot; its faces only turn from the light', () => {
  // A block six levels high in the middle of a map: on land, then in the sea.
  const render = (level: number) => {
    const n = 12, map = createHeightMap(n, n, level);
    for (let j = 4; j < 8; j++) for (let i = 4; i < 8; i++) map.levels[j * n + i] = 6;
    return renderTerrain(map);
  };
  const land = render(1), top = Math.max(...land.shade);
  assert.ok(top > SHADOW_STEPS / 2, 'dark at the foot');
  assert.ok(land.shade.some((s) => s === 1), 'the plain shade further off');
  assert.ok(land.shade.every((s, p) => s <= 1 || land.tops[p] > 0), 'no face darkens');
  const sea = render(-3), steps = [...sea.waterShade].map((v) => v % SHADOW_STEPS);
  assert.ok(steps.length > 0 && Math.max(...steps) > SHADOW_STEPS / 2 && Math.min(...steps) === 1);
});
