# CLAUDE.md

Pixel Island: a castaway game on the vendored pixel-engine. Read [README.md](README.md) for the layout, content files and debug URLs, and [DESIGN.md](DESIGN.md) before changing what the game is.

## Checks

- `npm test` — game and engine unit tests, including the content checks (quests, texts, markers, scenes).
- `npm run build` — engine boundary, type check, Vite build. The root type check skips `engine/tools` and `engine/ui`; after editing those, also run `npm run check:editors`.
- `npm run check:editors:browser` — opens every editor in a browser, in both languages and two widths: no errors, nothing saved without a change, no control cut off (needs Playwright; `ONLY=scene` for one). Run it after changing an editor or `engine/ui`.
- `npm run playthrough`, `npm run playthrough:rocky` — play the whole tutorial and the whole rocky island in a browser (need Playwright; `npm run playthrough:all` plays both at once; `FROM=9` starts the rocky one at quest 9). Run both after any change to gameplay, quests or `src/main.ts`; a failure names its seed (`SEED=<n>` plays it again).
- `npm run check:restart` — `?quest=N`, and a new game begun in a cave (needs Playwright). Run it after changing how a game starts.
- Dev server: `npm run dev` on port 8330 (`.claude/launch.json`). Islands are at `/tutorial` and `/rocky-island`. Jump into the game with `?seed`, `?quest=<id>`, `?cave`, `?cheats`, `?speed=30`.

## Rules

- Game rules and content stay in `src/`; anything another game could use belongs in the engine. Engine edits here are local patches until promoted with `/engine-promote`; take new engine versions with `/engine-upgrade`. `engine/CLAUDE.md` covers the engine's own conventions.
- Quests, items, recipes, interactions, spots, dialogues and texts are data in `src/content/`; prefer editing data over adding code, and add English and German text. After changing them (or a scene's markers) without the dev server running, run `npm run schemas`.
