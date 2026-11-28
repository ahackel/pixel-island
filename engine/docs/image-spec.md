# Images: one format, one editor

Status: **draft, agreed in an interview on 2026-11-28; not implemented yet.** Open points are listed at the end.

Today hand-drawn pixel pictures live in several places and formats: the 9×9 icons in `ui/icons.json` (+ a game's
`src/content/icons.json`), the game's bag and ground pictures as letter rows with hex legends inside TypeScript
(`src/things.ts`, `fire.ts`, `fishing.ts`, `pictures.ts`), wardrobe items drawn by the model in
`engine/character/data/sprite-*.json`, and the eyes, mouths and brows in `face-shapes.json`. Each has its own editor or none.

This spec replaces them with **one image format** (indexed PNG sprite sheets with a JSON atlas) and **one editor**
(`tools/images`, replacing `tools/icons`) that lists and edits every image of the game.

Out of scope: the rule-drawn things (plants, animals, objects, terrain, walls, recipe and shell wardrobe items) and the
paint-overs of props and walls; those keep their editors. Wardrobe items in the `recipe` and `shell` formats are rules, not
pixels, and stay as they are, and so do the parts editor's hand edits over compiled items (see open point 1).

## Goals

- Small files and fast loading.
- A standard format that other tools can open and preview: macOS Preview and Finder, Aseprite, a browser, GitHub.
- Future-proof: nothing that only this code can read.
- Named colours, so one change to the palette changes every image that uses it, and so the game can swap colours at runtime
  (a player's clothes).
- Many small images per file (sprite sheets), not one file each.

## The format

A **sheet** is two files with the same name side by side:

```
icons.png    8-bit indexed PNG: every image of the sheet, packed
icons.json   the atlas: where each image is, its frames, points and named colours
```

### The PNG

- Colour type 3 (indexed), bit depth 8, one `PLTE` of at most 256 entries for the whole sheet, a `tRNS` chunk making
  **index 0 fully transparent**. Every other index is opaque.
- No other chunks are needed or read. Anything else in the file is ignored and not kept when the editor saves.
- Each palette entry holds the colour that index shows **today**. Other tools show the sheet correctly from that alone.
  For a named slot (below) the game ignores the stored colour and uses the palette's current colour for that name. The
  editor writes the current colour on every save, so the PNG stays a true preview.

### The atlas JSON

It uses the "hash" layout that Aseprite and TexturePacker write, so their readers understand the parts they know, with this
format's additions under `meta`.

```jsonc
{
  "frames": {
    // one entry per frame: "<image> <frame>", frames counted from 0
    "torch 0": { "frame": { "x": 0, "y": 0, "w": 7, "h": 9 }, "duration": 125 },
    "torch 1": { "frame": { "x": 7, "y": 0, "w": 7, "h": 9 }, "duration": 125 },
    "coconut 0": { "frame": { "x": 14, "y": 0, "w": 8, "h": 6 }, "duration": 100 }
  },
  "meta": {
    "app": "pixel-engine images",
    "version": "1",
    "image": "items.png",
    "format": "I8",
    "size": { "w": 64, "h": 32 },
    // one tag per image: its frames, in order
    "frameTags": [
      { "name": "torch", "from": 0, "to": 1, "direction": "forward" },
      { "name": "coconut", "from": 2, "to": 2, "direction": "forward" }
    ],
    // points of an image, in its frame's own pixels (same in every frame)
    "slices": [
      { "name": "torch/foot", "keys": [{ "frame": 0, "bounds": { "x": 3, "y": 8, "w": 1, "h": 1 } }] },
      { "name": "torch/fx", "keys": [{ "frame": 0, "bounds": { "x": 3, "y": 0, "w": 1, "h": 1 } }] }
    ],
    // ---- this format's own additions ----
    // palette index -> named colour; indices not listed keep the PNG's own colour (a fixed hex)
    "names": { "1": "wood", "2": "wood-", "3": "wood+", "7": "ui.ink" },
    // per image: the data the game needs besides pixels (kept as is by the editor, shown as fields where it knows them)
    "images": {
      "torch": { "fps": 8, "data": { "hold": "pole" } },
      "coconut": { "fps": 0, "data": { "pick": [5, 2] } }
    }
  }
}
```

Rules:

- **Every image is a horizontal strip of frames of one size.** Frame *n* lies right of frame *n − 1* in the sheet.
  The atlas still lists every frame's rectangle, so readers don't need to know this.
- An image's name is unique in its sheet: lower case letters, digits and `-`. Frame keys are `"<name> <n>"`.
- `duration` (ms per frame) is written for other tools and comes from `images.<name>.fps` (0 or a single frame: 100).
- Points are 1×1 slices named `<image>/<point>`, with one key at frame 0 (they hold for every frame). Known points:
  `foot` (where it stands on the ground: the pivot), `fx` (where a particle system is attached). The editor can add others
  by name. An image with no `foot` stands at its bottom middle.
- `meta.names` is the only place names live. Pixels only store indices.
- What the game must not lose but the format doesn't define goes in `images.<name>.data`.

### Named colours

A named colour is a string:

- `wood`, `wood-`, `wood+`: a palette key in its base, shade (`-`) or light (`+`) tone. This is the same code
  `engine/core/stamp.ts` already writes in `Art` legends.
- `ui.ink`, `ui.paper`, …: the UI theme's paint (today `PAINT` in `ui/theme.ts`), so icons are named colours too.
- `face.ink`, `face.eye`, `face.white`, `face.mouth`, `face.skin-`, `face.brow`: the roles of a face stamp (today the letters
  `I C T M % e`). They are resolved for each character when its face is built.

Each name is **one entry**: a ramp is three names (`wood`, `wood-`, `wood+`), not one.

**Where names are defined.** The engine's master palette (`engine/core/palette.ts`) and theme define the engine's names. A
game may add names and override their colours in `src/content/palette.json`:

```jsonc
{ "coconut": "#7a4a24", "coconut-": "#4e2e16", "ui.ink": "#2b2133" }
```

A name the palette doesn't know is an error the check script reports. Loading falls back to the PNG's stored colour.

**Swapping colours at runtime.** Drawing an image takes an optional swap, `{ red: 'blue' }`, applied to names before
colours are looked up. `red` → `blue` also turns `red-` → `blue-` and `red+` → `blue+`. This replaces `recolor()` in
`catalog.ts` for drawn items.

**Free colours.** A palette index with no name is a fixed hex colour. It is allowed in every sheet; the editor marks it, and
offers to turn it into a name. The wardrobe sheet only allows named colours, because players swap them (the check
script enforces this).

### Sheets

| Sheet | Where | What | Frames |
| --- | --- | --- | --- |
| `icons` | engine `ui/images/`, game `src/content/images/` | the 9×9 UI and quest icons | 1 |
| `items` | game `src/content/images/` | bag items, held tools, things on the ground | 1 or more (torch flames) |
| `wear` | engine `engine/character/images/` | wardrobe items drawn in the `sprite` format | the drawn views in a fixed order (below) |
| `faces` | engine `engine/character/images/` | eyes, mouths, brows | the states, in a fixed order (below) |

A game's sheet of the same name **adds to and overrides the engine's by image name**, the way `src/content/icons.json` does
today. The editor saves into the game's copy; the `engine-promote` skill moves it into the engine.

**Packing.** `icons` is a fixed grid of 9×9 cells, 16 per row, in name order. Other sheets are packed in rows (tallest
first, then by name) at most 256 pixels wide. The editor repacks a sheet on every save, so the packing is always stable for
the same content and small changes stay small.

**Wear frame order.** A wardrobe image's frames are its drawn views in the order the item format defines them (front, back;
then any further drawn views from `VIEW_WORDS` in `character/parts.ts`). Its slot, name and other fields go in
`images.<name>.data`. **The old `sprite-*.json` grids are converted once and removed; nothing keeps reading the old format.**

**Face frame order.** One image per view and shape: `eyes-<view>-<shape>` with the frames in `EYE_STATES` order,
`mouths-<view>` in mood order, `brows-<view>-<style>` in `BROW_STATES` order (all in `character/base.ts`). Frame size is
the region size in `FACE_REGIONS`.

## Loading

The game draws pictures synchronously while its modules load (for example `const COCO = picture(...)`), and tests run in
plain Node. So sheets are **decoded at build time** and nothing extra is fetched while the game runs:

- A Vite plugin (in `engine/dev/`) turns `import items from './images/items.png?sheet'` into a module that exports the
  decoded sheet: its size, indices as a base64 `Uint8Array`, the palette, and the atlas. The sheet module is loaded once and
  shared by every image in it.
- The Node test loader (`scripts/pixel-alias.mjs`, and the engine's own) gets the same `?sheet` hook, decoding with
  `node:zlib`.
- The engine API, in `engine/core/images.ts` (no DOM, so tests can use it):

```ts
interface Sheet { w: number; h: number; pixels: Uint8Array; palette: string[]; names: Record<number, string>; images: Record<string, ImageInfo> }
interface ImageInfo { name: string; w: number; h: number; frames: number; fps: number; points: Record<string, { x: number; y: number }>; data: Record<string, unknown> }
/** All the sheets of a name, engine's then game's, laid over by image name. */
function sheet(name: 'icons' | 'items' | 'wear' | 'faces' | string): Sheet;
/** One frame as a picture: colours looked up through the palette, `swap` applied to names first. */
function picture(sheet: Sheet, image: string, frame?: number, swap?: Record<string, string>): Picture & { w: number; h: number; foot: { x: number; y: number } };
/** One frame as palette cells, for the puppet and stamps. */
function cells(sheet: Sheet, image: string, frame?: number): Grid;
```

- A PNG reader and writer for 8-bit indexed images (`shared/png.ts`, no dependency): inflate and deflate with
  `DecompressionStream`/`CompressionStream` in the browser and `node:zlib` in Node, CRC-32, filters on read, filter 0 on
  write.

## Saving

The dev server's save endpoint (`engine/dev/content-plugin.ts`) learns to write a sheet: `POST /__save/images/<name>.png`
with the PNG as the body and `POST /__save/images/<name>.json` with the atlas. The server checks the PNG's signature,
`IHDR` (indexed, 8 bit), and that the atlas parses and matches the PNG's size. `shared/project.ts` gets
`saveSheetToProject(name, png, atlas)`. Like today, the editor's own saves don't reload the page, and saving is dev server only.

## The editor: `tools/images`

Replaces `tools/icons` (removed, along with `ui/icons.json` once converted). Built from `ui/components.ts` like the other
tools, and its text in English and German.

- **Left, the library.** Images grouped by sheet (Icons, Items, Wear, Faces), each a tile showing frame 0, with search.
  Images the game overrides are marked as the game's.
- **Middle, the canvas.** The shared pixel editor (`tools/paint/pixel-editor.ts`, extended): pencil, eraser, fill, picker,
  line, rectangle, grid, mirror, zoom. All frames are shown side by side as one strip, so you can paint across them. Under it:
  an **animation preview** playing the frames at the image's fps, with play/pause and the fps. For wear, the body is drawn
  faintly underneath as an onion skin. For faces, the head region is shown underneath.
- **Right, the inspector.**
  - Name (rename), size (grow and trim, keeping frames aligned; icons are fixed at 9×9) and frame count (adding a frame copies
    the last one).
  - Points: `foot`, `fx`, others by name, set by clicking on the canvas.
  - The sheet's colours: its named colours and its free colours as swatches (`choice(..., 'colors')` or `colorField` past 16).
    You can add a colour from the master palette (named) or from `colorPicker` (free), change a free colour's hex, give
    it a name, or remove one nothing uses. Changing a colour changes it for every image in the sheet that uses it.
  - Known `data` fields as fields. Anything else is shown read-only.
- **Actions:** new image, copy, delete, undo and redo (`shared/history.ts`), and **Save** (the whole sheet, as the icon editor
  does today, with the same saved/unsaved mark).
- The palette is one per sheet with at most 255 colours. The editor refuses to add a 256th and says so.

The wardrobe's face shape editor (`tools/wardrobe/shapes.ts`) and the icon editor are replaced by this tool. The wardrobe
keeps its preview of moods and links to the faces in `tools/images`.

## Converting what exists

Done once by a script (`engine/scripts/to-sheets.mjs`). The old data and the code that read it are removed in the same
change. **The engine keeps no compatibility with the old formats.** Other games pick this up when they upgrade the engine;
the upgrade notes say so.

1. **Icons:** `ui/icons.json` and `src/content/icons.json` become the `icons` sheets. `ICONS` becomes a view over the sheet,
   so callers keep working while they are moved over.
2. **Items:** the letter rows and hex legends in `src/things.ts`, `fire.ts`, `fishing.ts` and `pictures.ts` become the game's
   `items` sheet. Their foot points and `fx` become slices, and data such as pick radius and how a tool is held goes into
   `data` where the code doesn't already keep it. Pictures that code builds (torch flames, the blanket's stripes, fish from a
   grid) are **baked**: drawn once into plain frames, and the code that built them is removed. Hex colours stay free colours.
   Turning them into names is left for later, one at a time in the editor.
3. **Wear:** each `sprite`-format item in `engine/character/data/sprite-*.json` becomes an image in the engine's `wear`
   sheet; its legend becomes named colours (all named; it is already palette keys). `catalog.ts` and `items.ts` read the sheet.
   `scripts/make-specs.mjs` and the model's spec (`docs/specs/spec-sprite.md`) still ask the model for letter grids: an import
   step turns its answer into sheet images (see open point 2).
4. **Faces:** `face-shapes.json` (engine and game) becomes the `faces` sheets with the `face.*` role names. `FACE_SHAPES` is
   built from it, and the content plugin's `face-shapes.json` validator is removed.

**Proof nothing changed.** Before each conversion, a script renders every affected picture (icons; bag slots and ground
things; every wardrobe item in every view and clip via `scripts/sheet.mjs` and the turntable; every face state) into PNGs.
After it, the same script runs again and the two sets must be **identical pixel for pixel**, except where a bake is meant
to change something (reported and approved one by one). The existing checks (`check-all`, `parts-check`,
`turntable-check`, `animal-frames-check`, `npm test`, `npm run build`) must pass.

## Checks

`engine/scripts/images-check.mjs`, also run by `check-all`:

- every sheet's PNG is 8-bit indexed with index 0 transparent and matches its atlas (size, frames inside the image,
  frame sizes equal within an image, one tag per image, no overlapping images);
- every named index is a name the palette knows, and the `wear` sheet has no free colours;
- every image the code asks for exists (by name, in the sheet it is asked of);
- reading and then writing a sheet gives the same bytes.

## Phases

Each phase is its own commit (or a few), and leaves the game and every check working.

1. **Format:** `shared/png.ts`, `engine/core/images.ts`, the `?sheet` Vite plugin and the Node hook, `palette.json`, the save
   endpoint, `images-check.mjs`, with tests. Nothing uses it yet.
2. **Editor on icons:** `tools/images` with the library, canvas, frames, preview and inspector; icons converted and
   `tools/icons` removed; added to `vite.config.ts`, `shared/tools.ts`/`shell.ts` `TOOLS` and the start page.
3. **Items:** the game's pictures converted and baked; the before/after comparison passes.
4. **Wear and faces:** converted. The catalogue, the puppet, the parts and wardrobe tools, and the bake and turntable scripts
   read the sheets; the face shape editor is removed; the comparison passes.
5. **Promote:** the engine part moves into pixel-engine with `engine-promote`.

## Open points

1. **The parts editor's hand edits** (per catalogue id, kept on the device and in `store/`) paint over compiled stamps,
   including views and strips that are worked out, not drawn. Leave them as they are (this spec's assumption), or fold the
   edits of `sprite` items into the `wear` sheet?
2. **Model-generated wear:** the model keeps writing letter grids (it reads and writes text far better than PNG), and an
   import step adds its answer to the `wear` sheet. Confirm, or should `data/` keep the model's raw answers as history?
3. **Where game names live:** `src/content/palette.json` as above, or inside each sheet's atlas (simpler, but a name could
   then mean different colours in different sheets)?
4. **Icons in the game palette:** the UI theme's `PAINT` colours become `ui.*` names. Should a game be able to override
   them (retheme the UI), or are they fixed by the engine?
