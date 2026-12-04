# AI pixel-art generators (state as of Dec 2026)

Scope: PixelLab, Retro Diffusion (RD), God Mode AI, Sprite-AI, Scenario, open-weight LoRAs, and cleanup tools that turn fake pixels into real ones. The focus is a fixed resolution, an exact fixed palette, isometric output, and "improve my own rendered turnaround".
Method note: the PixelLab facts come mostly from its live OpenAPI spec (https://api.pixellab.ai/v2/openapi.json, read 2026-12-04). The RD facts come from its site and its official API-examples repo. Facts on the smaller tools come mostly from vendor pages and aggregators. No hands-on testing was done.

## 1. Exact palette and exact pixel size; true 1px grid or fake pixels?

### Takeaway
PixelLab and Retro Diffusion are the only two tools found that take a user-supplied palette as a hard constraint and output true-size pixel art on a 1px grid. PixelLab's newer `target_palette` is explicitly documented as "every pixel ... is one of them". RD's `input_palette` is documented only as "constrain", with an option to also return the un-quantized image. General generators and open LoRAs produce fake upscaled pixels, which need a grid-snapping and quantization pass.

### Cited Findings
- PixelLab `target_palette` (on Pro endpoints: generate-image-v2, generate-with-style-v2, create-character-pro, create-tiles-pro, create-1-direction-object, image-to-pixelart-pro, the Pro tileset mode and animations) takes `{"colors": ["#081820", ...], "max_colors": 2-64}`. The spec says "With colors every pixel of every frame of every direction ... is one of them". On 8-direction objects you must give `colors`, because a `max_colors` cap alone "would pick different colours for each direction" — [PixelLab OpenAPI](https://api.pixellab.ai/v2/openapi.json)
- Older PixelLab endpoints (pixflux, bitforge, rotate, create-isometric-tile) use `color_image`: "Forced color palette, image containing colors used for palette". create-character-with-8-directions adds a `force_colors` boolean. On the standard top-down tileset, `color_image` has "No effect ... (pixen picks its own colours); for pro, use target_palette" — [PixelLab OpenAPI](https://api.pixellab.ai/v2/openapi.json)
- PixelLab size limits:
  - pixflux: area 32x32 to 400x400
  - create-isometric-tile: area 16x16 to 64x64 ("above 24x24 often produce better quality")
  - rotate: only 16, 32, 64 or 128 square
  - create-character-v3 from scratch: 32-256
  - bitforge skeleton: warns that sizes other than 16/32/64 can lower quality
  - [PixelLab OpenAPI](https://api.pixellab.ai/v2/openapi.json)
- Caveat for an exact 32x48 character: in create-character-v3 reference mode, `image_size` "is advisory (model picks its own size)". Non-square results are padded to a max(w,h) square. create-character-pro "rotations share a square canvas whose side is at least max(width, height) and may grow". generate-with-style-v2 deduces output size from the style images — [PixelLab OpenAPI](https://api.pixellab.ai/v2/openapi.json)
- RD: "Lock a palette and every piece in a set uses the same colors". Downloads are "true-size pixel art", from 16x16 up to 384x384 depending on style — [retrodiffusion.ai](https://www.retrodiffusion.ai/)
- RD API: `width`/`height` range "12–512 overall; each style enforces tighter limits". `input_palette` is a base64 palette image that will "Constrain output colors". `return_pre_palette` also returns the un-quantized image. Custom styles can set `force_palette` and a forced size (64–256) — [RD api-examples](https://github.com/Retro-Diffusion/api-examples)
- Sprite-AI: sizes 32x32 to 400x400, "16 or 24 colours", hard edges, transparent PNG. No user palette upload was found — [sprite-ai.art](https://www.sprite-ai.art/ai-pixel-art-generator)
- God Mode AI: the page states no pixel sizes or palette control — [godmodeai.co](https://www.godmodeai.co/)
- Open LoRAs: nerijs/pixel-art-xl says to "downscale 8 times ... (use Nearest Neighbors)" to get pixel-perfect images, so its native output is fake-upscaled — [HF nerijs/pixel-art-xl](https://huggingface.co/nerijs/pixel-art-xl). lizozom/pixel-icon-lora-sdxl claims a true 16x16 logical lattice on a 512px canvas, and says most pixel models give "thousands of colours and no real lattice" — [HF pixel-icon-lora-sdxl](https://huggingface.co/lizozom/pixel-icon-lora-sdxl)
- Cleanup tools for fake pixels:
  - unfake.js (MIT; grid detection plus quantization; v1.4 adds fractional and elastic grids) and its Python port `unfake` — [ai-tldr unfake.js](https://ai-tldr.dev/tools/unfake-js/), [PyPI unfake](https://pypi.org/project/unfake/)
  - Pixel Snapper (Rust CLI/WASM, optional k-colours, from Sprite Fusion; also offered inside Scenario) — [korben.info](https://korben.info/en/pixel-snapper-fix-ai-pixel-art.html), [Scenario Pixel Snapper](https://www.scenario.com/models/pixel-snapper)
  - perfectPixel (FFT grid estimation) — [GitHub harjeb/perfectPixel](https://github.com/harjeb/perfectPixel)
  - proper-pixel-art — [PyPI](https://pypi.org/project/proper-pixel-art/)

### Inferences
- The surest way to get an exact palette is to pass hex colours via PixelLab `target_palette` (or RD `input_palette`). Then re-quantize locally to your palette anyway as a guarantee. That costs one line of code and protects against "constrain" meaning "nearest-colour mapping with dithering".
- Non-square fixed sizes like 32x48 are better served by generating on a square canvas (e.g. 48x48) and cropping, since several character endpoints pad or choose their own size.

### Gaps
- Whether RD's `input_palette` guarantees that only palette colours appear (vs. approximate) is not stated. Test with `return_pre_palette`.
- No independent test was found that measures palette or size fidelity for either tool.

## 2. Isometric support: tiles, 2:1, seamless textures, transitions/Wang

### Takeaway
PixelLab has the deepest isometric and tiling feature set: isometric tiles with thickness options, 2:1 angle control, isometric road autotiles, isometric terrain-transition sets, building kits, and Wang corner tilesets with a documented autotiling scheme. RD offers isometric styles, seamless tiling flags and Wang-style tilesets, but its tilesets are top-down. Its seamless tiling flags are not available on its Core and Lite models.

### Cited Findings
- PixelLab create-isometric-tile: `isometric_tile_size` (recommended 16 or 32) and `isometric_tile_shape` (thin ≈15% canvas height, thick ≈25%, block ≈50%). It also takes an init image and a forced palette — [PixelLab OpenAPI](https://api.pixellab.ai/v2/openapi.json)
- PixelLab create-tiles-pro covers:
  - `tile_type` hex, isometric, oblique and others; `tile_size` 16-128
  - `tile_view_angle` 0-90, where "Isometric 30 is 2:1 isometric"; `tile_flat_top_px` 2px "classic" or 4px "modern"
  - `tile_feature`: "roads" (18-config path autotiles, square_topdown and isometric) or "tileset" (16-tile terrain transition, isometric included, with `elevation` cliffs)
  - building kits, `style_images` to match your own tiles, and `target_palette`
  - [PixelLab OpenAPI](https://api.pixellab.ai/v2/openapi.json)
- PixelLab create-tileset (top-down) produces 16 tiles (25 with cliffs at transition_size=1.0), using "Wang corner autotiling" on a vertex grid. Options include `raggedness`, `boundary_amplitude`, reference images per terrain, and a Pro-mode `style_image` "A picture of your game's own art" — [PixelLab OpenAPI](https://api.pixellab.ai/v2/openapi.json). A separate sidescroller tileset endpoint also exists — same source.
- PixelLab's MCP exposes create_isometric_tile, create_topdown_tileset (Wang), create_sidescroller_tileset, and view angles top-down, isometric, oblique and sidescroller — [pixellab.ai/mcp](https://www.pixellab.ai/mcp)
- RD isometric styles: `rd_core__isometric` (12–512px), `rd_pro__isometric` (12–256px), `rd_plus__isometric`, `rd_plus__isometric_asset`, `rd_lite__isometric` — [RD api-examples](https://github.com/Retro-Diffusion/api-examples)
- RD tiles: `tile_x`/`tile_y` seamless flags, "RD Core and RD Lite styles do not support tiling". `rd_tile__tileset` is a "wang-style tileset" from one prompt at 16–32px tiles, and `rd_tile__tileset_advanced` takes inside and outside textures. There are also `single_tile` (16–64), `tile_variation` (16–128, needs an input) and `tile_object` — [RD api-examples](https://github.com/Retro-Diffusion/api-examples). "Seamless tiles and tile objects ... starting at $0.06" — [retrodiffusion.ai](https://www.retrodiffusion.ai/)
- God Mode AI lists "isometric in 8 directions" as a camera view for characters, not tiles — [godmodeai.co](https://www.godmodeai.co/)

### Inferences
- For an isometric ground-tile set in a fixed palette, PixelLab create-tiles-pro (`tile_type=isometric`, `tile_view_angle=30`, `tile_feature=tileset`, `style_images` of existing tiles, and `target_palette`) is the single call closest to the need.

### Gaps
- I found no report on how cleanly PixelLab's isometric transition sets tile in practice. RD's Wang tilesets are not stated to support isometric projection.

## 3. Character work: rotations, animation, skeletons, img2img from your own turnaround, style training

### Takeaway
Both main tools accept your own south-facing sprite and rotate it into 8 directions. PixelLab goes further:
- `direction_images` lets you supply the directions you already drew or rendered, and it generates only the missing ones, consistent with them
- skeleton-posed animation with custom rigs
- style transfer from your own existing characters

That maps closely onto "feed in my rendered turnaround, get an improved version back". RD offers rotation, walk/idle/attack animations from one image, img2img with a strength value, and custom styles built from your images.

### Cited Findings
- PixelLab create-character-v3: `reference_image` (south-facing, max 256x256) is rotated into 8 views, costing `ceil(w*h*8/65536)` generations. With `direction_images`, "Each is used exactly as drawn and v3 generates only the directions you leave out". `n_directions` can be 4 or 8. The result is a persisted, animatable character — [PixelLab OpenAPI](https://api.pixellab.ai/v2/openapi.json)
- PixelLab generate-8-rotations-v3: `direction_images` are "Sprites you already drew for other directions ... the directions it draws match your sprites" — [PixelLab OpenAPI](https://api.pixellab.ai/v2/openapi.json)
- PixelLab create-character-pro: methods include `create_with_style`, `create_from_concept` and `rotate_character`. It takes a reference_image (max 168x168) and `style_character_id` (one of your own characters as the style reference), plus `target_palette` — [PixelLab OpenAPI](https://api.pixellab.ai/v2/openapi.json)
- PixelLab create-character-with-8-directions views: "low top-down", "high top-down", "side", plus an `isometric` flag. Per-direction reference images are possible — [PixelLab OpenAPI](https://api.pixellab.ai/v2/openapi.json)
- PixelLab animation:
  - animate-with-skeleton-v3 (beta): first_frame up to 256x256, 3–15 frames; custom `rig` of 2–64 joints via estimate-custom-skeleton
  - animate-with-text v2/v3
  - interpolation, edit-animation, transfer-outfit (Pro)
  - [PixelLab OpenAPI](https://api.pixellab.ai/v2/openapi.json)
  - The MCP mentions a template library of animations (e.g. "walk") — [pixellab.ai/mcp](https://www.pixellab.ai/mcp)
- PixelLab "improve this sprite":
  - edit-images-v2 with `edit_with_text` or `edit_with_reference` (1–16 images)
  - inpaint-v3
  - image-to-pixelart / image-to-pixelart-pro: converts a rendered image into pixel art. Input up to 2048, output 16–512. A `fixer` "Faithful mode" stays true to the source; the Pro version auto-detects the pixel scale and takes `target_palette`
  - init_image plus init_image_strength on pixflux, bitforge and rotate
  - [PixelLab OpenAPI](https://api.pixellab.ai/v2/openapi.json)
- RD `rd_advanced_animation__rotate`: input 32–256px in multiples of 8, returns 8 directions as a GIF or a 3×3 sheet, $0.10. `rd_advanced_animation__walking`, `idle`, `jump`, `crouch`, `attack` and `custom_action` need an `input_image`. `rd_animation__four_angle_walking` is 48px only — [RD api-examples](https://github.com/Retro-Diffusion/api-examples)
- RD Advanced Animations turn one image into a looping 4–16 frame sheet, "starting at $0.10" — [retrodiffusion.ai](https://www.retrodiffusion.ai/)
- RD img2img: `input_image` with `strength` 0–1 (default 0.75). `image_edit` ($0.12, input ≤256px) and `inpainting` with a mask. RD Core and Pro accept up to 9 reference images — [RD api-examples](https://github.com/Retro-Diffusion/api-examples)
- RD custom styles: the site says My Styles "trains on a handful of your own images", $0.18 per image — [retrodiffusion.ai](https://www.retrodiffusion.ai/). The API docs instead say a custom style is an RD Pro reference template that "requires exactly one reference image", with optional `force_palette` and forced size — [RD api-examples](https://github.com/Retro-Diffusion/api-examples). These conflict; it is likely reference-conditioning rather than fine-tuning.
- God Mode AI: you upload your own character image and get animations (walk, attack, custom actions) in 8-direction isometric, side or top-down views. Exports include sprite sheets, GIF/WebM/MP4 and Spine 3.5–4.2 — [godmodeai.co](https://www.godmodeai.co/)
- Scenario: Pro plan ($45/mo) adds custom model training on your assets. RD models (RD Plus, RD Tile, RD Animation) and a Pixel Art XL model are hosted there — [Cinevva guide, updated Nov 8 2026](https://app.cinevva.com/guides/ai-pixel-art-generators); [Scenario RD essentials](https://help.scenario.com/en/articles/retro-diffusion-models-the-essentials/); [Scenario Pixel Art XL](https://www.scenario.com/models/pixel-art-xl)

### Inferences
- For a pre-rendered 3D turnaround, two likely PixelLab paths are worth testing:
  - (a) Downscale each rendered direction yourself to the game size. Pass south as `reference_image` and the rest as `direction_images` to v3, so only the gaps are generated.
  - (b) Run image-to-pixelart-pro, or edit-images-v2 `edit_with_reference` against a hand-polished hero frame, per direction, with `target_palette`.
- Path (a) keeps your rendered frames unchanged, so "improvement" would come from (b) or inpaint.
- Your own rendered turnaround is already direction-consistent. The AI's main value is likely pixel cleanup and stylisation, not rotation. That puts image-to-pixelart / edit-with-reference ahead of rotation endpoints.

### Gaps
- No found source says whether PixelLab rotation for "isometric" matches an exact 2:1 game camera, or uses its own low/high top-down angles.
- I found no independent quality comparison of PixelLab v3 rotation vs. RD rotate.

## 4. API, MCP, Aseprite, pricing, local/open-weight

### Takeaway
Both PixelLab and RD have a REST API and a hosted MCP server. PixelLab has an Aseprite extension backed by its cloud. RD's Aseprite extension runs locally as a one-time purchase, but uses older, different models and is being phased out. Per-call costs are cents. Open-weight options are generic SD/Flux LoRAs that need post-processing, and several Flux LoRAs are non-commercial.

### Cited Findings
- PixelLab offers a web creator, a browser editor (Pixelorama-based), an Aseprite extension, an API and an MCP "AI Agent Toolkit" — [PixelLab docs](https://www.pixellab.ai/docs). The REST v2 spec is public, with a Python client — [PixelLab OpenAPI](https://api.pixellab.ai/v2/openapi.json). Exports include Aseprite, GIF, ZIP and spritesheet — same source.
- PixelLab per-call API prices (estimates, vary with GPU time):
  - pixflux 64x64 ≈ $0.008
  - Pro image up to 256 ≈ $0.08
  - character with 8 directions at 64 ≈ $0.0173; character v3 at 64 ≈ $0.041; character Pro ≈ $0.08
  - 8 rotations v3 at 64 ≈ $0.0337
  - skeleton animation v3 with 8 frames ≈ $0.0513
  - top-down tileset with 16px tiles ≈ $0.0079
  - [PixelLab API page](https://www.pixellab.ai/pixellab-api)
- PixelLab subscriptions: Tier 1 "Pixel Apprentice" $12/mo, with higher tiers at $24 and $50/mo — [G2 listing](https://ai.g2.com/marketplace/tools/pixellab) (third-party, not verified on the official page, which didn't render). Room generation needs "Pixel Apprentice tier and up" — [pixellab.ai/mcp](https://www.pixellab.ai/mcp)
- RD per call: Lite $0.05, Core $0.10, Pro $0.18. Top-ups from $5 never expire; $0.50 free credit — [retrodiffusion.ai](https://www.retrodiffusion.ai/). API breakdown: rd_fast $0.03, rd_plus $0.06, tilesets $0.10, advanced animations $0.14 ($0.25 custom), free `check_cost` — [RD api-examples](https://github.com/Retro-Diffusion/api-examples)
- RD MCP: `https://mcp.retrodiffusion.ai/mcp`, bearer key, 33 tools including Pixel Fixer, custom styles and async jobs — [RD api-examples](https://github.com/Retro-Diffusion/api-examples)
- RD Aseprite extension:
  - one-time purchase from $65, runs locally, v13.5.0, free updates for buyers — [itch.io Retro Diffusion](https://astropulse.itch.io/retrodiffusion)
  - Lite version $20 — [Cinevva](https://app.cinevva.com/guides/ai-pixel-art-generators)
  - the developer warns not to buy it to get website-quality results ("it is not possible") — [itch.io comments](https://astropulse.itch.io/retrodiffusion/comments)
  - being phased out for a native editor — [Cinevva](https://app.cinevva.com/guides/ai-pixel-art-generators)
  - needs Python 3.10/3.11; Radeon unsupported on Windows (user report) — [itch.io comments](https://astropulse.itch.io/retrodiffusion/comments)
- God Mode AI: $29/mo for 200 generations; packs of $32 for 30 or $100 for 125 credits; 3 free credits; purchases final; REST API and MCP pages listed — [godmodeai.co](https://www.godmodeai.co/). Third-party pricing reports conflict — [gappsy](https://www.gappsy.com/tools/god-mode-ai/), [macmyths](https://macmyths.com/apps/god-mode-ai/)
- Sprite-AI: 15 free generations; Creator $8/mo for 100 tokens — [Cinevva](https://app.cinevva.com/guides/ai-pixel-art-generators). Product Hunt reports plans from $5/mo — [Product Hunt](https://www.producthunt.com/products/sprite-ai/reviews)
- Scenario: free daily allowance, Starter $15/mo, Pro $45/mo — [Cinevva](https://app.cinevva.com/guides/ai-pixel-art-generators)
- Open-weight models:
  - SDXL: nerijs/pixel-art-xl, lizozom/pixel-icon-lora-sdxl, strkyyy/pixel-art-16bit
  - FLUX.1-dev: prithivMLmods/Retro-Pixel-Flux-LoRA, strangerzonehf/Pixelo-Flux, UmeAiRT Modern Pixel art
  - FLUX.1-dev-based LoRAs inherit the FLUX.1-dev non-commercial licence; check each card
  - [HF pixel-art-xl](https://huggingface.co/nerijs/pixel-art-xl), [HF pixel-icon-lora](https://huggingface.co/lizozom/pixel-icon-lora-sdxl), [HF Retro-Pixel-Flux](https://huggingface.co/prithivMLmods/Retro-Pixel-Flux-LoRA), [HF jayavibhav/pixel-art-style](https://huggingface.co/jayavibhav/pixel-art-style)

### Inferences
- For a scripted pipeline (e.g. from a repo, via Claude Code), both MCP servers are usable today. PixelLab's spec is the more granular one for characters and tiles.
- Local/open-weight is the only route with no per-call cost and no vendor dependency. It gives no palette or size guarantees without your own quantize-and-snap step.

### Gaps
- Official PixelLab tier limits (generations per month per tier) were not retrievable; the pricing page returned 404 or didn't render.
- I found no current open-weight model specifically for isometric 2:1 sprites.

## 5. Licensing and commercial terms

### Takeaway
All main paid tools permit commercial use of outputs, free games included. PixelLab forbids training models on its output. Open Flux LoRAs are often non-commercial.

### Cited Findings
- PixelLab: commercial use allowed; "we only ask that you do not train new models with the images". It doesn't train on user inputs and doesn't store images unless a tool says so. Its FAQ references Steam's AI disclosure rules — [PixelLab FAQ](https://www.pixellab.ai/docs/faq). Training on output requires written permission — [Cinevva](https://app.cinevva.com/guides/ai-pixel-art-generators)
- RD: "Outputs are yours", usable in personal and commercial projects — [retrodiffusion.ai](https://www.retrodiffusion.ai/). Local extension output may be used commercially, but models and extension may not be redistributed — [Cinevva](https://app.cinevva.com/guides/ai-pixel-art-generators)
- God Mode AI: a commercial licence is included; assets may be used in shipped commercial games — [godmodeai.co](https://www.godmodeai.co/)
- Sprite-AI: commercial use on paid plans; public-gallery assets are not yours — [Cinevva](https://app.cinevva.com/guides/ai-pixel-art-generators)
- Scenario: commercial use permitted; uniqueness and copyright protection not guaranteed. Leonardo free tier: nonexclusive commercial licence, and Leonardo retains rights — [Cinevva](https://app.cinevva.com/guides/ai-pixel-art-generators)

### Inferences
- Free-game use is covered wherever commercial use is. The practical obligation is Steam's "Pre-Generated" AI disclosure, if the game ships there.

### Gaps
- I did not read the full ToS texts. The licence statements are from FAQs, landing pages and one 2026 comparison guide.

## 6. Real user reports: quality, consistency, cleanup

### Takeaway
User and reviewer reports consistently say every AI sprite still needs manual cleanup at target resolution (stray pixels, pivots, colour drift, frame drift). PixelLab is seen as the strongest for multi-direction and animation consistency. RD is seen as strong at grid- and palette-correct single images, but weaker at keeping one character consistent across poses (older reports). Independent, measured comparisons are essentially absent.

### Cited Findings
- "generator output usually needs manual editing at target resolution". Nearest-neighbour downscaling cannot fix poor silhouettes or frame drift. A posed skeleton in PixelLab "does not guarantee consistent pixels" — [Cinevva, Nov 2026](https://app.cinevva.com/guides/ai-pixel-art-generators)
- PixelLab is called the best option for isometric sprites and directional variants, and the specialist with the largest user base. RD is recommended for Aseprite users who prefer a one-off payment — [freegamesprites 2026](https://freegamesprites.com/news/ai-pixel-art-generation-2026-tools-and-workflows), [llamagen 2026](https://llamagen.ai/articles/best-ai-pixel-art-generators-2026)
- A user comment on RD says the model lacks "the consistency to make the same characters in different poses". This is the local extension, older — [itch.io RD comments](https://astropulse.itch.io/retrodiffusion/comments)
- r/aigamedev (Sep 2025): a thread on generating sprite sheets and then cleaning them up recommends "a little manual intervention" — [r/aigamedev via libreddit](https://libreddit.winscloud.net/r/aigamedev/comments/1nckh1v/using_ai_to_generate_sprite_sheets_and_clean_them)
- A developer write-up explains that AI pixel art looks fake because of off-grid, many-colour output, and builds a grid-snap and quantize fix — [dev.to handsupmin](https://dev.to/handsupmin/why-ai-pixel-art-looks-fake-and-how-i-turned-it-into-real-pixel-art-5b1b), [dev.to jenissimo "How to tame your AI pixel art"](https://dev.to/jenissimo/how-to-tame-your-ai-pixel-art-3pk5)

### Inferences
- Budget for an Aseprite pass on every frame, even with PixelLab palette locking. Expect the AI to save drafting time, not to deliver final frames.

### Gaps
- I found no recent Reddit thread directly comparing PixelLab and RD on isometric consistency. The reports above are mostly blog guides (some SEO-flavoured) and a few comments. No YouTube reviews were checked.
