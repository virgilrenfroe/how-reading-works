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
