// Writes the JSON schemas of the hand-written content (src/schemas.ts) to schemas/, for completion and checks in a code
// editor. `npm run schemas` once; the dev server does it by itself whenever the content changes (vite.config.ts).
import { readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { schemas } from '../src/schemas.ts';
import { SCENE_OF } from '../src/islands.ts';
import { compactJson } from '../engine/shared/json.ts';

const root = new URL('../', import.meta.url);
const markers = (story: string): string[] => (JSON.parse(readFileSync(new URL(`src/content/scenes/${SCENE_OF[story]}.json`, root), 'utf8')).scene.markers ?? []).map((m: { name: string }) => m.name);

/** Every schema's text, by file name. */
export const made = (): Record<string, string> => Object.fromEntries(Object.entries(schemas(markers)).map(([name, schema]) => [name, compactJson(schema)]));

if (import.meta.main) {
  const dir = new URL('schemas/', root), files = made(), there = readdirSync(dir);
  for (const name of there) if (!(name in files)) rmSync(new URL(name, dir));
  for (const [name, text] of Object.entries(files)) {
    const file = new URL(name, dir);
    if (!there.includes(name) || readFileSync(file, 'utf8') !== text) { writeFileSync(file, text); console.log(`schemas/${name}`); }
  }
}
