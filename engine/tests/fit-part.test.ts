// Fitting a cloth part to another build's body piece: each row stretched from the one piece's span to the other's.
import test from 'node:test';
import assert from 'node:assert/strict';
import { fitPart } from '../engine/character/garments.ts';
import type { Img } from '../engine/core/images.ts';

/** An image of rows of digits (0 empty) at (x, y) in the body window. */
const img = (rows: string[], x: number, y = 0): Img => ({
  name: 'i', w: rows[0].length, h: rows.length, frames: 1, fps: 0, palette: 'game', points: {}, data: { x, y },
  colors: [{ hex: '#000000' }, { hex: '#111111' }, { hex: '#222222' }],
  px: Uint8Array.from(rows.join(''), Number),
} as unknown as Img);
const rows = (i: Img) => Array.from({ length: i.h }, (_, y) => Array.from(i.px.slice(y * i.w, (y + 1) * i.w)).join(''));

test('a part on a piece twice as wide is stretched to it', () => {
  const fit = fitPart(img(['12'], 5), img(['11'], 5), img(['1111'], 4));
  assert.deepEqual([fit.data.x, rows(fit)], [4, ['1122']]);
});

test('what lies beside the piece moves with its nearer edge', () => {
  const fit = fitPart(img(['2112'], 4), img(['11'], 5), img(['1111'], 4));
  assert.deepEqual([fit.data.x, rows(fit)], [3, ['211112']]);
});
