// Bakes a game's body rig (`body-rig.json`) from the poses, as the body workshop's "Bake rig" does: run it after changing or
// adding a clip in core/poses.ts. What else the file holds is kept.
// Usage: node scripts/bake-rig.mjs <content dir>   (e.g. node engine/scripts/bake-rig.mjs src/content, from a game)
import { readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { createServer } from 'vite';
import { sheets } from '../dev/sheet-plugin.ts';
import { compactJson } from '../shared/json.ts';

const [content] = process.argv.slice(2);
if (!content) throw new Error('Usage: node scripts/bake-rig.mjs <content dir>');
const root = path.resolve(import.meta.dirname, '..'), file = path.resolve(content, 'body-rig.json');
const server = await createServer({ root, configFile: false, plugins: [sheets()], server: { middlewareMode: true, hmr: false, ws: false }, appType: 'custom', logLevel: 'error' });
const { bakeRig } = await server.ssrLoadModule(path.join(root, 'engine/character/body-bake.ts'));
writeFileSync(file, compactJson({ ...JSON.parse(readFileSync(file, 'utf8')), baked: bakeRig() }));
await server.close();
