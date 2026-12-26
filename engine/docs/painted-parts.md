# Painted parts in the puppet — plan

History: this plan is finished and went further. Characters are now drawn from the sheets in `engine/character/images/` alone
(`body-sprites.ts`), so the rule body, the item formats and the parts editor it speaks of are gone.

Goal: characters as good as an AI-made turnaround (shaded volumes, anatomy, hair in curls), while keeping
the wardrobe, the poses and the 3-tone palette. Not a new system: paint more of what the puppet already
draws, and let rules keep doing what they do well (placing, posing, colour swaps, wear).

## Decisions

- **Painting is done by hand**, or with an image AI used manually, then cleaned up by hand. No AI service in
  the pipeline: PixelLab was tried and did not give usable results.
- **All three builds (thin, slim, sturdy) have to be supported in the end.** The test uses one build only.
- **The test is small**: the slim build and a handful of assets (below). Roll-out comes after a yes.

## What we know

- **Size and palette are not the limit.** An AI turnaround downscaled to its real grid is 20×40 cells, the
  same height as our puppet (41). Snapped to our 62 colours it keeps its quality; only skin gets patchy
  (`art-test/target/downscale-8x.png`). The gap is the drawing.
- **An outline does not help** (PixelLab test, `art-test/character/comparison-8x.png`).
- **Shipped games** (Stardew, Habbo, Mana Seed, LPC; `reports/Pixel art pipelines beyond ours.md`) paint
  the body and paint each item per facing; rules only place and recolour. Nobody rotates pixel parts.
- **What the puppet has** (`engine/core/puppet.ts`):
  - Head items are already painted stamps per view (`head`, `headBehind`, own `views` S/N/E, `left`), placed rigidly on the neck.
  - Tops are a rigid torso stamp, front and back only (`torso: StampPair`); straight views are derived.
  - A torso stamp's rows below the hips are a skirt. Each row is stretched towards the knee that swings out, so the hem follows the stride.
  - Torso stamps are drawn for the slim build and fitted to the others by repeating or dropping a column each side of the middle (`fitted`).
  - The bare torso is a rule-drawn block with one shaded side.
  - Arms and legs are rule-drawn strips (`drawLimb`), coloured along their length (`arm`, `leg`) with one shaded edge.
  - The parts editor (`tools/parts`, `engine/character/parts.ts`) already paints over any stamp of any item, with onion skins (`tools/images/underlay.ts`).

So head and hair can be painted today. The flat look comes mostly from the bare body and the limbs, which
nothing lets us paint.

## The one idea, and where it stops

**Painted shapes carry the tone, items carry the colour.** A palette cell is a colour key plus a tone
(base, shade, light). A body part is painted in skin, in all three tones. Clothing on it keeps each pixel's
painted tone and swaps only the key, as a sleeve does in Stardew. One painted arm then serves every shirt,
skin colour and wear, and no item needs painted limbs.

This covers what follows the body: sleeves, trousers, shorts, leggings, fitted tops. **It does not cover
skirts and dresses.** They hang from the hips with a shape of their own, and the gap between the legs is
filled. They stay painted item stamps (step 4).

## Rules for painting

From the test so far and from how shipped games do it (`reports/Pixel art pipelines beyond ours.md`):

- **Paint what shows.** Clothes and hair cover most of the bare torso; Stardew keeps its base body rough for the same
  reason. Spend the effort on the head, face, hair, arms and legs before polishing the body under a top.
- **Keep the mannequin.** A painted body keeps the rule body's outline: the same widths at the shoulders, waist and hips.
  Every top is fitted to those widths, so a body that drifts breaks every item drawn for it. Shade and shape inside the
  outline, not past it.
- **Light from the top or the front, never from one side.** Facings 1, 2 and 5 are their twins mirrored, so a highlight
  painted on the left turns up on the right there. The rules shade the far side, which stays the far side when mirrored;
  painted stamps have no such rule.

## The test set

Slim build, frame `f`, the girl from the AI target, in the wardrobe's own items:

- the head and face: the head is drawn by code (`base.ts`), so it joins the bare body in step 2; the eyes, mouths and
  brows are the `faces` sheet and can be painted now
- long hair: Long wavy side part (`recipe-hair-loose-0`), the long hair the wardrobe has as an item (the
  built-in `long` style is code)
- the bare body
- a tank top: Tank top (`recipe-tops-1`)
- shorts: Knee-length shorts (`recipe-everyday-4`)
- one skirt: Short two-tier leaf skirt (`sprite-leafskirt-2`)

The skirt is in the set because it is the case the one idea does not cover.

## Steps

Each step ends with the girl beside her AI target, in all eight facings and in the walk. The user decides
whether to go on.

0. **Target as underlay** (script, no engine change). Snap an AI turnaround to the palette, cut it into the
   five drawn views, line each up with the puppet's standing pose, and save it where the image editor shows
   underlays. The downscale script already does the snapping.
   Done when: every drawn view of the parts editor can show the target behind the puppet.
   **Done:** `python3 engine/scripts/reference.py <turnaround>` (from the game's root, needs Pillow) writes the game's
   `reference` sheet. The parts editor's eye button lays it over the figure, and the image editor shows it under a
   part's stamp, lined up where that stamp sits on the standing figure. Left-hand stamps (`left.*`) get the mirrored facing.
   **Removed since:** the `reference` sheet, its script and everything that showed or took from it (the eye button, Take from reference).

1. **Paint what is paintable now** (content only). Paint over the long hair (every layer, `headBehind` and the
   left-hand ones too), the tank top's and the shorts' torso stamps, and the faces if they need it, with the target
   underneath. The parts editor's Body choice shows the figure as `f`, and its eye button the target over it.
   Done when: the hair matches the target. This also shows how much is left.

2. **A painted bare body and head** (engine). Add an optional painted torso per drawn view to the look: skin from
   shoulders to hips in three tones, anchored on the chest like a top's stamp. Draw it in place of the rule
   block wherever there is one, and keep the block otherwise. The bare head gets the same: a painted head per view
   in place of the code-drawn one, the face still laid on it. For the test: slim, frame `f`, 5 torsos and 5 heads.
   Done when: the bare torso reads as a body (waist, chest, shading where parts meet) and the head as the target's.
   **Built:** `engine/character/body.ts`. The parts editor lists Body (slim, m) and Body (slim, f) first. Each starts as the rule body frozen
   (torso front and back, its own torsos for S, N and E, kept as `views.*.behind`; the head and its views), and is stored in
   `parts.json` as `body-<build>-<frame>`. `lookOf` lays a painted one on (`Look.body`, drawn as an open torso, never fitted),
   every skin pixel in the character's own skin. Laid on unpainted, it draws pixel for pixel as the rules do (`tests/body.test.ts`).
   **Take from reference** (parts editor, Pixels) fills every layer of the picked item from the reference, in the item's own colour
   with three tones by lightness. A body takes the reference's skin inside its own shape. A torso layer takes what is not skin or
   hair inside its shape, in whole pieces. A head layer takes the colours mostly under it, wherever they reach. A layer where
   too little is found stays as it was. First pass with this reference: the hair and shorts take well. The crop top shares its dark colours with
   the hair, so the tank top stayed rule-drawn. The body is mostly under clothes and hair, so little of its own shows.

3. **Limbs with volume, by rule** (engine). Give `drawLimb` three tones across the limb (light on the lit
   edge, base, shade on the far edge), a taper (wider at the shoulder and thigh), and knees and elbows. The
   tank top and shorts keep these tones (the one idea).
   Done when: arms and legs look round in all eight facings and in the walk.
   Only if the rule falls short: **3b, painted limb segments.** Upper and lower arm and leg painted per view
   at three angles (hanging, 45°, out), the pose picking the nearest. These are pre-drawn angles, never rotated pixels.

4. **Skirts and dresses as painted stamps** (engine). Stretching rows towards the knees would smear painted
   folds. Instead, a skirt gets painted **stride variants** per view (legs together, mid-step, full step),
   and the pose picks the nearest by how far the knees have swung out, as 3b picks limb angles. Without
   variants it falls back to today's stretching. For the test: one skirt, 5 views × 3 strides.
   Done when: the skirt holds its folds in the walk and does not show the legs through it.

## After the test: all builds

Every painted body and every painted top or skirt multiplies by builds:
- **Body:** 3 builds × 2 frames × 5 views = 30 pictures, paid once.
- **Tops and skirts:** `fitted`'s column repeat may smear painted shading on thin and sturdy builds. Fit the
  slim stamps by rule first, and paint a build's own stamp only where the fit looks wrong.
- **Limbs:** the rule in step 3 already takes the build's limb width, so nothing to paint, unless 3b was needed.
- **Straight views of tops:** torso stamps would need own `views` (S, N, E), as head items have. Add it only if
  the derived straight views look wrong.

Not planned: painting whole bodies per animation frame. Poses stay rule-driven unless the walk still looks
stiff after steps 2–4.

## Checks

After each engine step:
- `npm test` and `npm run build`, plus `(cd engine && npx tsc --noEmit -p .)` for `engine/ui` and `engine/tools`.
- `npm run check:turntable` and `scripts/parts-check.mjs` in `engine/`, for every item in all five views.
- The parts editor and the wardrobe by eye.

Engine edits stay local patches until `/engine-promote`.

## Cost of the test

| Step | Code | Painting |
|---|---|---|
| 0 | one small script | — |
| 1 | none | head, hair, top: about 15 stamps |
| 2 | one optional stamp per view in the look, plus its draw and fallback | 5 torsos |
| 3 | tones and taper in `drawLimb` | none (3b: about 60 small stamps) |
| 4 | stride variants for skirt stamps, picked by stride | 15 skirt stamps |

## Open question

- **Skin tones:** skin was the one part that suffered on snapping. Is a fourth skin tone, or a second skin
  ramp, acceptable in the palette? It can wait until step 2 shows whether three tones are enough.
