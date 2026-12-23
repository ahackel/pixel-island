# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Commands

- `npm install`, then `npm run dev` — Vite dev server: start page at `/`, tools at `/tools/wardrobe/`, `/tools/parts/`, `/tools/body/`, `/tools/animals/`, `/tools/props/`, `/tools/objects/`, `/tools/flora/`, `/tools/walls/`, `/tools/particles/`, `/tools/scene/`, `/tools/images/`.
- `npm run build` — `tsc --noEmit` (the engine), `tsc --noEmit -p tests` (the tests, with Node's types) and `vite build` into `dist/`; `.github/workflows/pages.yml` publishes it on push to `main`. There is no linter.
- `npm test` — `node --test tests/*.test.ts`: unit tests of the plain rules (ground, terrain and water, walls, ways, front rock). Node only strips types, so tested modules must load in plain Node: no `import.meta.glob` on their import chain (or only inside a try), and image sheets load through `scripts/hooks.mjs` (`node --import ./scripts/hooks.mjs`; a game's `scripts/pixel-alias.mjs` registers it too) and no constructor parameter properties or enums. A game runs these with its own tests.
- `npm run bake` (`scripts/bake.mjs`) — bakes characters and flora into texture atlases with pivots and animations (see `docs/export.md`).
- `npm run check:turntable` — measures hairstyles, hats and garments across the five drawn views.
- `node --import ./scripts/hooks.mjs scripts/images-check.mjs` checks every image sheet; `scripts/to-sheets.mjs` converted the old picture formats once.
- Other checks are plain scripts: `node --import ./scripts/hooks.mjs scripts/<name>.mjs` (the hook loads image sheets; scripts that load through Vite add `dev/sheet-plugin.ts` themselves) (`parts-check`, `animals-check`, `objects-check`, `check-all`, `brush-check`, `review`). Scripts that need `import.meta.glob` load the code through Vite SSR with the repo root as `root`.

## Layout

Three layers; dependencies point down only (`tools` → `engine` → `shared`):

- `shared/` — game-agnostic utilities:
  - `random.ts`, `brush.ts`, `lang.ts`, `pixels.ts`, `base.css`, `ui.css`.
  - `files.ts` — preferences in the browser and file helpers.
  - `history.ts` — undo.
  - `shell.ts` — the page shell; its `topBar` builds the pixel `header` of `ui/`.
  - `page.ts` — `editorPage`: the frame of an editor, its header, panels, language and undo keys.
  - `tools.ts` — the list of tool pages, the only place one is entered.
  - `pixel-font.ts` — the 3×5 pixel font from Lop Hop.
  - `pixel-ui.ts` — pixel frames, buttons, labels and speech bubbles as small scaled canvases.
  - `cheats.ts` — the ?cheats button and drawer any game can add.
  - `viewport.ts` — a pixel canvas with eased zoom, pinch, two-finger and trackpad pan, and presses in ground pixels, for games.
  - `history.ts` and `brush.ts` have no DOM so scripts can test them.
- `ui/` — the pixel interface kit, game-agnostic:
  - `theme.ts` — colours, the icon palette, scale `S`.
  - `images/icons.png` + `icons.ts` — the shared 9×9 icon library, a sheet in the game palette like every other; a game's `src/content/images/icons.png` adds to and overrides it.
  - `components.ts` — the one place components are defined: button, `choice` with its looks, swatch, slider, range slider, number field, field/fields, section, text field, menu, header, tile grid, toggle, preview frame, confirm, toast, side panel, search and text fields, box, slot, dialog and more.
  - `page.ts` — frame of the pixel pages.
  - Edited in `tools/images`, all shown in `tools/ui`. How editor pages are built from it: *Editor pages* below.
- `engine/` — everything that draws or simulates, no page code:
  - `core/`:
    - `puppet.ts` — draws a 32x48 character from joint positions, four facings plus mirrors.
    - `rotsprite.ts` — the one way pixels are turned.
    - `poses.ts` — hand-written poses and `AUTHORED` clips.
    - `palette.ts` — the 64-colour palette: transparent, white, black and 20 triples; older colour names are aliases to the nearest.
    - `stamp.ts` — painted art as text over palette cells, freezing drawn pictures into it, drawing it back with wind sway.
    - `images.ts` — image sheets: indexed PNGs with a JSON atlas, decoded at build time by `?sheet` imports, `dev/sheet-plugin.ts`; drawing, colour names and swaps, packing; see `docs/image-spec.md`.
  - `character/`:
    - `base.ts` — body, faces, hairstyles; the eyes, mouths and brows are the `faces` sheet, `images/faces.png`, in the face roles `face.ink`, `face.eye`, `face.white`, `face.mouth`, `face.skin-`, `face.brow`.
    - `items.ts` — two item formats, validation, conversion.
    - `shell.ts` — hair as one shape round the skull.
    - `wear.ts` — condition ageing.
    - `catalog.ts` — wardrobe items: hair, beards and tools from recipes in `data/` (`import.meta.glob`) and the `wear` sheet; tops, bottoms, shoes and hats from its `GARMENTS` table, each a set of cloth parts in its own colours; colour swaps.
    - `garments.ts` — the cloth parts: a game's `clothes` sheet (`images/clothes.png`), each part painted once per body piece and view in grey with a pink trim, pasted on the body piece and drawn in the garment's colours; a top's sleeves can be another top's, a skirt or coat tails hang over the legs, a hat lies on the head. A new garment: paint its set, add it to `GARMENTS` and its name to `editor-text.json`, `tools/wardrobe/i18n.ts` and `tools/images/main.ts` (`SET_WORDS`).
    - `old-clothes.ts` — what the garments of older saves became (`translated`, read by `character.ts`).
    - `wear-sheet.ts` — the `wear` sheet, `images/wear.png`: an image `sprite-<set>-<n>` per sprite item, front and back as frames, its fields as data.
    - `hair-sheet.ts` — the `hair` sheet, `images/hair.png`: hairstyles painted in grey and drawn in the hair colour, an image `hair-<style>-<view>` per drawn view, its frame 1 what hangs behind the body (painted with it as a layer in `tools/images`), mirrored for the left-hand facings; each pivoted on the head's anchor and cropped; `scripts/hair-seed.mjs` adds what the rules draw for styles not painted yet, never overwriting.
    - `character.ts` — model and saved roster.
    - `gallery.ts` (`characterGallery`) — where a game's players pick who to play: everyone kept, then new castaways without end; opens the shop to change one. The game gives it the kept characters (`People`). The sand under both is `beach.ts`.
    - `shop.ts` (`characterShop`) — where a game's players dress their character: pictures, zones tapped on the character, eight colours; its rules for good-looking clothes, colours, lengths and rolls are `outfit.ts`, with no page. It sells every garment but those whose star was taken away in the wardrobe tool (`shop.json`, `forSale`). `editor.ts` (`characterEditor`) is the wardrobe tool's, with every choice there is. Both stand on `preview.ts`: their texts (`editor-text.json`), the idling character and the character code button.
    - `parts.ts` — hand edits to wardrobe items, per catalogue id, laid over by `catalog.ts`.
    - `data/` — the language model's unedited JSON: `recipe-*`, `shell-hair`; its `sprite-*` answers are imported into the `wear` sheet with `scripts/to-sheets.mjs wear <file>`, which deletes the answer: the sheet is the only copy.
  - `flora/`: `flora.ts` (plants grown by rule from part recipes), `flora-catalog.ts` (reads `data/plant-*.json`).
  - `animals/`, `objects/`: renderers and presets behind the animal and object editors.
  - `world/`:
    - `terrain.ts` — height map: one whole level per metre tile, a material per cell (`paint`, `PAINTS`: sand, grass, stone, cave stone, dirt, brick, mine; it gives the top and the step faces, and on a cave's rock its walls), and optionally another for its step faces alone (`side`, `Scene.side`; 0 as the top, `BY_HEIGHT` by the height rule), a water line per map (`water`, level 0 unless set, null for none; `waterOf`), `ROCK_LEVEL` and over solid rock (a cave's, with its floor at `CAVE_FLOOR`); surfaces, cliffs, foam, walkability and plant placement all derive from heights counted from the water line.
    - `ground.ts` — the rules of cell shapes, no drawing: smooth ground sharing its corners with a middle point, cut, ramps, holes, and the walking rules: an edge's ends within a level, no too steep slope.
    - `textures.ts` — every ground's look: images of the `textures` sheet, `engine/world/images/`; a floor texture per ground, one cell 16×16, and a face texture, one cell edge wide and a room (5 levels) high, stacked up taller faces; frames are variants picked per cell or edge; terrain tops and step faces, rock and built walls and door leaves draw with them, the code adding only light, spreading between grounds, water, holes, the grass lip and clutter; `faces.ts` small colour helpers.
    - `island.ts`.
    - `front-rock.ts` — which of a cave's rock is drawn, no drawing: front rock never, rock that hides floor dissolving in a 4×4 pattern down to a stub while it stands in front of the survivor near that floor, a whole joined mass at a time, held until none of it is needed; `cave.ts` draws it.
    - The runtime:
      - `scene.ts` — saved scene format, validation of anything read back; `markers.ts` its markers, named spots a game points at, set with the scene editor's Marker tool; `Scene.settings`: what lies beyond the map, light, water line and headroom, with the island, cave and sea cave presets.
      - `world.ts` — ground image, camera window, picking, collision; `cutaway` and `cutBelow`, the editor's drawing of the ground cut off above a level and darkened below another, and `waterShown`, its view without water (terrain.ts `bare`).
      - `actor.ts`, `herd.ts`, `ocean.ts`, `decor.ts`.
      - `flame.ts` — the flame, and `TORCH`: one torch for cave walls and a game's hand, with its particle system.
      - `fish.ts` — fish wandering under the water.
      - `crab.ts` — crabs on the beach and in the shallows.
      - `weather.ts` — cloud, rain, wind, fog and storm amounts and their overlays.
      - `props.ts` — the carried crate.
      - `prop.ts` — props: one `PropKind` over flora, objects, decor and painted kinds; view maps, features, freezing and locks, kinds carried in scene files.
      - `building/` — walls on cell edges and roofs on cells; `walls.ts` the wall catalogue (plank, brick, stone, fence and painted walls) and locks, `pieces/built-wall.ts` brick and stone slabs and the fence, `pieces/painted-wall.ts`, `pieces/door.ts` a door whose leaf swings open, `pieces/ladder.ts` a ladder on a step's face or down a hole; a scene's own walls are `Scene.walls`, in scene coordinates, which `World` turns with the view, blocks walking by (`crosses`, and `cornerBlocked` for a diagonal step past a wall's end) and draws with `wallThings`, which draws the scene's doors and ladders too.
      - `wall-fade.ts` — which of a scene's walls dissolve in front of the survivor, only those the survivor stands behind, a straight run at a time, no drawing.
      - `ways.ts` — ladders, holes and doors, no drawing: `Scene.ladders` up a step of two levels or more, the ladder down a `hole` object, which stands on a hole-shaped cell and keeps its `id`/`to` link (`digHole` upgrades older holes as they are read), and `Scene.doors` on edges, closed, open, locked or hidden, standing in a wall's place and fading with its run; only open doors let a walker through, `canWalk`'s `pass` lets more through for planning.
      - `path.ts` — A* for walking where the player taps; ladders are one more step, a waypoint with a `climb` the actor climbs (`Actor.climb`, the `climb` clip), and closed doors are planned through for the game to open on the way, `World.doorAhead`.
      - `daylight.ts` — time-of-day tints and fade to black over a composed picture.
      - `particles.ts` — particle systems as data, kept in the project's `particles.json`: the sparks a fire throws and the glow halo round it; an asset attaches one at a point of its picture with `Thing.fx` or a tool item's `fx`, the puppet says where a held tool's point lands, and `emittersOf`/`halos`/`Particles` run them.
    - Spec: `docs/engine-spec.md`.
- `tools/<name>/` — the editor pages, each an `index.html` + `main.ts` (often `i18n.ts`, `style.css`); see *The tools* below. `home/` is the start page loaded by the root `index.html`.
- `tests/` — `node:test` unit tests of the engine's plain rules (no DOM).
- `scripts/` — node scripts. `docs/specs/spec-*.md` are the format descriptions given to the model, written by `scripts/make-specs.mjs` from the real renderer; items in `engine/character/data/` belong to the current base body and must be regenerated if it changes.

## Editor pages

- New editor UI is built from the kit (`ui/components.ts`), with icons that say what they are: a `title` on any control is its tooltip, shown at once (`ui/tips.ts`), a button's `key` its shortcut in it.
- Menus and lists write the name beside the icon, library tiles under the picture.
- A page's shortcuts go into `topBar`'s `keys`, which `?` lists.
- Reuse before adding, and every new shared component is defined in `components.ts` and added to the overview in `tools/ui/main.ts` (one row per component, variations side by side).
- `shared/shell.ts` keeps its old helper names (`section`, `row`, `segmented`, `tabs`, `checkbox`, `toggle`, `rangeInput`, `nameTag`, `snapButton`, `topBar`) but builds them from the kit, so every editor shows kit components, and so do the scene editor's dock, floating panels, zoom buttons and dialog (`formDialog`).
- Still old DOM: the textareas for recipes, the props tool's direction ring, the scene dialog's colour input, the "pick a start" dialog (`pickStart`).
- `shared/ui.css` keeps only what those and the stage and card layouts need.
- Every tool page below its header is a `workspace` (panels at the left and right with grips, the middle on the ground; widths kept per tool), its left panel a `library` (a search over tiles of everything the editor edits, filters between them; editors that make things list them there).
- Every preview of a thing that turns has the same controls (`turnView`: an arrow at each bottom corner with the tag between them, a drag, the arrow keys) with its extra view options (picture, animate, ground, wind, zoom) as a column of floating buttons at its top right (`viewTools`, the scene editor's look; a choice of several is a `list` choice).
- Every colour is chosen the same way: up to 16 with `choice(..., 'colors')`, a bar (a cell with an icon instead of a colour, reset or eraser, sits in the same bar), more in a colour field (`colorField`, which `choice` turns into by itself past 16: the chosen colour, a popup of swatches), any colour at all with `colorPicker` (a colour field opening an HSV picker).
- Panels, popups and the header are `C.panel`, a little darker than a button's paper, so buttons stand out; popups (`popover`) float over the page, so a scrolling panel does not clip them.
- `shared/game-ui.ts` keeps only the castaway games' HUD and bag slots and re-exports the kit.

### Saving

- **Tools save to the project, never to the device.** A tool reads its work from the project's files on every visit and **saves by itself** (`shared/autosave.ts`): half a second after a change is finished, never while a drag goes on and never just because something was opened or picked.
- There is no save button; the header shows Saved, Saving… or Not saved with the reason, and Ctrl+S saves at once.
- **Undo is the way back**, so every change a tool saves must be undoable, deleting too, across switching to another thing; undo saves as well and leaves the file as it was.
- "Revert to last commit" in the menu puts the files back from git.
- A file another tab saved is loaded again, or, with changes of its own here, asked about.
- A tool gives `topBar` a `saver`: `contentSaver(files)` for content files with `contentHistory` for undo (`commit()` after every change).
- A thing just rolled is a draft, in no file until it is named or added.
- Content files go through `engine/core/content.ts` (`readContent`, `writeContent`, `saveContent`, `contentSaver`, `contentHistory`, `contentList`): `parts.json`, `props.json`, `walls.json`, `objects.json`, `animals.json`, `flora.json`, `particles.json`, `characters.json`, `shop.json` in the game's `src/content/`, every painted `Art` in them saved as an image of the file's own sheet (`images/parts.png`, `props.png`, `walls.png`); the scene editor writes `scenes/*.json` itself.
- Links out of a tool go through `leaveTo`, which saves first.
- Browser storage (`readLocal`/`writeLocal` in `shared/files.ts`) holds only preferences (language, tool, zoom, panel widths, what is picked) and a player's saved game.
- The game reads the same files.
- Editors save into the project with `saveToProject(name, data)` (`shared/project.ts`): the dev server's `/__save` (`dev/content-plugin.ts`, added to the game's or this repo's `vite.config.ts`) writes `<content dir>/<name>.json`, `saveSheetToProject` an image sheet (`images/<name>.png` and its atlas), and `removeFromProject(name)` removes a file (a scene deleted or renamed).
- Each throws a `SaveError` with the reason when it could not; it can't save on a published site.
- None reloads the page, but each invalidates what it wrote, so the next visit reads it.
- Every request names the version of the file the page's work is based on (`versionOf`, `shared/json.ts`), and the server refuses with 409 when the file is another one by now, so two tabs never overwrite each other; only pages of the dev server itself may ask.
- Files are written with `compactJson` (short lists and objects on one line).

### The tools

- `wardrobe`, `parts`, `animals`, `props`, `objects`, `flora`, `walls`, `particles`: each makes the things of its name. `tools/objects/build-panel.ts` has the object panels the props tool reuses.
- `body`, the body workshop: the bare body as a skinned low-poly mesh seen from any angle (`engine/character/mesh-body.ts`), or from 3D primitives (`primitives.ts`), beside the puppet; it saves the sprites and `body-rig.json`.
- `images`: every image of every sheet, and the only place pixels are painted: the props, walls and parts tools keep theirs in their own sheets and open them there (`link.ts`).
  - `names.ts` what an image's name says, `sheets.ts` the sheets, the open image, saving and settings, `sprites.ts` an image's variants and layers, `pictures.ts` images drawn, `selection.ts` the selection, copy and paste, and undo, `figure.ts` the previews on a character. `underlay.ts` has the onion skins and guides, and the turning character a body part, hairstyle or garment is seen on (`figureOf`).
  - `main.ts` has the canvas, the tools and the panels.
- `scene`:
  - `prefs.ts` tools and settings, `store.ts` the scenes, the edited `world`, saving and the undo lists, `view.ts` canvas, camera and pointer, `people.ts`, `play.ts`, `open.ts` switching scenes and stepping through edits, `links.ts` ways between scenes, `desk.ts` where scenes lie, `desk-view.ts` the desk drawn, `thumbs.ts`.
  - The tools: `aim.ts` what the pointer is on, `cut.ts` the cutaway, `ground.ts` shaping and painting the ground, `place.ts` setting things down, `stroke.ts` a tool drawn over tiles (`apply`; Walls and Ways too), `borders.ts` resizing by the edges, `dock.ts` their buttons and the brush size.
  - What is placed: `selection.ts` what is selected, `markers.ts`, `things.ts` finding, moving, copying and removing.
  - `story.ts` the game's story in the scene: what stands at the markers at the quest chosen, its slider, what uses a marker, and the question before one in use is renamed or deleted. A game tells of it in `src/content/scene-editor.ts` (default export a `SceneStory`, `story-hook.ts`); without that file none of it shows.
  - The panels: `tool-options.ts` the inspector, `thing-options.ts` its fields for the selection and the marker list, `settings.ts` the scene's settings, making and renaming one, `scene-list.ts` the list at the left.
  - `input.ts` keyboard and gestures, `draw.ts` the loop, `main.ts` the bar and the page. A new tool: its id and icon in `prefs.ts`, its case in `apply` and `cannotEdit` (`stroke.ts`), its options in `tool-options.ts`, its texts in `i18n.ts`.
- The files of `images` and `scene` import only downwards, `main.ts` at the top. What a lower part asks of the page goes through `page` (`sheets.ts`, `store.ts`), which `main.ts` fills in. Shared state is an `export let` that only its own file changes, through a function (`setWorld`, `openImage`); the others read it.

## Games

A game vendors this repo as a git subtree in its own `engine/` folder (pinned by the game's `.engine-version`) and imports it through a Vite alias `@pixel`. The game's dev server also serves the editors at `/engine/tools/*` (F2 switches: a game leaves the address to come back to with `setReturn`, `shared/return.ts`, and opens the scene editor at a place with `?scene=<file>&at=<i>,<j>`), and the editors save into the game's `src/content/` through `shared/project.ts` and `dev/content-plugin.ts`. Anything any game could use belongs here; game rules and content stay in the game. Never import from a game in here.

## Conventions

- Pixels are only ever turned with RotSprite (`engine/core/rotsprite.ts`: `up8`, then `laid`), in steps of `TURN_STEP`: no nearest-pixel lookup of the plain picture, no canvas `rotate`.
- After changing or adding a clip in `core/poses.ts`, bake the game's rig again: `node engine/scripts/bake-rig.mjs src/content` from the game (or "Bake rig" in the body workshop).
- A new tool is a folder in `tools/` (its `index.html` with a root element of the tool's id, its `main.ts` ending in `editorPage({…}).start()`, `shared/page.ts`) and one entry in `shared/tools.ts`: the header's switcher, the start page, the site build and the browser check read that list. A picture for its card goes into `home/main.ts` (`PICTURES`), else its icon is shown. Published URLs follow the folder: `/tools/<name>/`.
- **Tools save to the project, never to the device**, by themselves; see *Saving* below.
- UI text is English and German via per-tool `i18n.ts` (the props, walls, parts and object pages write both inline with `L(en, de)` of `shared/lang.ts`); add both when adding strings. `tools/scene` also imports `plantName` from `tools/flora/i18n.ts`.
- Painted things are palette cells in a tone, never free colours (`engine/core/stamp.ts`). Freezing a catalogue prop or wall locks it in the project (`props.json`, `walls.json`); games also get the lock through scene files (`Scene.carried`) or `wallKind()`.
- What editors make (characters, scenes, props, walls, part edits) is project content, and can also be exported/imported as JSON files; anything read back must be validated (see `engine/world/scene.ts`).
- `docs/plan.md` and `docs/research.md` are history: they describe the removed 3D prototype and the `/lab/` comparison page, which are gone (git history only).
