import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { AUTHORED } from '@pixel/engine/core/poses.ts';
import { BUILDS } from '@pixel/engine/core/puppet.ts';

// The game draws body sprites by the baked rig: a clip whose poses changed or were added needs "Bake rig" in the body workshop, or `node engine/scripts/bake-rig.mjs src/content`.
test('the body rig is baked for every build, drawn view and upright clip', () => {
  const { baked } = JSON.parse(readFileSync(new URL('./content/body-rig.json', import.meta.url), 'utf8'));
  for (const b of BUILDS) for (const v of [0, 3, 4, 6, 7]) for (const [id, c] of Object.entries(AUTHORED)) {
    if (c.frames[0].lie) continue;
    const frames = baked[b.id]?.[v]?.clips[id];
    assert.ok(frames && (frames.length === 1 || frames.length === c.frames.length), `${b.id} ${v} ${id}: bake the rig again`);
  }
});
