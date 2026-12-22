# CLAUDE.md

Pixel Island: a castaway game on the vendored pixel-engine. Read [README.md](README.md) for the layout, content files and debug URLs, and [DESIGN.md](DESIGN.md) before changing what the game is.

## Checks

- `npm test` — game and engine unit tests, including the content checks (quests, texts, markers, scenes).
- `npm run build` — engine boundary, type check, Vite build. The root type check skips `engine/tools` and `engine/ui`; after editing those, also run `npm run check:editors`.
- `npm run check:editors:browser` — opens every editor in a browser, in both languages and two widths: no errors, nothing saved without a change, no control cut off (needs Playwright; `ONLY=scene` for one). Run it after changing an editor or `engine/ui`.
- `npm run playthrough` — plays the whole tutorial in a browser (needs Playwright). Run it after any change to gameplay, quests or `src/main.ts`; a failure names its seed (`SEED=<n>` plays it again).
- Dev server: `npm run dev` on port 8330 (`.claude/launch.json`). Jump into the game with `?seed`, `?quest=N`, `?cave`, `?cheats`, `?speed=30`.

## Rules

- Game rules and content stay in `src/`; anything another game could use belongs in the engine. Engine edits here are local patches until promoted with `/engine-promote`; take new engine versions with `/engine-upgrade`. `engine/CLAUDE.md` covers the engine's own conventions.
- Quests, items, recipes, interactions and texts are data in `src/content/`; prefer editing data over adding code, and add English and German text. After changing them (or a scene's markers) without the dev server running, run `npm run schemas`.
