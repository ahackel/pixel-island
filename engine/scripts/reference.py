# A turnaround from an image model as the parts editor's reference: found on its true pixel grid, snapped to the
# palette, each facing laid in a 32x48 frame with its feet where the puppet's are, saved as the `reference` sheet of
# the game (frames = facings 0..7). The parts and image editors show it under the figure and under each stamp.
#
# Usage (from the game's root, Pillow installed):
#   python3 engine/scripts/reference.py [--render] <turnaround image> [order] [out dir = src/content/images]
# --render: a smooth 3D render on a cool grey backdrop (and floor grid) rather than pixel art: each figure is averaged
# down to the old frames' 40 rows instead of found on a pixel grid.
# `order` is the facing of each figure from left to right (puppet.ts `Facing`): default 4,0,7,3,6,2,5,1, a turn
# round from the front towards the viewer's right, as image models draw them.
import json, os, subprocess, sys
from collections import Counter
from PIL import Image, ImageDraw, ImageEnhance, ImageFilter

RENDER = '--render' in sys.argv
args = [a for a in sys.argv[1:] if a != '--render']
src = args[0]
order = [int(f) for f in (args[1] if len(args) > 1 else '4,0,7,3,6,2,5,1').split(',')]
out = args[2] if len(args) > 2 else 'src/content/images'
W, H, FEET, MID = 32, 48, 45, 16.5   # the body window and where the puppet stands in it

# The palette, from the engine itself: hex -> sheet colour name (key, '-' shade, '+' light).
engine = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..')
dump = subprocess.run(['node', '--import', './scripts/hooks.mjs', '--input-type=module', '-e',
  "import { PALETTE, PALETTE_KEYS } from './engine/core/palette.ts'; const o = {};"
  "for (const k of PALETTE_KEYS) for (const [t, h] of Object.entries(PALETTE[k])) o[h.toLowerCase()] ??= k + ({ base: '', shade: '-', light: '+' })[t];"
  "console.log(JSON.stringify(o));"], cwd=engine, capture_output=True, text=True, check=True)
NAMES = json.loads(dump.stdout)
RGB = {h: tuple(int(h[i:i + 2], 16) for i in (1, 3, 5)) for h in NAMES}
if RENDER:
    # A render's soft gradients would land on dozens of shades: it keeps to the colours of the sheet it replaces.
    was = Image.open(os.path.join(out if len(args) > 2 else 'src/content/images', 'reference.png')).convert('RGBA')
    keep = {'#%02x%02x%02x' % c[:3] for _, c in was.getcolors(1 << 16) if c[3]}
    RGB = {h: c for h, c in RGB.items() if h in keep}

def snap(c):  # cellForHex's rule (stamp.ts): nearest, weighted towards green
    return min(RGB, key=lambda h: 2 * (RGB[h][0] - c[0]) ** 2 + 4 * (RGB[h][1] - c[1]) ** 2 + 3 * (RGB[h][2] - c[2]) ** 2)

im = Image.open(src).convert('RGBA'); px = im.load(); IW, IH = im.size
corner = px[2, 2]
def bg(c):  # transparent, or the background / checkerboard of the corner
    return c[3] < 128 or (min(c[:3]) >= 215 and max(c[:3]) - min(c[:3]) < 12) or sum(abs(a - b) for a, b in zip(c, corner)) < 24
if RENDER:
    # The backdrop is a cool grey (blue a little over red); what the outside does not reach is figure (the white top's
    # shading included), and an opening drops the floor grid's thin lines.
    mask = Image.new('L', im.size, 0); mp = mask.load()
    for y in range(IH):
        for x in range(IW):
            r, g, b, _ = px[x, y]
            if not (8 <= b - r < 40 and r >= 120): mp[x, y] = 255
    ImageDraw.floodfill(mask, (0, 0), 128)
    # Small holes are the white top's shading; big ones (between the legs) are backdrop.
    while box := mask.point(lambda v: 255 if v == 0 else 0).getbbox():
        x = box[0]; y = next(y for y in range(box[1], box[3]) if mp[x, y] == 0)
        ImageDraw.floodfill(mask, (x, y), 64)
        ImageDraw.floodfill(mask, (x, y), 128 if mask.histogram()[64] > 1000 else 255)
    mask = mask.point(lambda v: 0 if v == 128 else 255).filter(ImageFilter.MinFilter(7)).filter(ImageFilter.MaxFilter(7))
    mp = mask.load()
    fig = lambda x, y: mp[x, y] > 0
else:
    fig = lambda x, y: not bg(px[x, y])

# The figures: runs of columns with anything on them.
cols = [x for x in range(IW) if any(fig(x, y) for y in range(0, IH, 2))]
rows = [y for y in range(IH) if any(fig(x, y) for x in range(0, IW, 2))]
figs, start = [], cols[0]
for a, b in zip(cols, cols[1:]):
    if b - a > 12: figs.append((start, a)); start = b
figs.append((start, cols[-1]))
assert len(figs) == len(order), f'{len(figs)} figures found, {len(order)} facings given'

def rendered(x0, x1):
    # Area average of the figure's colours (weighted by the mask) down to 40 rows; a cell is figure if half of it is.
    box = (x0, rows[0], x1 + 1, rows[-1] + 1)
    k = 40 / (box[3] - box[1]); size = (max(1, round((box[2] - box[0]) * k)), 40)
    # The render is lit softly and dimly: its shadows lifted (a dark neck is not hair) and saturated towards the palette's flat colours.
    m = mask.crop(box); rgb = ImageEnhance.Color(im.crop(box).convert('RGB').point(lambda v: round(255 * (v / 255) ** 0.75))).enhance(1.2)
    rgb = Image.composite(rgb, Image.new('RGB', m.size), m)
    rs, ms = rgb.resize(size, Image.BOX).load(), m.resize(size, Image.BOX).load()
    return [[tuple(round(v * 255 / ms[x, y]) for v in rs[x, y]) if ms[x, y] >= 128 else None for x in range(size[0])] for y in range(size[1])]

# The pixel size: the period at which colour changes line up, across rows and columns.
diff = lambda a, b: sum(abs(i - j) for i, j in zip(a[:3], b[:3]))
ex = [sum(diff(px[x, y], px[x - 1, y]) for y in range(rows[0], rows[-1], 2)) for x in range(1, IW)]
ey = [sum(diff(px[x, y], px[x, y - 1]) for x in range(cols[0], cols[-1], 2)) for y in range(1, IH)]
def score(e, p):
    m = sum(e) / len(e)
    return max(sum(e[int(round(o / 4 + i * p))] for i in range(int((len(e) - 1 - o / 4) / p))) / int((len(e) - 1 - o / 4) / p) / m for o in range(int(p * 4)))
P = 0 if RENDER else max((x / 4 for x in range(12, 64)), key=lambda p: score(ex, p) + score(ey, p))

def grid(x0, x1):
    # Majority vote over each cell's middle, at the phase whose cells agree most.
    best = None
    for ox in range(8):
        for oy in range(8):
            total, g, y = 0, [], rows[0] - P / 2 + oy * P / 8
            while y + P <= rows[-1] + P:
                r, x = [], x0 - P / 2 + ox * P / 8
                while x + P <= x1 + P:
                    votes = Counter(px[min(IW - 1, int(x + i)), min(IH - 1, int(y + j))] for i in range(1, int(P) - 1) for j in range(1, int(P) - 1))
                    total += votes.most_common(1)[0][1]
                    fg = Counter(c for c in votes.elements() if not bg(c))
                    r.append(fg.most_common(1)[0][0] if sum(fg.values()) * 2 > sum(votes.values()) else None)
                    x += P
                g.append(r); y += P
            if not best or total > best[0]: best = (total, g)
    return best[1]

# Each facing in its frame, feet on the puppet's row, centred on its middle.
frames = [None] * 8
for f, (x0, x1) in zip(order, figs):
    g = rendered(x0, x1) if RENDER else grid(x0, x1)
    used = [i for i, r in enumerate(g) if any(r)]
    xs = [j for r in g for j, c in enumerate(r) if c]
    dy, dx = FEET - used[-1], round(MID - (min(xs) + max(xs) + 1) / 2 + 0.5)
    fr = {(j + dx, i + dy): snap(c) for i, r in enumerate(g) for j, c in enumerate(r) if c and 0 <= j + dx < W and 0 <= i + dy < H}
    # Pale grey on the edge is the background bleeding in, not the figure.
    pale = lambda h: min(RGB[h]) > 180 and max(RGB[h]) - min(RGB[h]) < 40
    frames[f] = {p: h for p, h in fr.items() if not (pale(h) and any((p[0] + a, p[1] + b) not in fr for a, b in ((1, 0), (-1, 0), (0, 1), (0, -1))))}

# The sheet (docs/image-spec.md): an indexed PNG, index 0 transparent, and its atlas naming each colour.
colours = sorted({h for fr in frames if fr for h in fr.values()})
sheet = Image.new('P', (W * 8, H), 0)
sheet.putpalette([0, 0, 0] + [v for h in colours for v in RGB[h]])
for f, fr in enumerate(frames):
    for (x, y), h in (fr or {}).items(): sheet.putpixel((f * W + x, y), colours.index(h) + 1)
os.makedirs(out, exist_ok=True)
sheet.save(os.path.join(out, 'reference.png'), transparency=0)
atlas = {
    'frames': {f'reference {f}': {'frame': {'x': f * W, 'y': 0, 'w': W, 'h': H}, 'duration': 100} for f in range(8)},
    'meta': {'app': 'pixel-engine images', 'version': '1', 'image': 'reference.png', 'format': 'I8', 'size': {'w': W * 8, 'h': H},
             'palette': 'game', 'frameTags': [{'name': 'reference', 'from': 0, 'to': 7, 'direction': 'forward'}], 'slices': [],
             'names': {str(i + 1): NAMES[h] for i, h in enumerate(colours)}, 'images': {'reference': {'fps': 0, 'data': {}}}},
}
json.dump(atlas, open(os.path.join(out, 'reference.json'), 'w'), indent=1)
print(f'pixel {P}, {len(figs)} figures, {len(colours)} colours -> {out}/reference.png')
