// A little hut of one wall kind, as a picture: the walls tool's library, the scene editor's wall picker and the start page.
import { BuildingView, edgeKey, emptyBuilding } from '../../engine/world/building/building.ts';
import { edgeKindOf, type WallKind } from '../../engine/world/building/walls.ts';
import type { Pixels } from '../../engine/world/island.ts';
import { createHeightMap, renderTerrain } from '../../engine/world/terrain.ts';
import { pictureCache } from '../../shared/pixels.ts';

let site: { map: ReturnType<typeof createHeightMap>; ground: ReturnType<typeof renderTerrain> } | null = null;

/** Standing on nothing, drawn whole: `corner` only its two near sides, a cell each, which stays readable small. */
export function hutPicture(wall: WallKind, corner = false): Pixels {
  if (!site) { const map = createHeightMap(8, 8, 1); site = { map, ground: renderTerrain(map) }; }
  const b = emptyBuilding(wall.height);
  const add = (axis: 'H' | 'V', i: number, j: number) => b.edges.set(edgeKey({ axis, i, j }), { kind: 'w', edge: { axis, i, j } });
  if (corner) { add('H', 3, 4); add('V', 4, 3); } else {
    add('H', 3, 3); add('H', 4, 3); add('H', 3, 5);
    for (let j = 3; j <= 4; j++) { add('V', 3, j); add('V', 5, j); }
  }
  const parts = new BuildingView({ w: edgeKindOf(wall) }, site).parts(b).sort((p, q) => p.key - q.key);
  const x0 = Math.min(...parts.map((p) => p.x)), y0 = Math.min(...parts.map((p) => p.y));
  const w = Math.max(...parts.map((p) => p.x + p.w)) - x0, h = Math.max(...parts.map((p) => p.y + p.h)) - y0;
  const image: Pixels = { data: new Uint8ClampedArray(w * h * 4), width: w, height: h };
  for (const p of parts) for (let y = 0; y < p.h; y++) for (let x = 0; x < p.w; x++) {
    const k = (y * p.w + x) * 4;
    if (!p.rgba[k + 3]) continue;
    const o = ((p.y - y0 + y) * w + p.x - x0 + x) * 4;
    for (let c = 0; c < 4; c++) image.data[o + c] = p.rgba[k + c];
  }
  return image;
}

const kept = pictureCache('', 60);
/** A wall kind for a tile: its corner, drawn again when the wall changed. */
export const wallThumb = (wall: WallKind): HTMLCanvasElement => kept.of(JSON.stringify(wall), () => {
  const image = hutPicture(wall, true);
  const canvas = Object.assign(document.createElement('canvas'), { width: image.width, height: image.height });
  canvas.getContext('2d')!.putImageData(new ImageData(image.data as Uint8ClampedArray<ArrayBuffer>, image.width, image.height), 0, 0);
  return canvas;
});
