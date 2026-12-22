// Saving an editor's work into the project (the dev server writes the file; see engine/dev/content-plugin.ts). Every
// function throws when it could not: a SaveError with the reason, to show as it is.
import { currentLang } from './lang.ts';

/** Whether saving into the project can work here: only the local dev server has the endpoint. */
export const canSaveToProject = (): boolean => import.meta.env.DEV;

/** Why a save did not happen. `conflict`: the file is not the one this page loaded any more. */
export class SaveError extends Error {
  conflict = false;
}

/** This page, among all that are open. */
const TAB = Math.random().toString(36).slice(2);
/**
 * Which version of each file this page's work is based on: as loaded, then as last saved. A name is `<file>.json`, or
 * `images/<sheet>` for a sheet (its PNG and atlas together). A file nobody told of is a new one.
 */
const bases = new Map<string, string | (() => string)>();
/** Says which version of a file the page loaded, as a function when it takes work to tell. */
export const loadedFile = (name: string, version: string | (() => string)): void => void (bases.has(name) || bases.set(name, version));
const baseOf = (name: string): string => {
  const base = bases.get(name) ?? 'new';
  if (typeof base === 'string') return base;
  const version = base();
  bases.set(name, version);
  return version;
};

/** Files another page saved since this one loaded them. */
const stale = new Set<string>();
/** Whether another page saved one of these files after this one loaded it. */
export const changedElsewhere = (owns: (name: string) => boolean): boolean => [...stale].some(owns);
import.meta.hot?.on('content:saved', ({ name, version, tab }: { name: string; version: string; tab: string }) => {
  if (tab === TAB) return;
  if (baseOf(name) === version) stale.delete(name);
  else stale.add(name);
});

const words = () => currentLang() === 'de'
  ? { server: 'Der Dev-Server antwortet nicht', local: 'Speichern geht nur mit dem lokalen Dev-Server', conflict: (f: string) => `${f} wurde anderswo geändert` }
  : { server: 'The dev server does not answer', local: 'Saving needs the local dev server', conflict: (f: string) => `${f} was changed elsewhere` };

async function ask(method: string, name: string, query = '', body?: unknown, overwrite = false): Promise<any> {
  const t = words();
  if (!canSaveToProject()) throw new SaveError(t.local);
  let response: Response;
  try {
    response = await fetch(`/__save/${name}${query}`, { method, headers: { 'content-type': 'application/json', 'x-pixel-save': TAB, 'x-pixel-base': overwrite ? '*' : baseOf(name) }, body: body === undefined ? undefined : JSON.stringify(body) });
  } catch {
    throw new SaveError(t.server);
  }
  if (response.ok) return response.json();
  const error = new SaveError(response.status === 409 ? t.conflict(name) : (await response.text()) || `${response.status} ${response.statusText}`);
  error.conflict = response.status === 409;
  throw error;
}
async function change(method: string, name: string, body: unknown, overwrite: boolean): Promise<void> {
  const { version } = await ask(method, name, '', body, overwrite);
  bases.set(name, version);
  stale.delete(name);
}

/** Saves `data` as `name` (`scenes/cove.json`) in the game's content folder. `overwrite`: even if it was changed elsewhere. */
export const saveToProject = (name: string, data: unknown, overwrite = false): Promise<void> => change('POST', name, data, overwrite);

/** Saves a sheet: `images/<name>.png` (8-bit indexed) and its atlas `images/<name>.json`, both or neither. */
export async function saveSheetToProject(name: string, png: Uint8Array, atlas: unknown, overwrite = false): Promise<void> {
  let binary = '';
  for (let i = 0; i < png.length; i += 0x8000) binary += String.fromCharCode(...png.subarray(i, i + 0x8000));
  await change('POST', `images/${name}`, { png: btoa(binary), atlas }, overwrite);
}

/** Removes `name` from the game's content folder (a scene deleted, or saved under a name it no longer has). */
export const removeFromProject = (name: string, overwrite = false): Promise<void> => change('DELETE', name, undefined, overwrite);

/** Whether the last commit has a file, and whether the file differs from it. */
export const committedState = (name: string): Promise<{ committed: boolean; changed: boolean }> => ask('GET', name);
/** Puts a file back as the last commit has it. The page still shows its own: load it again. */
export const revertToCommit = async (name: string): Promise<void> => void (await ask('POST', name, '?revert'));
