// What the editors make, kept as the project's files (docs/image-spec.md, Tools save to the project): JSON in the game's
// `src/content/`, read on every visit with import.meta.glob, so a change made outside the editor (a git revert, a pull)
// always shows. An editor changes it in memory (`writeContent`); its page writes what changed by itself (shared/autosave.ts
// with `contentSaver`), and undo (`contentHistory`) takes it back, in the file too. Nothing is kept on the device. The game
// reads the same files.
//
// Painted pixels in a file (every `Art` of engine/core/stamp.ts in it) are saved as an image sheet of the same name
// (`images/<name>.png`): the JSON keeps `{ "image": "<name>" }` in each one's place, and reading puts the art back.
import type { Art } from './stamp.ts';
import { gameRawSheet, pack, readSheet, NAME, type Img } from './images.ts';
import { encodePngInBrowser } from '../../shared/png.ts';
import type { Saver } from '../../shared/autosave.ts';
import { pressNow } from '../../shared/gesture.ts';
import { history } from '../../shared/history.ts';
import { versionOf } from '../../shared/json.ts';
import { loadedFile, removeFromProject, saveSheetToProject, saveToProject } from '../../shared/project.ts';

/** The project's content files as they were when the page loaded, by file name (`props.json`). Empty under plain Node. */
const files: Record<string, unknown> = {};
try {
  for (const [path, value] of Object.entries(import.meta.glob('/src/content/*.json', { eager: true, import: 'default' }))) {
    const file = path.slice(path.lastIndexOf('/') + 1);
    files[file] = value;
    loadedFile(file, () => versionOf(value));
  }
} catch { /* plain Node has no import.meta.glob */ }

/** What an editor changed this visit, by file name; saved or not. Null: the file is to go. */
const live = new Map<string, unknown>();
/** The JSON of each file as the project holds it now: as loaded, then as last saved. */
const saved = new Map<string, string>();

const isArt = (v: any): v is Art => !!v && typeof v === 'object' && typeof v.w === 'number' && typeof v.h === 'number' && typeof v.ox === 'number' &&
  typeof v.oy === 'number' && !!v.legend && typeof v.legend === 'object' && Array.isArray(v.views);
const isRef = (v: any): v is { image: string } => !!v && typeof v === 'object' && typeof v.image === 'string' && Object.keys(v).length === 1;

/** A file's value with every `{ image }` put back as the art of its sheet's image (a missing image: left out). */
function withArt(value: unknown, sheetName: string): unknown {
  const raw = gameRawSheet(sheetName);
  const images = raw ? readSheet(raw, 'game').images : {};
  const walk = (v: any): any => {
    if (isRef(v)) return images[v.image] ? artOfImg(images[v.image]) : undefined;
    if (Array.isArray(v)) return v.map(walk);
    if (v && typeof v === 'object') return Object.fromEntries(Object.entries(v).map(([k, x]) => [k, walk(x)]).filter(([, x]) => x !== undefined));
    return v;
  };
  return walk(value);
}

/** A file's value with every art taken out as an image, named by where it is (an array's element by its `id`); `paths` says where each was. */
function withoutArt(value: unknown): { json: unknown; images: Img[]; paths: string[][] } {
  const images: Img[] = [];
  const paths: string[][] = [];
  const used = new Set<string>();
  const nameOf = (path: string[]) => {
    const base = path.join('.').toLowerCase().replace(/[^a-z0-9.-]+/g, '-').replace(/^[^a-z0-9]+/, '') || 'art';
    let name = base, n = 1;
    while (used.has(name) || !NAME.test(name)) name = `${base}-${++n}`;
    used.add(name);
    return name;
  };
  const walk = (v: any, path: string[]): any => {
    if (isArt(v)) {
      const img = imgOfArt(nameOf(path), v);
      images.push(img);
      paths.push(path);
      return { image: img.name };
    }
    if (Array.isArray(v)) return v.map((x, i) => walk(x, [...path, typeof x?.id === 'string' ? x.id : String(i)]));
    if (v && typeof v === 'object') return Object.fromEntries(Object.entries(v).map(([k, x]) => [k, walk(x, [...path, k])]));
    return v;
  };
  return { json: walk(value, []), images, paths };
}

/** Where each art of a content file is (as `withoutArt` walks it, an array's element by its `id`) and the image it is saved as. */
export function artImages(file: string): { name: string; path: string[] }[] {
  const value = live.has(file) ? live.get(file) : file in files ? withArt(files[file], sheetOf(file)) : null;
  const { images, paths } = withoutArt(value);
  return images.map((img, i) => ({ name: img.name, path: paths[i] }));
}
/** The image an art at `path` of a content file is saved as. */
export const artImage = (file: string, path: string[]): string | undefined => artImages(file).find((a) => a.path.join('/') === path.join('/'))?.name;

/** Art as an image: its views as frames, its pivot as the `foot` point, its legend's codes as palette names. */
export function imgOfArt(name: string, art: Art): Img {
  const colors = [{ hex: '#000000' }] as Img['colors'];
  const slot = new Map<string, number>();
  const px = new Uint8Array(art.w * art.views.length * art.h);
  art.views.forEach((rows, f) => rows.forEach((row, y) => [...row].forEach((ch, x) => {
    const code = art.legend[ch];
    if (!code || x >= art.w || y >= art.h) return;
    let i = slot.get(code);
    if (i === undefined) slot.set(code, (i = colors.push({ hex: '#000000', name: code }) - 1));
    px[y * art.w * art.views.length + f * art.w + x] = i;
  })));
  return { name, w: art.w, h: art.h, frames: art.views.length, fps: 0, points: { foot: { x: art.ox, y: art.oy } }, data: {}, px, colors, palette: 'game', from: 'game' };
}
/** An image as art: its frames as views, its `foot` as the pivot. Free colours are left out (art is palette cells only). */
export function artOfImg(img: Img): Art {
  const CHARS = 'abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789#$%&*+=?@^~';
  const legend: Record<string, string> = {};
  const charOf = img.colors.map((c, i) => {
    if (!i || !c.name) return '.';
    const ch = CHARS[Object.keys(legend).length] ?? '.';
    legend[ch] = c.name;
    return ch;
  });
  const stride = img.w * img.frames;
  const views = Array.from({ length: img.frames }, (_, f) => Array.from({ length: img.h }, (_, y) =>
    Array.from({ length: img.w }, (_, x) => charOf[img.px[y * stride + f * img.w + x]] ?? '.').join('')));
  const foot = img.points.foot ?? { x: Math.floor(img.w / 2), y: img.h - 1 };
  return { w: img.w, h: img.h, ox: foot.x, oy: foot.y, legend, views };
}

/** Which sheet holds a file's pixels: the file's own name (`props.json`, the `props` sheet). */
const sheetOf = (file: string) => file.replace(/\.json$/, '');

/** The JSON of a file as the project holds it now, its art put back; `null` when there is no such file. */
function savedText(file: string): string {
  let text = saved.get(file);
  if (text === undefined) saved.set(file, (text = JSON.stringify(file in files ? withArt(files[file], sheetOf(file)) : null)));
  return text;
}

/** A content file's value: as changed this visit, else as the project holds it (its art put back), else `fallback`. A copy. */
export function readContent<T>(file: string, fallback: T): T {
  const value = live.has(file) ? structuredClone(live.get(file)) : file in files ? JSON.parse(savedText(file)) : null;
  return (value ?? fallback) as T;
}

/** Changes a content file in memory (its page saves it by itself). Null: there is no such file any more. */
export function writeContent(file: string, value: unknown): void {
  live.set(file, structuredClone(value));
}

/** Whether a content file was changed and not saved. */
export const contentChanged = (file: string): boolean => live.has(file) && JSON.stringify(live.get(file)) !== savedText(file);

/**
 * Writes the changed ones of these content files into the project: the JSON, and its art as the file's sheet. Throws a
 * SaveError when one could not be written. What is changed while this runs stays unsaved.
 */
export async function saveContent(names: string[], overwrite = false): Promise<void> {
  for (const file of names) {
    if (!contentChanged(file)) continue;
    const value = live.get(file);
    const text = JSON.stringify(value);
    if (value === null) await removeFromProject(file, overwrite);
    else {
      const { json, images } = withoutArt(value);
      // The image editor paints these pixels: the sheet is written only when the art itself changed here (frozen, dropped, a view added).
      const before = withoutArt(JSON.parse(savedText(file))).images;
      if (images.length && JSON.stringify(images) !== JSON.stringify(before)) {
        const packed = pack(sheetOf(file), 'game', images);
        await saveSheetToProject(sheetOf(file), await encodePngInBrowser(packed), packed.atlas, overwrite);
      }
      await saveToProject(file, json, overwrite);
    }
    saved.set(file, text);
  }
}

/** How a page saves the content files it edits (shared/autosave.ts). */
export function contentSaver(names: string[]): Saver {
  const own = names.flatMap((n) => [n, `images/${sheetOf(n)}`]);
  return { unsaved: () => names.some(contentChanged), save: (overwrite) => saveContent(names, overwrite), owns: (name) => own.includes(name), files: () => own };
}

/**
 * Undo over everything a page keeps in these content files, so a deleted or renamed thing comes back like a changed one.
 * `view` is what the page shows besides (which thing is picked, a draft no file holds yet): it comes back with a step but
 * is no step by itself. After an undo `show` puts the page in that view and reads the files again. `draft` is something
 * being made that no file holds yet: changing it is a step too.
 */
export function contentHistory<V>(names: string[], view: () => V, show: (view: V) => void, draft?: { get: () => unknown; set: (value: any) => void }) {
  return history<{ files: unknown[]; draft: unknown }, V>(
    () => ({ files: names.map((n) => (live.has(n) ? live.get(n) : n in files ? JSON.parse(savedText(n)) : null)), draft: draft?.get() ?? null }),
    (value) => {
      names.forEach((n, i) => { if (JSON.stringify(value.files[i]) !== JSON.stringify(readContent(n, null))) writeContent(n, value.files[i]); });
      draft?.set(value.draft);
    },
    { view, show, press: pressNow },
  );
}

/** The named things a tool keeps in a content file: a list of `{ id, name, [field] }`, each value checked by `clean`. */
export function contentList<K extends string, T>(file: string, field: K, clean: (raw: unknown) => T): ({ id: string; name: string } & Record<K, T>)[] {
  const list = readContent<unknown>(file, []);
  if (!Array.isArray(list)) return [];
  return list
    .filter((s) => s && typeof s.id === 'string' && typeof s.name === 'string')
    .map((s) => ({ id: s.id, name: s.name.slice(0, 40), [field]: clean(s[field]) }) as { id: string; name: string } & Record<K, T>);
}
