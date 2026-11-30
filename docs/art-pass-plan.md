# Trace and Sound art pass (branch `art-pass`, not deployed)

**Idea:** a sunny wooden play desk by a window. Every object is a painted wooden toy.
Tracing paints the letter: it starts as bare birch wood and turns glossy red as the child traces it.

## What changed
- **Letter:** the same exact Andika centerline and the same even radius. Bare birch wood grain before tracing, then glossy painted lacquer (clearcoat) after. No more clay.
- **Scene:** a honey-maple plank desk, a warm wall lit by a soft window, a warm studio environment for reflections, and one soft window-light shadow (512 px map on phones, 1024 on desktop). Contact blobs are kept, faint.
- **Objects:**
  - Sun: a glossy toy sun with a friendly face, alternating pointed rays and a soft halo.
  - Nest: woven twig rim, loose straws and sticks, a fibrous cup, and 3 speckled pale blue eggs sitting inside, tipped toward the child.
- **UI (trace page only, `body.look-wood`):**
  - wooden-token step badges (the active one is painted red);
  - a flash-card word card with a honey top band;
  - a wooden letter tray;
  - top buttons that look pressable.
  Text stays Andika in the DOM, and all new colour pairs are checked by `npm run check`.

## Budgets (measured with renderer.info on the "done" frame, shadow pass included)
s/sun 12 draw calls / 17.3k triangles; n/nest 15 / 28.6k; a/apple 17 / 21.7k. Limits are 40 / 40k. DPR stays capped at 1.5, and there is no post-processing. All textures are drawn on small canvases (64–512 px), with no image files.

## Next, if approved
Bring the apple, top, pan and igloo into the same toy style. Apply the look to Sound Boxes and Blend Slide. Profile a real mid-range phone.

## Instancing pass (local branch only, not deployed)

- **Nest:** about 370 twigs drawn in one InstancedMesh from a 40-triangle twig. The vertex shader picks one of 4 template kink profiles per instance. Each twig also gets its own length, thickness, tint, bend and twist, seeded once when the scene loads, and bends toward the cup so the twigs hug it. Seven crossing diagonal layers make the weave, with a heaped rim, a few base twigs and loose straws. Instance matrices are rotation and translation only (no scale, so never negative). A bark texture carries the detail, and the eggs sit inside a fibre cup lining.
- **Sun rays:** 12 instances that pulse in the vertex shader (uTime + gl_InstanceID), with no CPU matrix updates. The pulse holds still under reduced motion.
- **Letter:** a parallel-transport swept tube. The first frame lies in the letter plane, so the flat front faces the viewer. For a closed stroke the leftover twist is spread along the length so the seam closes. The trail is built once and grows by setDrawRange. The untraced ghost is one merged mesh across all strokes. Tip caps and guide dots are one InstancedMesh each.
- **Tiles (Sound Boxes, Blend Slide):** all tiles of one shape go in one InstancedMesh, with colour from instanceColor and finish from a 2x2 atlas cell per instance. All blob shadows are one instanced quad with per-instance opacity. Glyphs stay as DOM text in Andika, by rule.
- **Shadows:** the shadow map is used for the letter only; objects get blob (contact) shadows. Bounding spheres are computed after instances are placed.
