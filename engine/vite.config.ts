import { defineConfig } from 'vite';
import { contentSave } from './dev/content-plugin.ts';
import { TOOLS } from './shared/tools.ts';
import { sheets } from './dev/sheet-plugin.ts';

// Relative base so the built site works from any path (static hosting, file previews).
// `vite build` builds the published site (andreashackel.de/pixel-art/): the start page and every
// tool of the list in shared/tools.ts.
export default defineConfig({
  base: './',
  plugins: [sheets(), contentSave({ dir: 'engine/character' })],
  build: {
    outDir: 'dist',
    chunkSizeWarningLimit: 900,
    rollupOptions: {
      input: { main: 'index.html', ...Object.fromEntries(TOOLS.filter((t) => t.id !== 'home').map((t) => [t.id, `tools/${t.id}/index.html`])) },
    },
  },
});
