// Which of a cave's rock the engine draws (front-rock.ts): rock at the front never, and which rock hides floor behind it,
// and so is only a stub.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { FRONT, rockView, STANDS } from '../engine/world/front-rock.ts';
import { ROCK_LEVEL, type HeightMap } from '../engine/world/terrain.ts';

/** A cave of rows: `#` rock, `.` floor at level 3. */
const cave = (...rows: string[]): HeightMap => ({
  w: rows[0].length, h: rows.length, water: null,
  levels: Int8Array.from(rows.join(''), (ch) => (ch === '#' ? ROCK_LEVEL : 3)),
});
// Two rooms, one behind the other on screen, rock between them; the rock's top stands five levels over the floor.
const TWO = cave('######', '#....#', '#....#', '######', '######', '#....#', '#....#', '######');
const TOP = 8;
const at = (m: HeightMap, i: number, j: number) => j * m.w + i;

test('rock with only rock between it and the camera is not drawn; rock between rooms stands and hides the floor behind it', () => {
  const v = rockView(TWO, TOP);
  // The cave's front row, and the rock at a room's near (+i) side.
  assert.equal(v.kind[at(TWO, 2, 7)], FRONT);
  assert.equal(v.kind[at(TWO, 5, 1)], FRONT);
  // Between the rooms: the back room's floor lies behind it.
  assert.equal(v.kind[at(TWO, 2, 3)], STANDS);
  assert.ok(v.hides.get(at(TWO, 2, 3))!.includes(at(TWO, 2, 2)));
  // The back wall stands, but with nothing behind it there is nothing for it to hide: it stands at its full height.
  assert.equal(v.kind[at(TWO, 2, 0)], STANDS);
  assert.ok(!v.hides.has(at(TWO, 2, 0)));
});
