import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, unlinkSync, writeFileSync } from 'node:fs';
import type { IncomingMessage, ServerResponse } from 'node:http';
import path from 'node:path';
import type { Plugin } from 'vite';
import { compactJson, versionOf } from '../shared/json.ts';
import { pngHeader, isPng } from '../shared/png.ts';
import { rawSheet } from './sheet-module.ts';

/** Only plain relative `a/b-c.json` names: no `..`, no absolute paths, no dot files. */
const NAME = /^[a-z0-9][a-z0-9._-]*(\/[a-z0-9][a-z0-9._-]*)*\.json$/i;
/** An image sheet, both its files at once: `images/<name>` stands for `images/<name>.png` and `images/<name>.json`. */
const SHEET = /^images\/[a-z0-9][a-z0-9-]*$/;
const MAX_BYTES = 8_000_000;

/** A refusal with the HTTP status it is told with. */
class Refused extends Error {
  status: number;
  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

/** The files a name stands for. */
const filesOf = (base: string, name: string): string[] =>
  (SHEET.test(name) ? [`${name}.png`, `${name}.json`] : [name]).map((n) => path.join(base, n));

/** The version of what a name holds now; `new` when there is no such file. */
function versionIn(base: string, name: string): string {
  const [first] = filesOf(base, name);
  if (!existsSync(first)) return 'new';
  try {
    return SHEET.test(name) ? versionOf(rawSheet(first)) : versionOf(JSON.parse(readFileSync(first, 'utf8')));
  } catch {
    return 'broken'; // half merged, say: no editor has loaded it, so none replaces it unasked
  }
}

/** The bytes each file of a name gets from what an editor sent, checked: `{ png, atlas }` for a sheet, else any JSON. */
function bytesOf(name: string, body: any): Buffer[] {
  if (!SHEET.test(name)) return [Buffer.from(compactJson(body))];
  const png = Buffer.from(String(body?.png ?? ''), 'base64');
  const head = isPng(png) ? pngHeader(new Uint8Array(png)) : null;
  if (!head || head.type !== 3 || head.depth !== 8) throw new Refused(400, 'not an 8-bit indexed PNG');
  const atlas = body.atlas, meta = atlas?.meta;
  if (!meta || meta.format !== 'I8' || !atlas.frames || !Array.isArray(meta.frameTags) || head.w !== meta.size?.w || head.h !== meta.size?.h) throw new Refused(400, 'not an atlas of that image');
  return [png, Buffer.from(compactJson(atlas))];
}

/** A file as the last commit has it; null when it is not in there. */
function committed(file: string): Buffer | null {
  try {
    return execFileSync('git', ['show', `HEAD:./${path.basename(file)}`], { cwd: path.dirname(file), maxBuffer: 64_000_000, stdio: ['ignore', 'pipe', 'ignore'] });
  } catch {
    return null;
  }
}

const bodyOf = (req: IncomingMessage) => new Promise<string>((resolve, reject) => {
  const parts: Buffer[] = [];
  let size = 0;
  req.on('data', (chunk: Buffer) => {
    if ((size += chunk.length) > MAX_BYTES) reject(new Refused(413, 'too big to save'));
    else parts.push(chunk);
  });
  req.on('end', () => resolve(Buffer.concat(parts).toString('utf8')));
  req.on('error', reject);
});

/**
 * Lets the editors save into the project while developing, so everything they make is a file in the game's repo to
 * commit. A game passes its content folder (`src/content`). Dev server only: the published build has no such endpoint
 * and `import.meta.env.DEV` is false there. `<name>` is `<file>.json`, or `images/<sheet>` for an image sheet.
 *
 * - `POST /__save/<name>` writes the JSON body (a sheet: `{ png (base64), atlas }`), `DELETE` removes the file.
 * - `GET /__save/<name>` tells `{ committed, changed }`: whether the last commit has it, and whether it differs from it.
 * - `POST /__save/<name>?revert` puts back what the last commit has.
 *
 * Writing needs the header `x-pixel-base`: the version (shared/json.ts) of the file the editor's work is based on. When
 * the file is not that any more (another tab, a git pull), nothing is written and the answer is 409, so two editors
 * never overwrite each other unasked; `*` overwrites on purpose. Every write is told to all open pages (`content:saved`).
 * Every request needs the header `x-pixel-save` (the page's own id) and must come from a page of this server: another
 * website open in the same browser can neither send that header nor pretend its origin.
 *
 * The editor already shows what it saved, so its own saves do not reload the page; an edit by hand still does.
 */
export function contentSave(options: { dir: string }): Plugin {
  const written = new Map<string, string>();
  /** Files the editors removed: their going does not reload the page either. */
  const removed = new Set<string>();
  let root = process.cwd();
  return {
    name: 'content-save',
    configResolved: (config) => void (root = config.root),
    // Vite 6 and later: called for files made, changed and removed. A folder read with import.meta.glob would otherwise
    // reload the page when the editor adds a file to it or removes one; last, so it comes after Vite's own glob update.
    hotUpdate: {
      order: 'post',
      handler({ type, file, read, modules, timestamp }) {
        // No update is sent to the page, but the modules are invalidated, so the next visit reads the file afresh (a new
        // file joins its folder's glob).
        const quiet = () => {
          for (const m of modules) this.environment.moduleGraph.invalidateModule(m, new Set(), timestamp, true);
          return [];
        };
        if (type === 'delete') return removed.has(file) ? quiet() : undefined;
        const text = written.get(file);
        if (text === undefined) return;
        return Promise.resolve(read()).then((now) => (now === text ? quiet() : undefined));
      },
    },
    // Older Vite: called for changed files only.
    handleHotUpdate({ file, read }) {
      if (removed.has(file) && !existsSync(file)) return [];
      const text = written.get(file);
      if (text === undefined) return;
      return Promise.resolve(read()).then((now) => (now === text ? [] : undefined));
    },
    configureServer(server) {
      const base = path.resolve(root, options.dir);
      const write = (file: string, bytes: Buffer) => {
        removed.delete(file);
        written.set(file, bytes.toString());
        mkdirSync(path.dirname(file), { recursive: true });
        writeFileSync(file, bytes);
      };
      const remove = (file: string) => {
        written.delete(file);
        removed.add(file);
        if (existsSync(file)) unlinkSync(file);
      };
      const handle = async (req: IncomingMessage): Promise<unknown> => {
        const tab = req.headers['x-pixel-save'];
        const origin = req.headers.origin;
        if (!tab || (origin && URL.parse(origin)?.host !== req.headers.host)) throw new Refused(403, 'only the editors of this server can save');
        const [rawName, query] = (req.url ?? '').split('?');
        const name = decodeURIComponent(rawName.slice(1));
        if (!NAME.test(name) && !SHEET.test(name)) throw new Refused(400, `not a file name: ${name}`);
        if (/^images\/.*\.json$/.test(name)) throw new Refused(400, 'an atlas is saved with its image');
        const files = filesOf(base, name);
        if (files.some((f) => !f.startsWith(base + path.sep))) throw new Refused(400, `not a file name: ${name}`);

        if (req.method === 'GET') {
          const old = files.map(committed);
          return { committed: old.every((b) => b), changed: files.some((f, i) => (existsSync(f) ? !old[i]?.equals(readFileSync(f)) : !!old[i])) };
        }
        let bytes: Buffer[] | null = null;
        if (req.method === 'POST' && query === 'revert') {
          const old = files.map(committed);
          if (!old.every((b) => b)) throw new Refused(404, `${name} is not in the last commit`);
          bytes = old as Buffer[];
        } else if (req.method === 'POST') bytes = bytesOf(name, JSON.parse(await bodyOf(req)));
        else if (req.method !== 'DELETE') throw new Refused(405, 'not a way to save');

        if (query !== 'revert') {
          const now = versionIn(base, name), from = req.headers['x-pixel-base'];
          if (from !== '*' && from !== now) throw new Refused(409, `${name} was changed elsewhere`);
        }
        files.forEach((f, i) => (bytes ? write(f, bytes[i]) : remove(f)));
        const version = versionIn(base, name);
        server.ws.send('content:saved', { name, version, tab });
        return { version };
      };
      server.middlewares.use('/__save', (req: IncomingMessage, res: ServerResponse) => {
        handle(req).then((answer) => {
          res.setHeader('content-type', 'application/json');
          res.end(JSON.stringify(answer));
        }, (error) => {
          res.statusCode = error instanceof Refused ? error.status : error instanceof SyntaxError ? 400 : 500;
          res.setHeader('content-type', 'text/plain; charset=utf-8');
          res.end(error instanceof Error ? error.message : String(error));
        });
      });
    },
  };
}
