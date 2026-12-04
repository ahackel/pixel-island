# Turning images into clean pixel art: downscaling, palette quantization and cleanup

Scope: methods for an import step of AI image → exact grid → fixed-palette cells (base/shade/light per colour) → light hand cleanup. Research date: 2026-12-04. Sources were fetched where noted; some come only from search-result summaries and are marked "(search summary)".

## 1. Pixelization research (academic)

### Takeaway
The academic line runs from optimisation (Gerstner 2012) to GAN methods (Han 2018, Wu 2022) to diffusion-based score distillation (SD-πXL 2024). Only SD-πXL takes a fixed palette as input. All of them are Python/GPU research code and none is usable in a browser or Node import step. For "fake pixel" AI images, grid recovery (section 2) beats any of them, because the source already has a grid.

### Cited Findings
- **Gerstner et al., "Pixelated Image Abstraction" (NPAR 2012)** optimises a set of superpixels together with a colour palette to produce pixel-art-style output — [Princeton PIXL page](https://pixl.cs.princeton.edu/gfx/pubs/Gerstner_2012_PIA/index.php); [paper PDF](https://cragl.cs.gmu.edu/pixelate/pixelated_image_abstraction.pdf) (search summary).
  - It uses a modified SLIC segmentation (Achanta et al.) to map input regions to output pixels, and adapts mass-constrained deterministic annealing (MCDA) to solve the palette and pixel assignment together, in CIELAB. Deterministic annealing converges to the same result every time — [journal version PDF](https://cragl.cs.gmu.edu/pixelate/pixelated_image_abstraction-journal.pdf); [Gerstner thesis](https://cragl.cs.gmu.edu/pixelate/gerstner_thesis.pdf) (search summary).
  - The journal extension, "Pixelated Image Abstraction with Integrated User Constraints", adds user constraints — [Princeton](https://collaborate.princeton.edu/en/publications/pixelated-image-abstraction-with-integrated-user-constraints/).
  - Open implementations: the Rust crate `pixelization` (it uses a simulated-annealing variant, not the paper's MCDA) — [docs.rs](https://docs.rs/crate/pixelization/latest/source/src/pixelizer/pia.rs); Python "Pyxeled" — [GitHub](https://github.com/gskaggs/Pyxeled).
- **Han, Wen et al., "Deep Unsupervised Pixelization" (SIGGRAPH Asia 2018, TOG 37(6) 243)** needs no paired data. It models pixelization and depixelization together: GridNet makes multi-scale grid-structured images, PixelNet sharpens them, and DepixelNet maps back to the input, with a "mirror loss" — [project page](https://ttwong12.github.io/papers/pixel/pixel.html); [Monash](https://research.monash.edu/en/publications/deep-unsupervised-pixelization/) (search summary).
  - Its repo states that the pretrained model and dataset are not released because the method is used commercially — [GitHub csqiangwen/Deep-Unsupervised-Pixelization](https://github.com/csqiangwen/Deep-Unsupervised-Pixelization) (search summary).
- **Wu et al., "Make Your Own Sprites: Aliasing-Aware and Cell-Controllable Pixelization" (TOG 41(6) 193, SIGGRAPH Asia 2022)** splits pixelization into a cell-aware stage and an aliasing-aware stage. The cell structure of a reference pixel-art image gives control over cell size. The authors built a dataset with varied cell sizes and anti-aliasing, and report sharper cells than prior methods — [ORCA Cardiff](https://orca.cardiff.ac.uk/id/eprint/152816/); [paper PDF](https://orca.cardiff.ac.uk/id/eprint/152816/14/pixelart.pdf); [dblp](https://dblp1.uni-trier.de/rec/journals/tog/WuCZDLWWH22.html). Code and dataset: [GitHub WuZongWei6/Pixelization](https://github.com/WuZongWei6/Pixelization) (search summary).
- **SD-πXL (arXiv 2410.06236, Oct 2024; ACM SIGGRAPH Asia 2024, DOI 10.1145/3680528.3687570)** uses a pretrained diffusion model through score distillation to produce low-resolution quantized images. Inputs are a set of allowed elements (for pixel art, a **colour palette**), a prompt and optionally an image. Gumbel-softmax samples palette entries so the optimisation stays differentiable and the output stays crisp — [arXiv HTML](https://arxiv.org/html/2410.06236v1); [PDF](https://arxiv.org/pdf/2410.06236).
- **Diffusion models that output on the grid**:
  - Retro Diffusion models are built for grid-aligned, limited-palette output. A palette control restricts output to an uploaded palette — [Scenario help](https://help.scenario.com/articles/4202673551-retro-diffusion-models-the-essentials); [Replicate RD Plus](https://replicate.com/retro-diffusion/rd-plus).
  - RD Plus is described as trained at 256×256 native or lower. A Poe listing advertises 16–512 px with a `--native` flag. The two descriptions don't fully agree — [Replicate RD Plus readme](https://replicate.com/retro-diffusion/rd-plus/readme); [Poe listing](https://twardoch.github.io/virginia-clemm-poe/models/Retro-Diffusion-Core.html).
  - LiliPixel V1 is an open-weight text-to-pixel-art diffusion transformer — [Hugging Face](https://huggingface.co/Pinkstack/LiliPixel-V1-190M).

### Inferences
- SD-πXL is the only research method that treats an exact fixed palette as a hard constraint, which is the requirement here. It is a GPU optimisation per image, so it suits offline generation, not a TS import step.
- For images that already have a (sloppy) grid, the learned pixelizers solve a harder problem than needed and can't promise palette exactness. They matter mainly for real photos or painterly concept art.

### Gaps
- I found no 2025–2026 peer-reviewed diffusion pixelization paper beyond SD-πXL, though one may exist. I also found no paper using "PixelUnshuffle" for pixelization (PixelUnshuffle is a space-to-depth op used in super-resolution networks).
- I did not verify the licences of the Wu 2022 code or dataset.

## 2. Detecting the true grid in "fake pixel art" and resampling to it

### Takeaway
Several MIT-licensed tools now solve this. **unfake.js** (JS + Rust/WASM, browser) and **Pixel Snapper** (Rust → WASM, with a JS `process_image(bytes, k, pixelSize, paletteHex)` that **accepts a fixed hex palette**) are directly usable from TypeScript. The common recipe: build edge/gradient profiles → estimate the period → find the offset (or an elastic per-line grid) → choose each cell's colour by **majority/dominant vote**, not nearest-neighbour sampling.

### Cited Findings
- **unfake.js (jenissimo, MIT)**: [GitHub](https://github.com/jenissimo/unfake.js); [itch.io demo](https://jenissimo.itch.io/unfaker); [write-up](https://dev.to/jenissimo/how-to-tame-your-ai-pixel-art-3pk5)
  - **Scale detection** (as described in the write-up): pick the high-variance tiles of a 3×3 split, sum Sobel X/Y into 1D row and column profiles, find the peaks, and take a histogram of the gaps between peaks. Typical pseudo-pixel sizes were 8, 12, 16 and 24 px.
  - **Alignment**: test every offset from 0 to scale−1 and keep the one whose grid lines capture the most edge energy, then crop to a multiple of the scale.
  - **Downscale**: a dominant-colour vote per block. If the top colour beats the runner-up by more than 5% it wins, otherwise the block gets the mean. Optional morphological cleanup runs before downscaling, and a second quantize pass runs after it. The stack was OpenCV.js and `image-q` (Wu quantizer). No quantitative results are given, and messy painterly outputs need manual tweaks.
  - **Current version** (v1.4.0, 2026-09-29), per a listing:
    - Grid: `detectMethod` auto/runs/edge, plus fractional grids (e.g. 200 cells drawn at 2048 px) and an elastic grid for hand-drawn cells, both on by default.
    - Downscale: dominant/median/mode/mean/content-adaptive.
    - Palette: libimagequant colour reduction, fixed custom palettes, and a bit-exact reserved chroma key.
    - Cleanup: `cleanup.morph`, `cleanup.jaggy` and alpha binarization.
    - API: ES-module `processImage` (returns PNG bytes, palette and manifest); the Rust core compiles to WASM and a native CLI.
    - Source: [AI/TLDR listing](https://ai-tldr.dev/tools/unfake-js/index.md).
  - **Python/Rust port `unfake`** describes a "runs" method (GCD of horizontal and vertical colour run lengths) and an edge-aware Sobel method, with dominant/median/mean downscale — [PyPI](https://pypi.org/project/unfake/1.0.4/) (search summary).
- **Pixel Snapper (Hugo Duprez / Sprite Fusion, MIT, Rust)** snaps pixels to a perfect grid, ties colours to a quantized palette and preserves dithering. Build it with `wasm-pack build --target web`, then call `process_image(inputBytes, kColors?, pixelSizeOverride?, paletteHex?)`. The default is 16 colours, a custom palette must be 6-digit hex, and pixel size must be ≤ half the smallest dimension. The README does not document the internal algorithm — [GitHub](https://github.com/Hugo-Dz/spritefusion-pixel-snapper).
  - It also has a hosted web editor, a Python binding and a ComfyUI node — [PyPI pixel-snapper](https://pypi.org/project/pixel-snapper/); [ComfyUI node](https://comfy.icu/node/SpriteFusionPixelSnapper) (search summary).
- **proper-pixel-art (Kenneth Allen, MIT, Python ≥3.11)**: [PyPI](https://pypi.org/project/proper-pixel-art/); [GitHub](https://github.com/KennethJAllen/proper-pixel-art)
  - **Steps**: trim, binarize alpha at 50%, nearest-neighbour upscale ×2, Canny edges, morphological closing, probabilistic Hough with only near-horizontal and near-vertical lines kept, cluster the lines, and snap them to peaks of the gradient projection profile.
  - **Pixel width**: from the median line gap, with profile peaks or autocorrelation as fallbacks. Candidate widths are validated by within-cell colour variance, which guards against locking onto a multiple of the true width. Missing mesh lines are filled by subdivision and snapped to peaks.
  - **Cell colour**: the most common quantized colour (`palette` mode), or the dominant colour by offset binning, with near-duplicates merged by agglomerative clustering.
  - **Animations**: the grid and palette are fixed once from sampled frames and applied to every frame to avoid flicker.
  - **Limits**: it "performs well for images that are already approximately aligned to a grid", palette size needs tuning, and round objects in low-quality sources are hard.
- **MonoPix "Snap" (MIT, browser-only)**: colour quantization → edge profile analysis → periodic step estimation → "elastic grid walking" that aligns cuts to real edges → per-cell RGBA majority vote that preserves transparency. No benchmarks are given — [write-up](https://dev.to/handsupmin/why-ai-pixel-art-looks-fake-and-how-i-turned-it-into-real-pixel-art-5b1b); [GitHub](https://github.com/handsupmin/mono-pix).
- **perfectPixel** variants use peak-finding and FFT-based period estimation — [GitHub harjeb/perfectPixel](https://github.com/harjeb/perfectPixel) (search summary).
- **Other tools**: Phaser's "Tidy Pixel Art" web tool — [Phaser](https://phaser.io/tools/tidy-pixel-art); the Aseprite extension DeAI PixelKit — [itch.io](https://onlyjasoncando.itch.io/deai-pixelkit); Retro Diffusion's MCP server lists a `fix_pixel_art` tool that recovers the native grid from enlarged or softened pixel art — [mcpservers.org](https://mcpservers.org/th/servers/retro-diffusion/retro-diffusion-mcp) (search summaries).
- **Order of operations**: one guide argues for snapping to the true grid before reducing the palette, because quantizing a blurry high-res image just yields fewer blurry colours — [Sprite Slicer guide](https://loopsprite.pages.dev/slice/guide-fix-ai-pixel-art.html) (search summary). unfake.js instead quantizes before and again after downscaling — [dev.to](https://dev.to/jenissimo/how-to-tame-your-ai-pixel-art-3pk5).

### Inferences
- **Median vs nearest vs mode**:
  - Nearest-neighbour picks one sample per cell, which may land on an anti-aliased seam.
  - Mean and median invent or blend colours.
  - Mode/dominant voting is what every dedicated tool defaults to, because the output stays inside the source colours and ignores seam pixels. A useful pattern is unfake's fallback rule: mode if it wins clearly, otherwise mean, then re-snap to the palette.
- **Fixed-grid vs elastic grid**: AI generators often drift a fraction of a pixel across the image, which is why unfake (v1.4) and MonoPix moved to elastic or fractional grids. A single scale+offset fit is enough only for clean nearest-neighbour upscales.
- **For a TS import step**: unfake.js (ES modules, WASM core) or Pixel Snapper's WASM build can be called directly. Pixel Snapper's `paletteHex` argument maps onto "exact fixed palette".
- **Cheap re-implementation**: running the "mode-vote into palette indices" step on palette indices rather than RGB (quantize every source pixel to the fixed palette first, then vote per cell) guarantees the output is palette-exact. This is proper-pixel-art's `palette` mode.

### Gaps
- I found no quantitative benchmark comparing these tools on the same AI inputs.
- Pixel Snapper's internal algorithm is undocumented in its README; I did not read its source.
- I couldn't confirm whether unfake.js is published on npm. The listing says it is imported as ES modules from the repo.

## 3. Palette mapping: colour distance, k-means vs fixed palette, tone ramps, no dither

### Takeaway
For mapping onto a known fixed palette without dithering, OKLab Euclidean distance is the cheap perceptual default and does at least as well as CIEDE2000. But on small, sparse palettes, perceptual metrics can pull saturated or skin colours toward greys, and plain sRGB sometimes wins. Test on your own palette and consider a hue/chroma weighting. K-means (or Wu/libimagequant) is only for *discovering* a palette. With a fixed game palette, use nearest-entry mapping plus speckle cleanup.

### Cited Findings
- **CIELAB precedent**: Gerstner 2012 performs palette clustering in CIELAB for perceptual uniformity — [journal PDF](https://cragl.cs.gmu.edu/pixelate/pixelated_image_abstraction-journal.pdf) (search summary).
- **Sparse 16-colour test** (FFmpeg DVD subtitle palette, 20 diagnostic colours plus 262,144 exhaustive inputs): compared sRGB, OKLab, HyAB, chroma-weighted OKLab, lightness-reduced OKLab and CIEDE2000.
  - "No perceptual metric beat sRGB for this sparse palette".
  - The OKLab variants mapped chromatic colours to light grey too readily.
  - CIEDE2000 mapped skin tones to grey.
  - Source: [connollydavid color-distance](https://connollydavid.github.io/pgs-release/color-distance).
- **HyAB vs OKLab**: a practitioner found HyAB not much better than OKLab for quantization, and found that a tunable weight on the AB (chroma) plane was useful — [HN comment](https://hn.svelte.dev/item/44514946) (search summary).
- **Cost**: OKLab ΔE is plain Euclidean distance; CIEDE2000 is computationally heavier — [dev.to OKLab vs RGB](https://dev.to/bmbrick/oklab-vs-rgb-why-your-color-matching-algorithm-is-wrong-2dd0) (search summary).
- **Informal LEGO-mosaic result** (50-colour palette): average CIEDE2000 error of 12.3 with RGB matching vs 4.1 with OKLab matching. The pipeline also added a material penalty, so this doesn't isolate the effect of the colour space — [dev.to](https://dev.to/bmbrick/how-i-built-a-perceptual-color-quantization-engine-for-lego-mosaics-4lkm) (search summary).
- **JS library**: the `bitmapped` library exposes `createPaletteMatcher(palette, 'ciede2000')` and an OKLab option — [bitmapped docs](https://martink-rsa.github.io/bitmapped/api/color) (search summary).
- **Speckles without dithering**: un-dithered quantization produces isolated pixels; the common fix is a post-pass that removes lonely pixels or merges tiny regions — [dev.to palette notes](https://dev.to/congcong/palette-quantization-notes-reducing-colors-without-making-an-image-muddy-19im) (search summary).
- **Palette support in the grid tools**:
  - unfake.js supports fixed custom palettes and a bit-exact reserved chroma key — [AI/TLDR](https://ai-tldr.dev/tools/unfake-js/index.md).
  - Pixel Snapper accepts a hex palette — [GitHub](https://github.com/Hugo-Dz/spritefusion-pixel-snapper).
  - Pixel Snapper preserves dithering rather than adding it — [GitHub](https://github.com/Hugo-Dz/spritefusion-pixel-snapper).

### Inferences
- **Keeping tone ramps consistent** (base/shade/light per hue) works best as a two-level mapping:
  1. Assign each cell to a colour *family* (hue) by majority over the cell or a connected region.
  2. Choose the ramp step by lightness (OKLab L) within that family.

  This stops a dark red pixel from snapping to a dark brown of another ramp, and it is the remedy for the "chromatic → grey" failure reported above. This is my inference; I found no paper or tool documenting it.
- The CIEDE2000 vs OKLab choice matters less than palette design and the cleanup pass, given the mixed evidence above.

### Gaps
- I found no study of tone-ramp-preserving palette mapping for pixel art specifically.
- I found no direct benchmark of OKLab vs CIEDE2000 on pixel-art sprites.
- `image-q`'s distance options (it is used by unfake.js) were not verified in this research.

## 4. Automatic cleanup, pixel-art-aware scaling and rotation

### Takeaway
Cleanup in the grid tools is mostly morphological: hole-filling and noise removal, jaggy cleanup and alpha binarization (unfake.js). Orphan-pixel removal is usually a simple neighbourhood-majority pass. hqx, xBR, Scale2x and Kopf–Lischinski are *upscalers or vectorizers*, so they are context, not import steps. For rotation, cleanEdge (MIT, shader) is reported as better than the long-standard RotSprite.

### Cited Findings
- **Cleanup in the grid tools**:
  - unfake.js: `cleanup.morph` (morphological hole-fill and noise removal), `cleanup.jaggy` and alpha binarization — [AI/TLDR](https://ai-tldr.dev/tools/unfake-js/index.md).
  - proper-pixel-art: binarizes alpha at 50% and replaces near-transparent pixels with the background — [PyPI](https://pypi.org/project/proper-pixel-art/).
- **hqx** (Maxim Stepin, 2×/3×/4×): compares each pixel with its 8 neighbours and blends through a lookup table, so the output is anti-aliased — [Wikipedia](https://en.wikipedia.org/wiki/Pixel-art_scaling_algorithms).
- **xBR / xBRZ / Super xBR** (Hyllian): pattern rules applied in two stages, which handle curves and anti-aliased lines better than hqx. Upscale only — [Wikipedia](https://en.wikipedia.org/wiki/Pixel-art_scaling_algorithms).
- **EPX / Scale2x** (Eric Johnston, LucasArts, ~1992): expands each pixel into 4 based on its neighbours and adds no new colours — [Wikipedia](https://en.wikipedia.org/wiki/Pixel-art_scaling_algorithms).
- **Kopf & Lischinski, "Depixelizing Pixel Art" (2011)**: extracts resolution-independent vector graphics from pixel art, the reverse direction of this pipeline — [Wikipedia](https://en.wikipedia.org/wiki/Pixel-art_scaling_algorithms).
- **RotSprite** (Xenowhirl): upscales 8× with a modified Scale2x, rotates, then shrinks back; adds no new colours — [Wikipedia](https://en.wikipedia.org/wiki/Pixel-art_scaling_algorithms); [Sonic Retro](https://info.sonicretro.org/RotSprite).
  - Rust crate `rotsprite` (AGPL-3.0) — [lib.rs](https://lib.rs/crates/rotsprite) (search summary).
- **cleanEdge** (torcado): a pixel-art scaling/rotation shader that tries to keep lines and edges as solid 1-px lines — [gist](https://gist.github.com/torcado194/e2794f5a4b22049ac0a41f972d14c329); [notes page](https://publish.obsidian.md/xybre/permalink/b22c0f30-fe9b-404b-a1aa-813c63588b02) (search summary; MIT licence per the notes page, not verified at the source).
  - Astropulse's Aseprite "Clean Rotate" extension calls it "a massive step up" from RotSprite — [itch.io](https://astropulse.itch.io/clean-rotate-for-aseprite) (search summary).

### Inferences
- **Orphan removal** fits the import step as a palette-index pass. For each pixel whose 4- or 8-neighbours have no member of the same index (or the same colour family), replace it with the neighbourhood mode. It is trivial to write in TS and avoids needing OpenCV.js.
- **Outline consistency** (one outline colour, 1 px wide, no doubled corners) is not explicitly handled by any tool I found beyond unfake's `cleanup.jaggy`. Expect hand cleanup or a custom rule there.
- cleanEdge is a fragment shader, so it ports to WebGL easily for runtime rotation. It is not an import step.

### Gaps
- I found no documentation of what unfake's `cleanup.jaggy` actually does.
- I found no comparison benchmark of cleanEdge vs RotSprite.

## 5. Practical results reported by developers (PixelLab / Retro Diffusion / Stable Diffusion)

### Takeaway
Developer reports are qualitative: before/after images, no metrics. The consistent message: AI pixel art has an inconsistent grid, anti-aliased seams and mixed colours per cell. Grid-snap tools fix most outputs, but painterly or round subjects still need hand work. Native-grid generators (Retro Diffusion with a palette input, PixelLab) avoid much of the problem.

### Cited Findings
- **Qualitative only**: the unfake.js author gives no quantitative metrics and notes that messy or painterly AI outputs need manual tweaks — [dev.to](https://dev.to/jenissimo/how-to-tame-your-ai-pixel-art-3pk5).
- **Known hard cases**: proper-pixel-art's adversarial example is a round object (a pumpkin) in a low-quality source. Real photos need a prior pixelation step, such as asking GPT-4o — [PyPI](https://pypi.org/project/proper-pixel-art/).
- **Typical defects**: MonoPix lists blurry borders, anti-aliased edges, inconsistent grid spacing and multiple colours within one cell as the typical defects, and asks users to report breakage — [dev.to](https://dev.to/handsupmin/why-ai-pixel-art-looks-fake-and-how-i-turned-it-into-real-pixel-art-5b1b).
- **r/aigamedev thread** (Sept 2025): a user generates sprite sheets with AI then runs a cleanup step, and asks which cleanup tools others use. The visible text names no tools — [r/aigamedev mirror](https://libreddit.winscloud.net/r/aigamedev/comments/1nckh1v/using_ai_to_generate_sprite_sheets_and_clean_them) (search summary).
- **Native-grid generators**:
  - PixelLab is mentioned as generating on a known grid from the start, which avoids cleanup — [Sprite Slicer guide](https://loopsprite.pages.dev/slice/guide-fix-ai-pixel-art.html) (search summary).
  - Retro Diffusion offers strict palette adherence via an input palette — [Replicate RD Plus](https://replicate.com/retro-diffusion/rd-plus).
  - Retro Diffusion's prompting tip is to describe only the subject and not write "pixel art" — [mcpservers.org](https://mcpservers.org/th/servers/retro-diffusion/retro-diffusion-mcp) (search summary).

### Inferences
- The best path for the game is likely: generate with a palette-constrained native-grid model where possible, then run a palette-index grid snap (unfake.js or Pixel Snapper WASM with `paletteHex`). Follow with a small custom TS pass: family-then-lightness ramp mapping and orphan removal. Hand cleanup is then limited to outlines and silhouettes.
- If the AI source is painterly or high-res without a grid, grid snapping fails. Those cases need an area downscale to the target size followed by the same palette mapping, or SD-πXL offline.

### Gaps
- I found no first-hand quantitative Reddit or developer reports comparing PixelLab and Retro Diffusion outputs after cleanup. Reddit pages were not directly fetched.
- I found no reports on how stable tone-ramp mapping is across many sprites (palette consistency across an asset set).
