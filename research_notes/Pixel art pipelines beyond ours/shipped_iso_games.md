# How shipped iso and 3/4-view pixel games build their art

Scope note: 17 searches and fetches. The best primary sources were Songs of Conquest (80.lv), Eastward (Game Developer), The Siege and the Sandfox (Game Developer), Graveyard Keeper (Game Developer) and Moonlighter (80.lv). Several requested titles have no public art-process documentation that I could find: Habbo tile spec, FFT/Tactics Ogre internals, Sea of Stars lighting internals, Hyper Light Drifter sprite sizes, Stoneshard paperdolls, Unicorn Overlord, Fae Tactics, Chained Echoes. These are listed under Gaps and are not filled in from memory.

## How do they make ground (tiles, variants, transitions, decals, cliffs, shorelines, water)?

### Takeaway
The best-documented near-iso game with a modern look, Songs of Conquest, does not tile its ground. It generates 3D terrain meshes from a grid with marching squares and splat-blends a few small pixel textures, with noise taken from the texture alpha. Only the objects on top are hand-drawn 2D sprites. That is very close to a rule-drawn height-map engine. The classic tactics games (FFT) also used textured 3D polygon maps with sprite characters.

### Cited Findings
- Songs of Conquest: ground and cliffs are 3D meshes, generated semi-procedurally in chunks by a system called "Cartography" using marching squares — [80.lv](https://80.lv/articles/mixing-2d-billboards-and-3d-environments-in-a-game/)
- Songs of Conquest: UVs come from projection. Splat weights are baked into the mesh's vertex colour channels, and a shader with a texture array blends the materials — [80.lv](https://80.lv/articles/mixing-2d-billboards-and-3d-environments-in-a-game/)
- Songs of Conquest: textures are 128x128 px, about 16 per faction. Grass/dirt/cliff/seabed transitions are splat blends that use each texture's alpha channel as noise input, which gives ragged borders without transition tiles — [80.lv](https://80.lv/articles/mixing-2d-billboards-and-3d-environments-in-a-game/)
- Songs of Conquest: trees, buildings, characters and grass are 2D billboards, tens of thousands on screen and mostly animated. Every animated environment item has exactly 8 frames at a shared framerate so the shader can scroll atlas frames — [80.lv](https://80.lv/articles/mixing-2d-billboards-and-3d-environments-in-a-game/)
- Songs of Conquest: pixel art is drawn in Aseprite, tiles in PyxelEdit, and the game runs in Unity. The team moved from "classic pixel" to "2.5D" with subtle modern shaders at stakeholders' suggestion — [80.lv](https://80.lv/articles/mixing-2d-billboards-and-3d-environments-in-a-game/)
- Final Fantasy Tactics: the maps are textured 3D polygons and the characters are sprites — [Hardcore Gaming 101](https://www.hardcoregaming101.net/final-fantasy-tactics/); [RPGFan](https://www.rpgfan.com/review/final-fantasy-tactics/)
- FFT map files hold XYZ/UV vertices for the polygons plus paletted textures, per modder documentation — [FFHacktics wiki](https://ffhacktics.com/wiki/Maps)
- Eastward: assets drawn in Aseprite are split into parts by their natural structure (a rooftop separate from its wall) and rebuilt in a 3D environment inside the custom Maoi engine. The article does not say whether the ground is tiled — [Game Developer](https://www.gamedeveloper.com/art/eastward-s-creators-share-insights-on-making-pixel-art-adventures)
- Eastward level design advice: use verticality and elevation/staircases so foreground does not hide the player while areas still feel dense — [Game Developer](https://www.gamedeveloper.com/art/eastward-s-creators-share-insights-on-making-pixel-art-adventures)
- The Siege and the Sandfox uses 32x32 tiles. The team found tiles smaller than 32x32 too small to hold real volume in a normal map, unless the whole tile is one big form such as a slab of rock — [Game Developer](https://gamedeveloper.com/art/adding-depth-to-2d-with-hand-drawn-normal-maps-in-i-the-siege-and-the-sandfox-i-)
- Into the Breach maps are only 8x8 tiles, which made hand-designing about 100 maps cheaper than building a procedural system. All pixel art was made in Photoshop — [Game Developer, Road to the IGF](https://gamedeveloper.com/game-platforms/road-to-the-igf-subset-games-i-into-the-breach-i-)
- Water reflections in a Noio (Kingdom dev) project come from a second camera rendering the scene from below. Note: this is from his Cloud Gardens-era interview, not Kingdom itself — [80.lv](https://80.lv/articles/kingdom-developer-on-creating-pixel-environments/)
- Noio's rules for pixel art on 3D geometry: "pixels should align with geometry" and "pixels should be the same size across the model" — [80.lv](https://80.lv/articles/kingdom-developer-on-creating-pixel-environments/)
- Kingdom: rendering at low resolution keeps real-time lights, reflections and shader effects cheap, and the engine adds lighting on top of consistent low-res art. Noio counts the water shader among his favourite parts of the game — [80.lv](https://80.lv/articles/kingdom-how-2-guys-created-a-side-scrolling-strategy); [Game Developer](https://gamedeveloper.com/audio/dev-interview-thomas-van-den-berg)

### Inferences
- Songs of Conquest shows that a commercially praised pixel strategy game can use procedural terrain plus splat blending with noisy alpha, and keep all hand-drawn art on billboards. For a height-map engine with procedural textures this supports the current direction: ragged borders driven by per-texture noise rather than hand-drawn autotile transition sets.
- The fixed "8 frames, one framerate" rule for every animated prop is a cheap constraint worth copying for foliage and water props.
- Noio's two rules (pixels aligned to geometry, uniform pixel size) are the invariant to test whenever the engine draws terrain faces or textures at an angle.

### Gaps
- No primary source on shoreline or animated-water construction in any of the listed iso games (Songs of Conquest says nothing about water beyond the seabed splat).
- No documented tile sizes or variant counts for Eastward, Habbo, Into the Breach (the iso tile size), Chained Echoes, Sea of Stars or Moonlighter.
- No primary source on hand-placed decals versus tiles for any of these titles.
- Tactics Ogre Reborn, Unicorn Overlord and Fae Tactics: not researched or not found in the time available.

## Lighting and shadows: drop vs cast shadows, dynamic lighting on sprites, palette discipline

### Takeaway
Shipped games light pixel sprites in three ways:
1. A screen-space or top-down lightmap with no per-sprite normals (Songs of Conquest).
2. Hand-painted normal or bump maps per sprite or tile (Eastward, Siege and the Sandfox, Graveyard Keeper, Dead Cells).
3. No dynamic lighting at all, with light faked by layered sprites (Moonlighter).

Cast shadows are usually cheap: rotated shadow sprites (Graveyard Keeper), or no dynamic shadows at all (Siege and the Sandfox). Palette discipline under lighting is kept with LUT colour grading, not per-pixel palette snapping.

### Cited Findings
- Songs of Conquest: a real-time lightmap, projected top-down in the shaders, is rendered by a separate camera from special "lighting sprites". It supports light, darkness, colour and cloud shadows. Day/night comes from colour grading plus light and ambient settings, with bloom, vignette and depth of field on top — [80.lv](https://80.lv/articles/mixing-2d-billboards-and-3d-environments-in-a-game/)
- Songs of Conquest's art director wanted "pretty advanced looking lighting and a lot of it" — [Game Rant interview](https://gamerant.com/songs-of-conquest-interview-coffee-stain-publishing-pixel-art-adventure-strategy/)
- Songs of Conquest: no source confirms normal maps on its sprites (the search turned up none) — [80.lv](https://80.lv/articles/mixing-2d-billboards-and-3d-environments-in-a-game/)
- Eastward: bump maps were "hand painted ... one by one to ensure they have the correct lighting performance in-game". Lighting, fog layers and sun beams at dawn and dusk come from the custom Maoi engine — [Game Developer](https://www.gamedeveloper.com/art/eastward-s-creators-share-insights-on-making-pixel-art-adventures)
- Siege and the Sandfox: normals are painted from a "normal map dome" palette or channel by channel, and normalised afterwards with Nvidia's tools. Tools that infer normals automatically (grayscale conversion, shape recognition) were judged less accurate than painting by hand — [Game Developer](https://gamedeveloper.com/art/adding-depth-to-2d-with-hand-drawn-normal-maps-in-i-the-siege-and-the-sandfox-i-)
- Siege and the Sandfox: detailed normals at 32x32 became "a noisy mess", so they favour hard, faceted planes (a barrel reads as an octagon) and avoid the "shiny metallic look" other lit pixel art gets. A limited palette reuses one colour for several angles, so software cannot infer surfaces from colour — [Game Developer](https://gamedeveloper.com/art/adding-depth-to-2d-with-hand-drawn-normal-maps-in-i-the-siege-and-the-sandfox-i-)
- Siege and the Sandfox: light direction is baked into the diffuse first (top-down with a right bias for sprites, camera-facing for background tiles). Normals cost about 3 man-months for all tilesets, about two 2k normal maps cover nearly the whole world, and there are only dynamic lights with no dynamic shadows — [Game Developer](https://gamedeveloper.com/art/adding-depth-to-2d-with-hand-drawn-normal-maps-in-i-the-siege-and-the-sandfox-i-)
- Graveyard Keeper: cast shadows are sprites rotated around a pivot in a vertex shader. Each object has at most 4 shadows (the sun plus the 3 nearest lights), drawn from about 10 reusable shadow shapes hand-adjusted per object — [Game Developer](https://www.gamedeveloper.com/programming/graveyard-keeper-how-the-graphics-effects-are-made)
- Graveyard Keeper: per-sprite normal maps are made by painting light from four sides and merging the four with a script (Sprite Lamp style). A shader fades sprites that sit between a light and the viewer — [Game Developer](https://www.gamedeveloper.com/programming/graveyard-keeper-how-the-graphics-effects-are-made)
- Graveyard Keeper: palette and mood come from 10 LUTs for different times of day, and night lights turn darker and bluer — [Game Developer](https://www.gamedeveloper.com/programming/graveyard-keeper-how-the-graphics-effects-are-made)
- Dead Cells: backgrounds and decorations are drawn in pixel art, then redrawn as normal maps for its dynamic 3D lighting — [80.lv](https://80.lv/articles/interview-with-the-developers-of-dead-cells)
- Children of Morta: frame-by-frame animation, hand-painted art and modern lighting. Pixel animations were scaled about 4x to HD so the lighting has the resolution of a normal 2D game. This is a secondary summary: the TechRaptor page returned 403 to my fetch and the claim comes from the search snippet — [TechRaptor](https://techraptor.net/content/how-dead-mage-created-the-art-for-children-of-morta)
- Moonlighter: no dynamic lighting. Light is faked by layering sprites (the Rynoka night scenes), plus custom shaders and post-processing — [80.lv](https://80.lv/articles/moonlighter-building-pixel-art-preparing-for-switch/)
- Sea of Stars: a "custom-made render pipeline" for dynamic lighting was the starting idea of the project. One programmer (Jeakim Hamel) worked on it full-time for five years, and it ties into a day/night gameplay mechanic — [PlayStation Blog](https://blog.playstation.com/?p=366730); [MobileSyrup](https://mobilesyrup.com/2023/09/11/sea-of-stars-level-design-sabotage-studio-thierry-boulanger-interview/)

### Inferences
- Real-time sun shadows that are geometrically cast are rarer in shipped pixel games than the user's engine already has. Graveyard Keeper approximates them with rotated shadow sprites, and Siege and the Sandfox skips dynamic shadows entirely. The engine is ahead here; the lesson is restraint, not a different technique.
- With a fixed palette of three tones per colour, the Siege and the Sandfox finding matters most: faceted, few-plane normals suit low-res art, smooth gradients become noise. If the engine ever derives sprite lighting, quantising to the three tones per face (like hard facets) fits better than continuous shading.
- LUT-per-time-of-day (Graveyard Keeper) and colour grading (Songs of Conquest) are how shipped games keep mood under lighting without breaking the art. Applying a LUT that maps palette to palette would keep palette discipline.
- Sea of Stars' five programmer-years show that bespoke dynamic pixel lighting is expensive. A small team should reuse simple layers (lightmap, LUT, shadow sprites) rather than chase it.

### Gaps
- Sea of Stars' actual lighting technique (normal maps, height, or something else) has no primary source. One July 2026 foro3d article looked unreliable and was not used.
- Children of Morta's normal-map workflow: not confirmed from a primary source.
- Eastward: no technical detail beyond hand-painted bump maps and layered parts. Its shadow method is undocumented.

## Characters: resolution, directions, frames, hand-drawn share, paperdolls

### Takeaway
Hard numbers are scarce. Where documented, teams cite direction count as the big multiplier: Moonlighter uses 4 views and names equipment-times-directions as 2D's main limitation, and FFT used 4 sprite directions. Hand-drawn frame-by-frame animation remains the norm in the acclaimed titles. Only Eastward documents a split-into-parts puppet approach, and only for environment assets.

### Cited Findings
- Moonlighter: art needs four views, and each weapon or armour piece multiplies the sprite count, which the developer calls a limitation of 2D. Most sprite work and animation was done in Aseprite — [80.lv](https://80.lv/articles/moonlighter-building-pixel-art-preparing-for-switch/)
- FFT uses 4 sprite directions. A forum reply says diagonal attacks would need 3 poses plus 3 mirrored poses. This is an informal modder comment, not an official source — [FFHacktics forum](https://ffhacktics.com/smf/index.php?msg=222779)
- Hyper Light Drifter: Alx Preston switched from HD art to low-res pixel art because HD was unrealistic for one person, and the game runs at 480p. He was lead animator. No sprite sizes or frame counts were published — [Game Developer, Road to the IGF](https://gamedeveloper.com/design/road-to-the-igf-heart-machine-s-i-hyper-light-drifter-i-); [GamingBolt](https://gamingbolt.com/our-game-is-480p-yeah-its-low-resolution-and-very-intentionally-so)
- Kingdom Two Crowns: Noio calls pixel art economical for him, and leaving it was never considered — [Game Developer](https://gamedeveloper.com/design/-i-kingdom-two-crowns-i-and-the-practical-intersection-of-pixel-art-and-roguelike-design)
- Eastward: a two-person core team over 6+ years, published by Chucklefish, says "every single detail" was handcrafted. No character resolution, direction or frame counts are given — [Game Developer](https://www.gamedeveloper.com/art/eastward-s-creators-share-insights-on-making-pixel-art-adventures)
- Habbo: an artist says the whole style (furni, pets, avatars) rests on isometric art rules, and consistency comes from reusing outlines and parts of earlier furni. This is a community Q&A, not an official spec — [HabboLife Forum](https://www.habbolifeforum.com/t34881-com-summer-school-qa-feat-notmiceelf-part-1)
- Paperdoll layering in indie devlogs (not shipped AAA-indie titles): modular head, torso and legs layers, with textures chosen by ID such as `chainmail_armor` — [Chains on Sand devlog](https://tabulaforge.itch.io/chains-on-sand/devlog/931183/devlog-5-visuals-overhaul-modular-paperdolls); [Sigil of Kings](https://byte-arcane.github.io/sigil-of-kings-website/2022/02/03/composable-sprites-part-2)
- Stoneshard: the public updates cover reworked weapon and armour sprites, not the layering method — [GameBanshee, Update #33](https://gamebanshee.com/k448y)

### Inferences
- An 8-facing layered puppet already beats what Moonlighter calls 2D's main cost (equipment times directions). The documented games pay that cost by hand; a procedural puppet avoids it. The trade-off is the hand-animated feel that reviewers praise in HLD, Children of Morta and Eastward.
- Eastward's "split by natural structure, then rebuild in 3D" step for props is the same idea as a layered puppet. It supports drawing parts once and composing them by rule.

### Gaps
- No primary source gives frames per animation, sprite height in pixels, or 4 vs 8 directions with mirroring for Eastward, Children of Morta, Sea of Stars, Chained Echoes, Stoneshard or Songs of Conquest.
- Habbo's exact avatar and tile dimensions (often quoted as 64x32 tiles) were not confirmed by any source found.

## Interviews or talks on production cost and shortcuts

### Takeaway
The documented cost figures point the same way: hand-drawn lighting data costs months, and bespoke lighting pipelines cost years. Teams cut cost with small shared texture sets, fixed animation frame counts, reusable shadow shapes, low render resolution, and hand-made content where the scope is small.

### Cited Findings
- Siege and the Sandfox: about 3 man-months of hand-painted normals for all foreground and background tilesets — [Game Developer](https://gamedeveloper.com/art/adding-depth-to-2d-with-hand-drawn-normal-maps-in-i-the-siege-and-the-sandfox-i-)
- Sea of Stars: one programmer full-time for five years on the lighting pipeline — [MobileSyrup](https://mobilesyrup.com/2023/09/11/sea-of-stars-level-design-sabotage-studio-thierry-boulanger-interview/)
- Songs of Conquest shortcuts: about 16 textures of 128 px per faction, faction atlases to limit draw calls, a fixed 8-frame animation length, and origin positions baked into generated meshes so billboards need no per-object draw call — [80.lv](https://80.lv/articles/mixing-2d-billboards-and-3d-environments-in-a-game/)
- Graveyard Keeper shortcut: about 10 reusable shadow sprite shapes for all objects — [Game Developer](https://www.gamedeveloper.com/programming/graveyard-keeper-how-the-graphics-effects-are-made)
- Into the Breach shortcut: 8x8 maps made hand-designing about 100 maps cheaper than procedural generation — [Game Developer](https://gamedeveloper.com/game-platforms/road-to-the-igf-subset-games-i-into-the-breach-i-)
- Hyper Light Drifter shortcut: pixel art chosen over HD as the only feasible scope for one artist — [Game Developer](https://gamedeveloper.com/design/road-to-the-igf-heart-machine-s-i-hyper-light-drifter-i-)
- Moonlighter shortcut: no dynamic lighting, just layered sprites. The team says its hardest problem was staying financially afloat while doing client work — [80.lv](https://80.lv/articles/moonlighter-building-pixel-art-preparing-for-switch/)

### Inferences
- For a small team with procedural terrain, the high-return borrowings are Songs of Conquest-style splat blending with noisy alpha, fixed frame counts, LUT time-of-day grading and a few reusable shapes. Hand-painted normal maps for everything are the expensive option with the weakest fit for a rule-drawn engine.

### Gaps
- No GDC talk transcripts were retrieved. Talks on Eastward, Sea of Stars or Songs of Conquest may exist but were not found or checked.
