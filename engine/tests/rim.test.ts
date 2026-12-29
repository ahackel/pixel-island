// The rim light: a figure's edge towards the light, whichever way the figure faces, and which lights those are.
import test from 'node:test';
import assert from 'node:assert/strict';
import { DEFAULT_TYPE, drawBody, typeLook } from '../engine/character/body-sprites.ts';
import { STAND } from '../engine/core/poses.ts';
import { rimLit, rimOn, SKY_RIM, SPRITE_W, type Facing, type Rim } from '../engine/core/puppet.ts';
import { litPicture, packedOf, type Thing } from '../engine/world/island.ts';
import { aimRims, type SkyNow } from '../engine/world/rim.ts';

test('the sky lights the left side in all eight facings, only on the edge', () => {
  for (const f of [0, 1, 2, 3, 4, 5, 6, 7] as Facing[]) {
    const plain = drawBody(typeLook(DEFAULT_TYPE), STAND, f).pixels, lit = rimLit(drawBody(typeLook(DEFAULT_TYPE), STAND, f)).pixels;
    let left = 0, right = 0;
    plain.forEach((hex, i) => {
      if (lit[i] === hex) return;
      const [l, r, u, d] = [i - 1, i + 1, i - SPRITE_W, i + SPRITE_W].map((k) => !plain[k]);
      assert.ok(hex && (l || r || u || d), `facing ${f}: light away from the edge`);
      if (l && !r) left++;
      if (r && !l && !u) right++;
    });
    assert.ok(left > 20 && right < left / 5, `facing ${f}: ${left} left, ${right} right`);
  }
});

const block = { get: (x: number, y: number) => (x >= 1 && x < 4 && y >= 1 && y < 4 ? '#000000' : null) };
const thing = (more: Partial<Thing> = {}): Thing => ({ spot: { i: 5, j: 5, level: 0 }, picture: block, w: 5, h: 5, foot: { x: 32, y: 52 }, rim: [SKY_RIM], ...more });

test('the edge lit is the one on the light\'s side, and none under water', () => {
  const lit = (x: number, y: number, under?: number) => {
    // A picture of its own each time, as what is under water belongs to the picture.
    const t = thing({ picture: { get: block.get }, rim: [{ x, y, rgb: [255, 255, 255], amount: 1 }], under });
    return Array.from({ length: 9 }, (_, k) => (packedOf(litPicture(t), 5, 5).rgba[4 * k] ? 'o' : '.')).join('').replace(/...(?=.)/g, '$& ');
  };
  assert.equal(lit(1, 0), '..o ..o ..o');
  assert.equal(lit(0, -1), 'ooo ... ...');
  assert.equal(lit(1, 0, 3), '..o ..o ...');
  assert.equal(packedOf(block, 5, 5).rgba[0], 0, 'the plain picture stays as it is');
});

const lamp = (i: number, j: number, rgb = [255, 0, 0], detour = 0) => ({ i, j, r: 3, rgb, amount: 1, detour: new Float32Array(100).fill(detour) });
const NIGHT = { dark: 1, flash: 0 };
const aim = (lamps: ReturnType<typeof lamp>[], sky: SkyNow | null = null, more: Partial<Thing> = {}): readonly Rim[] => {
  const t = thing(more);
  aimRims([t], { w: 10, h: 10, open: new Uint8Array(100), lamps }, sky);
  return t.rim!;
};

test('every lamp in reach lights its side, round walls, the nearest strongest, and the sky what they leave', () => {
  const near = (r: Rim, x: number, y: number) => assert.ok(Math.hypot(r.x - x, r.y - y) < 1e-6, `${r.x}, ${r.y}`);
  // Along +i and -j is right on screen, along both back is up.
  near(aim([lamp(6, 4)])[0], 1, 0);
  near(aim([lamp(4, 4)])[0], 0, -1);
  const [far, close] = aim([lamp(7, 5), lamp(5, 4)]);
  assert.ok(close.amount > far.amount);
  assert.equal(aim([lamp(5, 4, undefined, 9)]).length, 0, 'behind a wall');
  assert.equal(aim([lamp(9, 5)]).length, 0, 'out of reach');
  assert.deepEqual(aim([lamp(9, 5)], NIGHT), [SKY_RIM]);
  // Its own torch lights it from the hand that holds it, and outshines the sky.
  const [torch, blue] = aim([lamp(5, 5)], NIGHT, { fx: { x: 44, y: 36, system: 'sparks' } });
  near(torch, 1, 0);
  assert.equal(blue.amount, 0);
});

test('by day the sky alone lights an edge, whatever burns by it, and lightning lights it white, at night too', () => {
  assert.deepEqual(aim([lamp(5, 4)], { dark: 0, flash: 0 }), [SKY_RIM]);
  assert.deepEqual(aim([lamp(5, 4)], { dark: 1, flash: 1 }), [{ ...SKY_RIM, rgb: [255, 255, 255], amount: 1 }]);
});

test('walking past a lamp and out of its reach, no edge jumps in light', () => {
  const ways = Array.from({ length: 8 }, (_, k) => ({ x: Math.cos((k * Math.PI) / 4), y: Math.sin((k * Math.PI) / 4) }));
  const shown = (i: number) => ways.map((n) => { const l = rimOn(n, aim([lamp(5, 4)], NIGHT, { spot: { i, j: 5, level: 0 } })); return l ? l.rgb.map((c) => c * l.amount) : [0, 0, 0]; }).flat();
  let last = shown(1);
  // Two centimetres a step, about a frame's walk.
  for (let i = 1.02; i < 9; i += 0.02) {
    const now = shown(i);
    now.forEach((v, k) => assert.ok(Math.abs(v - last[k]) < 10, `at ${i}: ${last[k]} to ${v}`));
    last = now;
  }
});
