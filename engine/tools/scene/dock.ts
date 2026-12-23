// The tools floating over the scene, and the brush's size.
import { brushGizmo, pixelButton } from '../../ui/components.ts';
import { h } from '../../shared/shell.ts';
import { page, redraw, toolNow, toolsHere } from './store.ts';
import { BRUSH_MAX, BRUSHED, GROUND, prefs, savePrefs, type Tool, TOOL_ICONS } from './prefs.ts';
import { type Key, t } from './i18n.ts';

export const dock = h('nav', { class: 'ubox__in toolbar' });
/** The tools float over the scene in a pixel box (rounded corners, like every floating panel). */
export const dockBox = h('div', { class: 'ubox toolwrap' }, dock);

/** The brush size, floating at the top left of the view while a brushed tool is chosen; [ and ] size it a step too. */
export const { el: gizmo, draw: drawGizmo } = brushGizmo(t('brush'), BRUSH_MAX, () => prefs.brush, (n) => { prefs.brush = n; savePrefs(); redraw(); });
export function setBrush(n: number): void {
  n = Math.max(1, Math.min(BRUSH_MAX, n));
  if (n === prefs.brush) return;
  prefs.brush = n;
  savePrefs();
  drawGizmo();
  redraw();
}
/** Shows the gizmo while a brushed tool is chosen. */
export function showGizmo(): void {
  gizmo.hidden = prefs.mode !== 'edit' || !BRUSHED.includes(toolNow());
  if (!gizmo.hidden) drawGizmo();
}

/** One line of tool buttons, in Edit only: Play's actions float over the scene. */
export function toolbar(): Node[] {
  // The Ground tool's modes share its one button, which goes back to the mode last chosen.
  return dockTools().map((tool, n) => pixelButton(t(`tool.${tool}` as Key), {
    icon: TOOL_ICONS[tool], flat: true, key: DOCK_KEYS[n], pressed: tool === 'ground' ? GROUND.includes(toolNow()) : tool === toolNow(),
  }, () => pickTool(tool)));
}
/** The tools of the dock in order; the digits pick the first ten. */
export const dockTools = (): Tool[] => toolsHere().filter((tool) => tool === 'ground' || !GROUND.includes(tool));
export const DOCK_KEYS = '1234567890';
export function pickTool(tool: Tool): void {
  if (tool !== 'ground') page.set({ tool });
  else if (!GROUND.includes(toolNow())) page.set({ tool: prefs.groundMode });
}
