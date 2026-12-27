// The rim light: a finished figure's edge towards the sun (up and to the left on screen), whichever way the figure faces.
import test from 'node:test';
import assert from 'node:assert/strict';
import { DEFAULT_TYPE, drawBody, typeLook } from '../engine/character/body-sprites.ts';
import { STAND } from '../engine/core/poses.ts';
import { sunlit } from '../engine/core/palette.ts';
import { rimLit, SPRITE_W, type Facing } from '../engine/core/puppet.ts';

test('the rim light lies on the left edge of every row in all eight facings, and never on the right one', () => {
  for (const f of [0, 1, 2, 3, 4, 5, 6, 7] as Facing[]) {
    const plain = drawBody(typeLook(DEFAULT_TYPE), STAND, f).pixels, lit = rimLit(drawBody(typeLook(DEFAULT_TYPE), STAND, f)).pixels;
    for (let i = 0; i < plain.length; i++) {
      const hex = plain[i], left = i % SPRITE_W ? plain[i - 1] : null, above = plain[i - SPRITE_W];
      if (!hex) assert.equal(lit[i], hex, `facing ${f}: light on nothing`);
      else if (!left) assert.equal(lit[i], sunlit(hex), `facing ${f}: a left edge without light`);
      else if (above) assert.equal(lit[i], hex, `facing ${f}: light away from the edge`);
    }
  }
});
