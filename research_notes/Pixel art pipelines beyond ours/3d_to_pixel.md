# 3D-to-pixel-art pipelines in games and indie work (and what transfers to a rule-based 2D engine)

Research date: 2026-12-04. Some planned sources could not be fetched: the Blender Studio blog and Elliot Bentine's Medium post returned 403, and the Dead Cells mirror on jikguard did not contain the article. t3ssel8r's own videos and code are not text sources, so his work is described here through dated community write-ups that cite him.

## 1. Dead Cells (Motion Twin): what they did and what they had to fix by hand

### Takeaway
Dead Cells used deliberately simple 3D models in 3ds Max. A homebrew tool rendered each frame tiny (a character is about 50 px tall) with **no anti-aliasing**, plus a **normal map**, and a basic toon shader then lit the frames. Flickering pixels between frames were accepted and not cleaned by hand, so the pipeline stayed fast. Shadows were hand-drawn per frame in the ScarKrow prototype and replaced by the lighting system in Dead Cells.

### Cited Findings
- The author is Thomas Vasseur (Motion Twin artist). The piece is a Game Developer "Art Design Deep Dive" from 25 Jan 2018 — [Game Developer](https://www.gamedeveloper.com/production/art-design-deep-dive-using-a-3d-pipeline-for-2d-animation-in-i-dead-cells-i-)
- Pipeline: a simple pixel-art model sheet, then a basic 3D model and skeleton in 3ds Max, exported as FBX. A homebrew tool renders the mesh at very small size **without anti-aliasing** to get the pixel look — [Game Developer](https://www.gamedeveloper.com/production/art-design-deep-dive-using-a-3d-pipeline-for-2d-animation-in-i-dead-cells-i-)
- Characters are about 50 px tall, which is too small to justify detailed modelling — [Game Developer](https://www.gamedeveloper.com/production/art-design-deep-dive-using-a-3d-pipeline-for-2d-animation-in-i-dead-cells-i-)
- Each frame is exported as a PNG **plus a normal map**, and a basic toon shader uses the normal map to show volume — [Game Developer](https://www.gamedeveloper.com/production/art-design-deep-dive-using-a-3d-pipeline-for-2d-animation-in-i-dead-cells-i-)
- Animation is keyframed and "pose-to-pose". In-betweens are added only after key timing works, before or after keys rather than evenly between them. VFX carry motion and impact — [Game Developer](https://www.gamedeveloper.com/production/art-design-deep-dive-using-a-3d-pipeline-for-2d-animation-in-i-dead-cells-i-)
- Hand work: ScarKrow (the predecessor) had shadows hand-drawn on every frame, and Dead Cells avoided that with its lighting system. **Flickering pixels were left in**: they could be cleaned by hand but were not, to keep iteration fast. Lower detail was an accepted trade-off for better animation — [Game Developer](https://www.gamedeveloper.com/production/art-design-deep-dive-using-a-3d-pipeline-for-2d-animation-in-i-dead-cells-i-)
- Biggest win: reusing 3D parts (armour, body parts) across new monsters, and making retakes by moving keys — [Game Developer](https://www.gamedeveloper.com/production/art-design-deep-dive-using-a-3d-pipeline-for-2d-animation-in-i-dead-cells-i-); also the Habr interview summary — [Habr](https://habr.com/post/416589)
- Dan Moran (Makin' Stuff Look Good) recreated the pipeline in Unity with normal-mapped sprite lighting. Code is at GitHub Broxxar/PixelArtPipeline. 80.lv write-up dated 11 Sep 2018 — [80.lv](https://80.lv/articles/case-study-dead-cells-character-art-pipeline)

### Inferences
- Dead Cells' look comes from two pieces: a low-res, unfiltered render for the silhouette, and a normal map plus toon ramp for the light. Our engine already draws shapes by rules and lights them with base/shade/light. The transferable part is the normal-driven light band: per pixel, pick shade/base/light from N·L against fixed thresholds. Smooth gradients should not be used.
- Their choice to tolerate per-frame flicker suggests that temporal pixel noise matters less in fast action than in slow, calm scenes like an island walk.

### Gaps
- The exact toon thresholds, the palette handling, and whether outlines were drawn or rendered are not stated in the article.
- The GDC talk and video by Motion Twin were not reviewed (not text).

## 2. t3ssel8r-style real-time 3D pixel art: outlines, light bands, camera snapping, grass, water

### Takeaway
The community reconstructions agree on a short list of techniques:
- a one-pixel outline from depth discontinuities that **darkens**;
- a one-pixel highlight from normal discontinuities on **convex** edges only, which **lightens**;
- a few toon bands, not one;
- a camera snapped to a texel-sized grid in view space, with the sub-pixel remainder re-added as a screen-space offset so motion stays smooth and pixels do not "creep";
- flat-lit billboard grass that takes the terrain's light and shadow so it blends in.

### Cited Findings
- t3ssel8r's early videos (circa 2020) showed pixel-perfect procedural outlines, with edge highlights that appeared only on convex edges — [David Holland, 2024-09-24, updated 2025-05-26](https://davidholland.netlify.app/articles/3d-pixel-art-rendering)
- Outlines come from screen depth and normal textures. A 4-neighbour (up/down/left/right) kernel keeps lines 1 px thick. Depth drives object outlines, normals drive edge highlights, and convex edges are found with cross products of neighbouring normals plus heuristics. The author says no outline setup is perfect for all models and angles at this resolution, so values are tuned per scene — [David Holland](https://davidholland.netlify.app/articles/3d-pixel-art-rendering)
- Another reconstruction (2022-08-02) combines depth, normal and scene colour. The depth difference is clamped to one side so the line is 1 px wide and falls on one side of the edge. Normal edges are filtered by a direction vector and gated by depth, which removes lines outside the object and on **concave** edges. **Depth edges darken the scene colour and normal edges lighten it**, blended by multiply/pow so the outline keeps the hue of the surface under it — [kyriota.com](https://kyriota.com/2022/08/02/UnityPixelatedArtStyleInURP/)
- Cel shading was extended from one lit/unlit border to several shadow borders — [kyriota.com](https://kyriota.com/2022/08/02/UnityPixelatedArtStyleInURP/)
- Pixel-stable camera: snap the camera to a view-aligned, texel-sized grid to remove pixel creep, then shift the upscaled output back by the snap error in screen space to keep motion smooth — [David Holland](https://davidholland.netlify.app/articles/3d-pixel-art-rendering)
- Light: smoothed directional-light attenuation reduces shadow flicker, noise on normals reduces shadow popping on flat surfaces, outline brightness is tied to the lighting, and cloud shadows come from a global noise texture — [David Holland](https://davidholland.netlify.app/articles/3d-pixel-art-rendering)
- Grass: billboard quads lit evenly so they blend with the terrain, and sampling the shadow map so each quad gets one consistent light value — [David Holland](https://davidholland.netlify.app/articles/3d-pixel-art-rendering). Attempts to replicate t3ssel8r's grass are ongoing community topics — [Godot forum](https://forum.godotengine.org/t/trying-to-replicate-t3ssel8r-grass-shader/123816)
- Water: refraction plus orthographic planar reflections, which were more reliable than screen-space reflections. Outlines stay visible under water, and waves come from one procedural texture packing direction, variance and timing into its channels — [David Holland](https://davidholland.netlify.app/articles/3d-pixel-art-rendering)
- t3ssel8r animates characters for his 3D pixel game in Cascadeur — [Cascadeur blog](https://cascadeur.com/blog/general/making-an-animation-for-a-3d-pixel-art-game)
- Open-source shaders in the same style ("3D Pixel art outline & highlight", MIT) exist for Godot — [Godot Shaders](https://godotshaders.com/shader/3d-pixel-art-outline-highlight-post-processing-shader/)

### Inferences
- These rules do not depend on a 3D renderer, as long as the 2D engine knows per pixel which object it is (≈ depth) and the facing direction (≈ normal), which our ground/wall faces already imply:
  - **Outer outline** = darkest tone where the object meets something further away, on one side only (1 px).
  - **Inner line** = only between faces of the same object that differ a lot.
  - **Convex-edge highlight** = the *light* tone along convex creases (e.g. the top edge of a cliff face or step), never along concave ones.
- Darkening by multiplying the neighbouring surface colour corresponds to "one tone down from the colour underneath" in a 3-tone palette. That is effectively automatic sel-out (see section 4).
- Camera snapping is only relevant if the camera moves in sub-pixel steps. In a fixed-resolution 2D engine, snapping the camera and sprite positions to whole pixels is the equivalent.

### Gaps
- t3ssel8r's own code and his exact band counts were not available as text. The claims above are second-hand reconstructions.

## 3. Other examples: HD-2D, A Short Hike, Shadowglass, 90s pre-rendered sprites (StarCraft, Diablo, Fallout, Rare)

### Takeaway
90s pre-rendered sprites hid their 3D origin through **low resolution and the 256-colour palette**. Hand touch-ups went only where rendering failed (effects, organic rocks). HD-2D does the reverse: hand-drawn sprites in a 3D world. Its stated problems were sprites that look like paper sheets, camera rotation limits, and sprites that looked "lonely" until the tile and colour density was raised. Modern real-time projects (Shadowglass) say the hard part is not the pixelation but tuning light so details survive a restricted palette.

### Cited Findings
- StarCraft: an informal article (DTF, 2024-02-06) claims about 99% of the art was 3D baked into sprites and tiles, with the method partly adopted from Blizzard North's Diablo work. Isometric tiles were built in 3D and cut into rule-combined templates. Directions were reduced from a planned 32 to 16, and to 9 for many units, because of RAM. Low resolution hides the 3D forms, while higher resolution exposes them. Zerg buildings were modelled, with only the damage "wound" effects hand-drawn. Brood War rocks were hand-drawn and stand out stylistically. **Informal source; quotes from ex-devs not verified** — [DTF](https://dtf.ru/gamedev/2472464-starcraft-handmade-2d-art-is-a-lie)
- 256-colour targets caused unintended hue shifts when renders were mapped to the palette, and palette reduction sometimes gave pleasing contrast (fan site, undated) — [ibmfiles.com](https://ibmfiles.com/pages/3dstudio.htm)
- Rare (Donkey Kong Country era): renders had millions of colours. Rare built its own tool to edit the palette of rendered characters, and props had to share a 16-colour palette. Taken from a Twitter thread summary; not fetched in full — [Thread Reader](https://threadreaderapp.com/thread/1151506921754517506.html)
- Fallout 1/2: named as a pre-rendered example, but I found no process detail — [DTF](https://dtf.ru/gamedev/2472464-starcraft-handmade-2d-art-is-a-lie)
- Octopath Traveler (HD-2D): the producer said combining UE4's 3D art with 2D pixels would look "new and fresh". A point light added with VFX casts character shadows onto the environment (Unreal spotlight, 2019-10-25) — [Unreal Engine](https://www.unrealengine.com/spotlights/octopath-traveler-s-hd-2d-art-style-and-story-make-for-a-jrpg-dream-come-true)
- Octopath II: the backgrounds are almost all 3D, and making them look natural next to the sprites was a struggle. Flat sprites read as paper sheets. The team had to find how far the camera could rotate before the image broke (up to ~90° in battle effects and 180° in some events) — [Unreal Engine](https://www.unrealengine.com/developer-interviews/octopath-traveler-ii-builds-a-bigger-bolder-world-in-its-stunning-hd-2d-style); [Nintendo Life, Oct 2022](https://www.nintendolife.com/news/2022/10/octopath-traveler-ii-devs-aimed-to-make-its-hd-2d-visuals-picture-perfect)
- A Short Hike: a forum account says the game uses reduced-palette textures on 3D models, renders to a low-res texture, and colour-grades in post to tighten the palette further. **Not developer-confirmed**. Robinson-Yu gave a GDC 2020 talk on the art style, which I did not review — [itch.io post](https://itch.io/post/2065934) (search-result summary)
- Project Shadowglass (80.lv, 2026-05-19, lead dev Dominick John): a 3D perspective camera with point filtering, LUTs and "deeper pixel stabilization" (not explained), a restricted palette with full-spectrum fog, toon light and hard shadows. Problems and fixes:
  - wrong ambient made brick lines muddy in the limited palette, fixed by tuning ambient;
  - a light aimed toward the camera flattened forms, fixed by adding a secondary form light;
  - default attenuation blurred where shadows start, fixed by tuning the curves;
  - distant objects turned to pixel noise, fixed with separate near/far asset versions.
  - Distant objects also need fewer animation frames — [80.lv](https://80.lv/articles/interview-how-project-shadowglass-creates-its-impossible-fully-3d-pixel-art-look)

### Inferences
- In 90s games, the palette was the main thing that made renders read as pixel art. That supports keeping our fixed 3-tone palette as the hard constraint, applied at the end.
- Shadowglass's "near and far versions" and HD-2D's "raise tile density" are both about detail per pixel. Small objects need simplified shapes (fewer tone changes), not shrunken detailed ones.
- A secondary fill light corresponds, in a 3-tone system, to making sure every visible form shows at least two of the three tones.

### Gaps
- Eastward: I found no source saying 3D was used to aid its art. Sonic Mania and Hades were not researched (Hades is painted 2D, not pixel art). Unicorn Overlord was not found.
- There is no primary Blizzard, Interplay or Westwood source on the palette-reduction steps.

## 4. Specific techniques: light ramps, dithering, sel-out, rim light, orphan pixels/jaggies, sub-pixel animation, RotSprite

### Takeaway
The known artefacts of rendered pixel art are:
- **creep**: the pixel shape changes under sub-pixel motion;
- **shimmer/moiré**: dither and repeating patterns flicker as things move;
- **jaggies**: broken 2:1 staircases with stray 1×1 pixels;
- **inconsistent pixel sizes** from non-integer scaling;
- **frame-to-frame flicker**.

The fixes are positional snapping, integer scale, clean 2:1 projection angles, little or no dithering on moving things, and outline colour taken from the neighbouring surface (sel-out).

### Cited Findings
- Creep: pixel shape changes as an object moves relative to the camera because of sub-pixel motion, most visible in outlines. Fixed by snapping relative motion — [ProPixelizer docs](https://propixelizer.github.io/docs/tips_and_tricks/artefacts)
- Moiré/shimmer: dither or repeating patterns beating against the pixel grid flicker in motion. Fixed by larger pixels or integer pixel ratios — [ProPixelizer docs](https://propixelizer.github.io/docs/tips_and_tricks/artefacts). Low-res targets shimmer distractingly when objects or the camera move — [search-result summary of Medium dotcrossdot](https://medium.com/dotcrossdot/pixel-graphics-post-effect-shader-6761f2762d5d)
- Jaggies: a 2×1 staircase interrupted by a stray 1×1 pixel. Fixed with a projection giving clean 2:1 lines (camera rotation 30/45/0) and edge kernels or a pixel-art AA filter — [ProPixelizer docs](https://propixelizer.github.io/docs/tips_and_tricks/artefacts)
- Non-integer upscaling gives uneven row and column sizes — [ProPixelizer docs](https://propixelizer.github.io/docs/tips_and_tricks/artefacts)
- Sel-out: the outline takes the bordering pixel's colour one shade darker. It is described as AA applied to outlines, and it works on internal lines too, using the colour of the part nearest the viewer. It has a mixed reputation because people overuse it — [itch.io tutorial](https://itch.io/t/2422252/pixel-tutorial-selective-outlines); [Lospec](https://lospec.com/articles/pixel-art-outlines-part-2-using-color); [Lospec](https://lospec.com/articles/pixel-art-outlines)
- Light ramps: several toon bands rather than one, and smoothed attenuation to stop banding flicker — [kyriota.com](https://kyriota.com/2022/08/02/UnityPixelatedArtStyleInURP/); [David Holland](https://davidholland.netlify.app/articles/3d-pixel-art-rendering)
- Rim/edge light: convex-edge highlights from normal discontinuities, see section 2 — [David Holland](https://davidholland.netlify.app/articles/3d-pixel-art-rendering)
- RotSprite (by Xenowhirl): upscale 8× with a modified Scale2× that treats *similar* pixels as equal, optionally choose a rotation offset that avoids boundary samples, rotate with nearest-neighbour while downsampling back to 1×, and optionally restore lost single-pixel details — [Wikipedia: Pixel-art scaling algorithms](https://en.wikipedia.org/wiki/Pixel-art_scaling_algorithms)
- Sub-pixel motion in camera work: render snapped, then offset the upscaled image by the remainder — [David Holland](https://davidholland.netlify.app/articles/3d-pixel-art-rendering)

### Inferences
- Ordered dithering is the technique most likely to look fake in motion, because of shimmer. If used at all, it belongs on static, world-anchored surfaces (pattern aligned to world pixels, not screen), never on moving sprites.
- Orphan-pixel cleanup corresponds to a rule pass after drawing: replace isolated 1×1 tone islands and stair breaks with the majority neighbour tone.

### Gaps
- I found no measured comparison of ordered dithering against no dithering in rendered pixel art, only artefact descriptions.
- Classic sub-pixel animation (shifting tones to suggest sub-pixel movement in sprites) was not covered in the sources fetched.

## 5. What looks fake about 3D-rendered pixel art, and which tricks transfer to our 2D rule engine (fixed palette, base/shade/light, fixed low resolution)

### Takeaway
"Fake" comes from:
- pixel noise (flicker, creep, shimmer, orphan pixels);
- too much detail per pixel;
- flat or wrong light that loses form in a limited palette;
- smooth gradients and too many colours instead of chosen bands;
- uniform black outlines;
- sprites that read as paper next to 3D worlds.

Most fixes are rules, so they transfer well to a 2D engine.

### Cited Findings
- Dead Cells accepted flickering pixels as the cost of speed — [Game Developer](https://www.gamedeveloper.com/production/art-design-deep-dive-using-a-3d-pipeline-for-2d-animation-in-i-dead-cells-i-)
- Higher resolution exposes the 3D origin of baked sprites, while low resolution hides it — [DTF](https://dtf.ru/gamedev/2472464-starcraft-handmade-2d-art-is-a-lie)
- Limited-palette detail loss (muddy lines), flattened form, blurred shadow onset and distant noise each needed a lighting or asset fix — [80.lv Shadowglass](https://80.lv/articles/interview-how-project-shadowglass-creates-its-impossible-fully-3d-pixel-art-look)
- Viewers thought Shadowglass clips were AI or pre-rendered. Polish made it look non-real-time — [80.lv Shadowglass](https://80.lv/articles/interview-how-project-shadowglass-creates-its-impossible-fully-3d-pixel-art-look)
- HD-2D: flat sprites look like paper, and sprites looked lonely until tile and colour density increased — [Unreal Engine](https://www.unrealengine.com/developer-interviews/octopath-traveler-ii-builds-a-bigger-bolder-world-in-its-stunning-hd-2d-style); [search summary of Famitsu via Siliconera](https://www.siliconera.com/?p=683405)
- No outline setup works for every angle at low resolution, so it needs per-scene tuning — [David Holland](https://davidholland.netlify.app/articles/3d-pixel-art-rendering)

### Inferences (transfer to our engine)
These transfer directly, as cheap rules:
1. **Band lighting by facing**: tone = light/base/shade from the face normal against the sun direction with fixed thresholds (the Dead Cells toon plus normal map idea). Our faces already have a direction.
2. **Asymmetric edges**: a darker outline only on the silhouette side away from the viewer or light, and a *light* 1 px highlight on convex top edges (cliff lips, step tops, roof ridges), never on concave creases (t3ssel8r style).
3. **Coloured outlines (sel-out)**: the outline is the shade tone of the surface it borders, not black, and is dropped between same-surface regions.
4. **Clean-up pass**: remove orphan 1×1 tone pixels and enforce clean staircases (1:1, 2:1) on edges.
5. **Integer positions and scale**: snap sprites and camera to whole pixels, and use integer upscale only. This removes creep and uneven pixels.
6. **No screen-space dithering on moving things**: world-anchored if used at all.
7. **Detail by distance and size**: small objects get fewer tone changes. Make sure each form shows at least two of three tones (Shadowglass's secondary-light fix, done as a rule).
8. **Rotation of sprites**: RotSprite-style (upscale with similarity, rotate nearest, downsample) if rotating pixel sprites is ever needed.

Low value or not applicable: offline renders with normal maps (we draw by rules), planar reflections and refraction, volumetric rays, and per-scene outline tuning. A 3-tone palette makes hue-shift problems from palette mapping a non-issue.

### Gaps
- None of the sources describe a fully rule-based 2D engine reproducing these effects. The transfer list is my inference, not documented practice.
