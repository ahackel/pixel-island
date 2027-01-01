import test from 'node:test';
import assert from 'node:assert/strict';
import type { Thing } from '@pixel/engine/world/island.ts';
import { stumpThings } from './fire.ts';

test('a struck palm stands still, though the palm’s wind frames differ in size and foot', () => {
  const frame = (w: number, foot: number): Thing => ({ spot: { i: 3, j: 4, level: 0 }, picture: { get: () => '#888888' }, w, h: 40, foot: { x: foot, y: 39 } });
  const shape = ({ picture, w, h, foot }: Thing) => ({ picture, w, h, foot });
  const [stump, flame] = stumpThings(frame(20, 10), 0), [later, laterFlame] = stumpThings(frame(24, 13), 0);
  assert.deepEqual(shape(later), shape(stump));
  assert.deepEqual(laterFlame.foot, flame.foot);
});
