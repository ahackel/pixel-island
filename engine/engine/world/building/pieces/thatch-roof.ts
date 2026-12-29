// A hipped roof of golden palm thatch over a patch of cells: four slopes rising `rise` levels over
// the wall tops, the ridge along the longer side (a point over a square), each slope going on down
// past the walls by `eaves` tiles. Drawn as a height field sampled finer than a pixel, the nearest
// sample (largest i + j) winning each pixel. The thatch is laid in courses from the eaves up, each a
// row of leaf tips hanging over the top of the course below, which lies in their shadow. It is a
// castaway's work: it sags and leans, no course runs straight, some leaves are still green, some
// withered or slipped, and the poles stick out at the top. A roof not all `laid` yet shows its poles above the thatch, and the thatch of
// its far slopes from beneath.
import { hashOf, rng } from '../../../../shared/random.ts';
import { LEVEL_PX } from '../../terrain.ts';
import { HALF_H, HALF_W, hex, mul, shadowAt, TONE, type CellKind } from '../building.ts';

/** The thatch from its deepest shadow to its lit tips. */
const THATCH = ['#6f4526', '#9a692d', '#bd8a35', '#d8a945', '#ecc765', '#f8e08f'].map(hex);
/** Leaves cut only just now, and withered ones, in the same steps. */
const GREEN = ['#4b4a26', '#6d7030', '#8c8f3b', '#a9a848', '#c3bd5c', '#dcd27a'].map(hex);
const WITHERED = ['#5a3d2a', '#7d5a36', '#987245', '#b08a55', '#c6a26a', '#dabb84'].map(hex);
const POLE = hex('#b98758');
/** Depth of one course, in tiles of slope. */
const COURSE = 0.325;

export interface ThatchRoofOptions {
  /** How far the ridge stands above the wall tops, in levels. */
  rise: number;
  /** How far the roof reaches past the walls, in tiles. */
  eaves: number;
  seed: number;
}

export function thatchRoof(opt: ThatchRoofOptions): CellKind {
  return {
    on: 'cell',
    covers: true,
    draw(site, r, floor, height) {
      const o = site.ground.origin;
      const eave = floor + height;
      const shadow: number[] = [];
      const alongI = r.i1 - r.i0 >= r.j1 - r.j0; // the ridge runs along i
      // u across the ridge, v along it, in map units.
      const [a0, a1] = alongI ? [r.j0, r.j1 + 1] : [r.i0, r.i1 + 1];
      const [b0, b1] = alongI ? [r.i0, r.i1 + 1] : [r.j0, r.j1 + 1];
      const midU = (a0 + a1) / 2, midV = (b0 + b1) / 2, half = (a1 - a0) / 2, halfV = (b1 - b0) / 2;
      const ov = opt.eaves;
      const toXY = (u: number, v: number) => (alongI ? [v, u] : [u, v]);
      const random = rng(hashOf(`roof|${opt.seed}`));
      const strandHash = Array.from({ length: 4096 }, () => random());
      const strand = (k: number) => strandHash[((k % 4096) + 4096) % 4096];

      const samples: { x: number; y: number; d: number; rgb: number[] }[] = [];
      const step = 1 / 40;
      const top = half + ov;
      const laid = (r.laid ?? 1) * top;
      const last = Math.round(top / COURSE) - 1; // the topmost course
      // How far a strand's tip hangs below its course, as a share of it: leaves four strands wide, each to a point.
      const leaf = (k: number, c: number) => Math.floor((k + c * 2) / 4);
      const hang = (k: number, c: number) => {
        const off = Math.abs((((k + c * 2) % 4) + 4) % 4 - 1.5);
        return 0.22 + strand(leaf(k, c) * 7 + c * 13) * 0.34 - off * 0.1;
      };
      for (let v = b0 - ov; v <= b1 + ov; v += step) {
        for (let u = a0 - ov; u <= a1 + ov; u += step) {
          const eSide = half + ov - Math.abs(u - midU); // up the long slope from its eaves
          const eEnd = halfV + ov - Math.abs(v - midV); // up the hip end from its eaves
          const side = eSide <= eEnd;
          const e = Math.min(eSide, eEnd);
          const near = side ? u > midU : v > midV;
          const tone = TONE[`${near ? '+' : '-'}${side === alongI ? 'j' : 'i'}` as keyof typeof TONE];
          const steep = (opt.rise * LEVEL_PX) / (side ? half : halfV) > HALF_H;
          const hip = Math.abs(eSide - eEnd) < 0.06;
          const run = side ? v - midV : u - midU; // along the slope's foot
          const turn = (side ? 0 : 2) + (near ? 1 : 0); // which of the four slopes
          // Sagging between hips and ridge, lumpy, and lower on one side; the whole of it leaning over toward the top.
          const up = e / top;
          const lumps = 0.22 * Math.sin(u * 4.1 + opt.seed) * Math.sin(v * 3.3 + 2);
          const z = eave + (opt.rise * (e - ov)) / half - 0.5 * Math.sin(Math.PI * up) ** 2 + lumps + 0.1 * (u - midU) + 0.3;
          const [px, py] = toXY(u, v);
          const x = px + 0.13 * up, y = py - 0.05 * up;
          // Where the courses lie, wavering along the slope.
          const lie = e + 0.055 * Math.sin(run * 4.7 + turn * 2) + 0.03 * Math.sin(run * 11 + turn);
          let rgb: number[];
          const thatched = laid === top || lie < laid;
          if (thatched) {
            // Strands run down each slope, so across them is v on the long slopes and u on the hip ends; each a pixel wide.
            const k = side ? Math.floor((v - b0 + 4) * HALF_W) : 900 + Math.floor((u - a0 + 4) * HALF_W);
            const pos = Math.max(0, lie) / COURSE + 0.4;
            let c = Math.min(last, Math.floor(pos));
            let f = pos - c; // 0 at the bottom of course c, 1 at its top
            const over = 1 - hang(k, c + 1);
            if (f > over && c < last && (c + 0.6) * COURSE < laid - 1e-6) { c++; f -= 1; } // a tip of the course above, hanging over
            else if (c === 0 && f < 0.8 - hang(k, 0)) continue; // the ragged eaves
            const tip = f + hang(k, c); // up from this strand's own tip
            let n = 3 + (strand(leaf(k, c) * 31 + c * 17) < 0.35 ? -1 : 0) + (strand(k * 5 + c * 11) > 0.85 ? 1 : 0);
            if (tip < 0.16) n++;
            else if ((((k + c * 2) % 4) + 4) % 4 === 3) n--; // the seam to the next leaf
            if (f > 0.42) n--;
            if (c < last && over - f < 0.16 && f > 0) n = 0; // in the shadow of the tips above
            if (near && hip && n) n++;
            const kind = strand(leaf(k, c) * 53 + c * 29);
            if (kind > 0.95 && tip > 0.2) n = 0; // a leaf slipped out
            if (laid === top && e > top - 0.1) n = 0; // bound round the poles
            if (!near && steep) n = strand(k * 3) < 0.3 ? 1 : 0; // seen from beneath
            else if (tone < 0.9) n--;
            rgb = (kind < 0.08 ? GREEN : kind < 0.2 ? WITHERED : THATCH)[Math.max(0, Math.min(THATCH.length - 1, n))];
          } else {
            // The poles: the hips and ridge, rafters every half tile, and a batten to tie each course to.
            const across = run * 2 + 0.22 * Math.sin(e * 3 + turn * 2 + Math.round(run * 2));
            const rafter = Math.abs(across - Math.round(across)) < 0.09;
            const batten = (((lie + 0.08 * run) / COURSE) % 1 + 1) % 1 < 0.12;
            if (!hip && !rafter && !batten && e < top - 0.06) continue;
            rgb = mul(POLE, tone * (near ? 1 : 0.7) * (hip || rafter ? 1 : 0.82));
          }
          samples.push({ x: Math.round(o.x + (x - y) * HALF_W), y: Math.round(o.y + (x + y) * HALF_H - z * LEVEL_PX), d: x + y, rgb });
          shadowAt(site, shadow, x, y, floor, z - floor);
          if (thatched) shadowAt(site, shadow, x, y, floor, 0, height); // and the ground right under it
        }
      }

      // The poles' ends, crossed and sticking out where they are bound together: at the point, or either end of the ridge.
      for (const end of halfV > half ? [midV - halfV + half, midV + halfV - half] : [midV]) {
        const [px, py] = toXY(midU, end);
        for (const [di, dj, long, tone] of [[0.5, -0.35, 1.5, 0.8], [-0.4, 0.5, 1.9, 1], [0.12, 0.1, 1.1, 0.92]]) for (let s = -0.3; s <= 1; s += 1 / 32) {
          const x = px + 0.13 + di * s * 0.5, y = py - 0.05 + dj * s * 0.5, z = eave + (opt.rise * (top - ov)) / half + long * s;
          const at = { x: Math.round(o.x + (x - y) * HALF_W), y: Math.round(o.y + (x + y) * HALF_H - z * LEVEL_PX), d: x + y + 0.5 };
          samples.push({ ...at, rgb: mul(POLE, tone) }, { ...at, x: at.x + 1, rgb: mul(POLE, tone * 0.72) });
          shadowAt(site, shadow, x, y, floor, z - floor);
        }
      }

      const xs = samples.map((p) => p.x), ys = samples.map((p) => p.y);
      const x0 = Math.min(...xs), y0 = Math.min(...ys);
      const w = Math.max(...xs) - x0 + 1, h = Math.max(...ys) - y0 + 1;
      const rgba = new Uint8ClampedArray(w * h * 4);
      const base = new Float32Array(w * h);
      const depth = new Float32Array(w * h).fill(-Infinity);
      for (const p of samples) {
        const q = (p.y - y0) * w + (p.x - x0);
        if (p.d <= depth[q]) continue;
        depth[q] = p.d;
        rgba.set([p.rgb[0], p.rgb[1], p.rgb[2], 255], q * 4);
        base[q] = eave;
      }
      const [x1, y1] = alongI ? [b1 + ov, a1 + ov] : [a1 + ov, b1 + ov];
      const [xa, ya] = alongI ? [b0 - ov, a0 - ov] : [a0 - ov, b0 - ov];
      return { x: x0, y: y0, w, h, rgba, base, ci: r.i1, cj: r.j1, box: { x0: xa, x1, y0: ya, y1 }, key: x1 + y1, shadow };
    },
  };
}
