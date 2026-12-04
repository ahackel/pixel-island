// The painted body round-trips: the rule body frozen and laid back on draws the same figure as the rules.
import test from 'node:test';
import assert from 'node:assert/strict';
import { drawCharacter, type Facing } from '../engine/core/puppet.ts';
import { STAND } from '../engine/core/poses.ts';
import { baseLook } from '../engine/character/base.ts';
import { ruleBody, withBody } from '../engine/character/body.ts';

const pixels = (s: ReturnType<typeof drawCharacter>) => Array.from({ length: 64 * 64 }, (_, i) => s.get(i % 64, Math.floor(i / 64)));

for (const frame of ['m', 'f'] as const) {
  test(`the rule body laid on draws as the rules do (${frame})`, () => {
    const look = { ...baseLook('skinC'), frame, items: [] };
    const painted = withBody(look, ruleBody(look));
    for (let f = 0; f < 8; f++) assert.deepEqual(pixels(drawCharacter(painted, STAND, f as Facing)), pixels(drawCharacter(look, STAND, f as Facing)), `facing ${f}`);
  });
}
