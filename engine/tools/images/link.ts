// The button the props, walls and parts tools show where they used to paint: pixels are painted in the image editor. It saves
// the tool's file first (its art becomes an image of the file's sheet, which the editor reads), then opens that image there.
import { artImages, contentChanged, saveContent } from '../../engine/core/content.ts';
import { pixelButton, toast } from '../../ui/components.ts';
import { toolHref } from '../../shared/tools.ts';
import { currentLang } from '../../shared/lang.ts';

const L = (en: string, de: string) => (currentLang() === 'de' ? de : en);

/** "Edit pixels": opens the image of the art in `file` whose path (as `artImages` gives it) `at` picks; `before` may make that art first. */
export function editPixels(file: string, at: (path: string[]) => boolean, before?: () => void): HTMLButtonElement {
  return pixelButton(L('Edit pixels in the image editor', 'Pixel im Bildeditor bearbeiten'), { icon: 'pencil', words: L('Edit pixels', 'Pixel bearbeiten'), lit: true }, async () => {
    before?.();
    if (contentChanged(file)) {
      if (!(await saveContent([file]))) return toast(L('Could not save first: run the local dev server.', 'Konnte nicht erst speichern: starte den lokalen Dev-Server.'));
      // shortcut: a sheet made just now joins the editor's glob once Vite's watcher sees it; a fixed wait, poll for it if this proves flaky.
      await new Promise((r) => setTimeout(r, 600));
    }
    const image = artImages(file).find((a) => at(a.path))?.name;
    if (!image) return toast(L('No pixels to edit yet.', 'Noch keine Pixel zum Bearbeiten.'));
    location.href = `${toolHref('images')}#${file.replace(/\.json$/, '')}/${image}`;
  });
}
