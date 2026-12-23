// The pixel-art engine is imported from the ./engine git subtree by the alias `@pixel`
// (a vendored copy at a pinned version; see README, Engine).
import { defineConfig, type Plugin } from 'vite';
import { execFile } from 'node:child_process';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { contentSave } from './engine/dev/content-plugin.ts';
import { sheets } from './engine/dev/sheet-plugin.ts';

const here = import.meta.dirname;
const PIXEL = path.resolve(here, 'engine');

/** Keeps the content's schemas (scripts/schemas.ts) up to date while the dev server runs: a new text or marker is known at once. */
const schemas = (): Plugin => ({
  name: 'content-schemas',
  apply: 'serve',
  configureServer(server) {
    if (server.config.server.middlewareMode) return; // a test's server, not the one worked on
    // A file caught half written changes nothing: the next save tries again.
    const write = () => execFile(process.execPath, ['scripts/schemas.ts'], { cwd: here }, () => {});
    write();
    let soon: ReturnType<typeof setTimeout> | undefined;
    const content = path.resolve(here, 'src/content');
    server.watcher.on('all', (_, file) => {
      if (!file.startsWith(content) || !file.endsWith('.json')) return;
      clearTimeout(soon);
      soon = setTimeout(write, 300);
    });
  },
});

/**
 * Every island has an address of its own (src/voyage.ts): the built page again in a folder named like it, its files still those of
 * the game's own page. (The dev server gives the one page for every address by itself.)
 */
const islandPages = (): Plugin => ({
  name: 'island-pages',
  apply: 'build',
  writeBundle({ dir }) {
    if (!dir) return;
    const page = readFileSync(path.join(dir, 'index.html'), 'utf8').replace('<head>', '<head>\n    <base href="../" />');
    for (const { slug } of JSON.parse(readFileSync(path.resolve(here, 'src/content/islands.json'), 'utf8')) as { slug: string }[]) {
      mkdirSync(path.join(dir, slug), { recursive: true });
      writeFileSync(path.join(dir, slug, 'index.html'), page);
    }
  },
});

export default defineConfig({
  base: './',
  plugins: [sheets(), contentSave({ dir: 'src/content' }), schemas(), islandPages()], // what the editors save goes into the game's content folder
  resolve: { alias: { '@pixel': PIXEL } },
  server: { port: 8330, strictPort: true, fs: { allow: [here, PIXEL] }, headers: { 'Cache-Control': 'no-store' } },
  preview: { port: 8331 },
});
