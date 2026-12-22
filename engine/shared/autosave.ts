// Every tool saves by itself: a moment after a change is finished it is written into the project (the dev server writes
// the file, shared/project.ts), and undo is the way back. This is the one place that decides when to save, says how it
// went, asks what to do when a file was changed elsewhere, and guards leaving the page. A tool only says what it keeps
// (`Saver`), through the header (shell.ts topBar, ui/page.ts uiPage).
import { pressNow } from './gesture.ts';
import { currentLang, fill } from './lang.ts';
import { canSaveToProject, changedElsewhere, committedState, revertToCommit, SaveError } from './project.ts';
import { confirmDialog, leaveDialog, pixelButton, toast } from '../ui/components.ts';

/** What a tool keeps in the project. Files are named as in shared/project.ts. */
export interface Saver {
  /** Whether anything is changed that no file holds yet. Asked a few times a second. */
  unsaved: () => boolean;
  /** Writes what changed; throws a SaveError when it could not. `overwrite`: also over a file changed elsewhere. */
  save: (overwrite: boolean) => Promise<void>;
  /** Whether a file is one this tool shows and saves: when another page saves it, this one loads it again. */
  owns: (name: string) => boolean;
  /** The files of what is being edited now, for "Revert to last commit". */
  files: () => string[];
}

const WORDS = {
  en: {
    saved: 'Saved', saving: 'Saving…', failed: 'Not saved', kept: 'Not kept', local: 'Changes made here are gone when you leave: saving needs the local dev server.', retry: 'Try again',
    conflict: '{why}, in another tab or outside the editor. Load that version (your last changes here are lost) or keep yours (it replaces that one)?', theirs: 'Load it', mine: 'Keep mine', later: 'Decide later',
    leaveFailed: 'Your last changes are not saved: {why}', leave: 'Leave without them', stay: 'Stay', leaveLocal: 'Leave? Your changes are not kept here.',
    revert: 'Put back as in the last commit: {files}? Everything changed there since is lost, and undo cannot bring it back.', same: 'Nothing to revert: {files} as in the last commit', unknown: 'Nothing to revert to: {files} not in the last commit yet',
  },
  de: {
    saved: 'Gespeichert', saving: 'Speichert…', failed: 'Nicht gespeichert', kept: 'Nicht behalten', local: 'Änderungen sind beim Verlassen weg: Speichern geht nur mit dem lokalen Dev-Server.', retry: 'Nochmal versuchen',
    conflict: '{why}, in einem anderen Tab oder außerhalb des Editors. Diese Fassung laden (deine letzten Änderungen hier gehen verloren) oder deine behalten (sie ersetzt die andere)?', theirs: 'Laden', mine: 'Meine behalten', later: 'Später',
    leaveFailed: 'Deine letzten Änderungen sind nicht gespeichert: {why}', leave: 'Ohne sie verlassen', stay: 'Bleiben', leaveLocal: 'Verlassen? Deine Änderungen werden hier nicht behalten.',
    revert: 'Auf den letzten Commit zurücksetzen: {files}? Alles, was dort seither geändert wurde, geht verloren, auch Rückgängig holt es nicht zurück.', same: 'Nichts zurückzusetzen: {files} wie im letzten Commit', unknown: 'Kein Stand zum Zurücksetzen: {files} noch nicht im letzten Commit',
  },
};
const t = (key: keyof typeof WORDS.en, values?: Record<string, string>) => fill(WORDS[currentLang()][key], values);

/** How long after the last touch or key a change counts as finished, and how often to look, in ms. */
const PAUSE = 500, LOOK = 250;
/** How long to wait before trying again by itself after a save failed (the dev server may be restarting). */
const AGAIN = 5000;

let saver: Saver | null = null;
let error: SaveError | null = null;
let failedAt = 0;
let running: Promise<boolean> | null = null;
/** The page is going away on purpose: nothing is saved or asked any more. */
let leaving = false;
let asking = false;
let touched = 0;
const status = typeof document === 'undefined' ? null : Object.assign(document.createElement('span'), { className: 'usave' });
let shown = '';

const dirty = () => !!saver && saver.unsaved();
const reason = (e: unknown) => (e instanceof SaveError ? e : new SaveError(e instanceof Error ? e.message : String(e)));

function show(): void {
  if (!status || !saver) return;
  const state = !canSaveToProject() ? (dirty() ? 'kept' : '') : error ? 'failed' : running || dirty() ? 'saving' : 'saved';
  const key = `${state}|${error?.message ?? ''}|${currentLang()}`;
  if (key === shown) return;
  shown = key;
  status.dataset.state = state;
  status.title = state === 'failed' ? `${t('failed')}: ${error!.message}` : state === 'kept' ? t('local') : '';
  const text = Object.assign(document.createElement('span'), { className: 'usave__text', textContent: state === 'failed' ? `${t('failed')}: ${error!.message}` : state ? t(state as 'saved') : '' });
  status.replaceChildren(text, ...(state === 'failed' ? [pixelButton(t('retry'), { icon: 'save', words: t('retry'), flat: true }, () => void saveNow(true))] : []));
}

/** Loads the page again as the files are now. */
function reload(): void {
  leaving = true;
  location.reload();
}

/** Saves what changed, now. Resolves to whether nothing is left unsaved for want of trying. `ask`: also asks about a conflict put off before. */
export async function saveNow(ask = false): Promise<boolean> {
  if (running) { await running; }
  if (!saver || leaving || !dirty()) return true;
  if (!canSaveToProject()) return false;
  running = write(false).finally(() => { running = null; show(); });
  show();
  const ok = await running;
  if (!ok && error?.conflict && ask) await askConflict();
  return !error;
}
async function write(overwrite: boolean): Promise<boolean> {
  try {
    await saver!.save(overwrite);
    error = null;
    return true;
  } catch (e) {
    error = reason(e);
    failedAt = performance.now();
    return false;
  }
}
async function askConflict(): Promise<void> {
  if (asking || !error) return;
  asking = true;
  const answer = await leaveDialog(t('conflict', { why: error.message }), { save: t('mine'), dont: t('theirs'), cancel: t('later') });
  asking = false;
  if (answer === 'leave') return reload();
  if (answer === 'save') {
    running = write(true).finally(() => { running = null; show(); });
    await running;
  }
}

function look(): void {
  if (!saver || leaving || running || asking) return;
  const now = performance.now();
  const quiet = pressNow() === null && now - touched >= PAUSE;
  if (dirty()) {
    if (canSaveToProject() && quiet && (!error || (!error.conflict && now - failedAt > AGAIN))) void saveNow(true);
  } else {
    error = null; // undone, or saved after all
    if (quiet && canSaveToProject() && !document.querySelector('.umodal') && changedElsewhere(saver.owns)) return reload();
  }
  show();
}

/** Goes to another page once everything is saved; when that fails, asks first. For every link inside a tool. */
export async function leaveTo(href: string): Promise<void> {
  settle();
  const go = () => { leaving = true; location.href = href; };
  if (!dirty()) return go();
  if (!canSaveToProject()) return void ((await confirmDialog(t('leaveLocal'))) && go());
  while (!(await saveNow(true)) && !leaving) {
    const answer = await leaveDialog(t('leaveFailed', { why: error?.message ?? '' }), { save: t('retry'), dont: t('leave'), cancel: t('stay') });
    if (answer === 'leave') return go();
    if (answer === 'stay') return;
  }
  if (!leaving) go();
}

/** Ends typing in a field, so what is typed counts as a change. */
function settle(): void {
  const field = document.activeElement;
  if (field instanceof HTMLInputElement || field instanceof HTMLTextAreaElement) field.blur();
}

/** Puts the files being edited back as the last commit has them, after asking, and loads the page again. */
export async function revertFiles(): Promise<void> {
  if (!saver) return;
  try {
    const names = saver.files();
    await saveNow();
    const states = await Promise.all(names.map(committedState));
    const list = (of: string[]) => of.map((n) => n.replace(/^(images\/[^.]+)$/, '$1.png')).join(', ');
    const old = names.filter((_, i) => states[i].committed && states[i].changed);
    if (!old.length) {
      const fresh = names.filter((_, i) => states[i].changed);
      return toast(t(fresh.length ? 'unknown' : 'same', { files: list(fresh.length ? fresh : names.filter((_, i) => states[i].committed)) }));
    }
    if (!(await confirmDialog(t('revert', { files: list(old) })))) return;
    if (running) await running;
    leaving = true;
    for (const name of old) await revertToCommit(name);
    location.reload();
  } catch (e) {
    leaving = false;
    toast(reason(e).message);
  }
}

/** Starts saving a page's work by itself, and gives the word on it for the header. Called again (another language), it goes on with the new `saver`. */
export function autosave(next: Saver): HTMLElement {
  const first = !saver;
  saver = next;
  shown = '';
  if (first) {
    const touch = () => { touched = performance.now(); };
    for (const type of ['pointerdown', 'pointerup', 'pointercancel', 'keydown', 'input', 'wheel']) addEventListener(type, touch, { capture: true, passive: true });
    document.addEventListener('visibilitychange', () => document.hidden && void saveNow());
    // Closing or going back within the moment before the save: it is started, and the browser asks meanwhile.
    addEventListener('beforeunload', (e) => {
      if (leaving) return;
      settle();
      if (!dirty() && !running) return;
      void saveNow();
      e.preventDefault();
    });
    setInterval(look, LOOK);
  }
  show();
  return status!;
}

/** Cmd/Ctrl+S saves at once instead of opening the browser's own dialog, which would save the web page. */
export function saveKeys(): void {
  addEventListener('keydown', (e) => {
    if (!(e.metaKey || e.ctrlKey) || e.altKey || e.key.toLowerCase() !== 's') return;
    e.preventDefault();
    settle();
    void saveNow(true);
  }, true);
}
