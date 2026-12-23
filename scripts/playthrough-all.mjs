// Plays every island of src/content/islands.json at once, each with its own playthrough (scripts/playthrough.mjs for the
// tutorial, scripts/playthrough-<id>.mjs for the others), and fails if any of them does. SEED and the rest are passed on.
//
//   npm run playthrough:all
import { spawn } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const islands = JSON.parse(readFileSync(new URL('../src/content/islands.json', import.meta.url), 'utf8'));

/** Plays one island; resolves with whether it was played to the end. What it prints comes with its slug in front. */
const play = ({ id, slug }) => new Promise((resolve) => {
  const script = fileURLToPath(new URL(id === 'tutorial' ? './playthrough.mjs' : `./playthrough-${id}.mjs`, import.meta.url));
  const child = spawn(process.execPath, [script], { stdio: ['ignore', 'pipe', 'pipe'] });
  for (const from of [child.stdout, child.stderr]) {
    let rest = '';
    from.on('data', (d) => {
      const lines = (rest + d).split('\n');
      rest = lines.pop();
      for (const line of lines) if (line.trim()) console.log(`${slug}: ${line}`);
    });
    from.on('end', () => { if (rest.trim()) console.log(`${slug}: ${rest}`); });
  }
  child.on('close', (code) => resolve({ slug, ok: code === 0 }));
});

const results = await Promise.all(islands.map(play));
console.log('');
for (const { slug, ok } of results) console.log(`${ok ? 'played to the end' : 'FAILED           '}  ${slug}`);
process.exit(results.every((r) => r.ok) ? 0 : 1);
