# Letter scenes status (A–Z)

Fresh morning palette only (sky-blue wall, birch desk, red letter).
Budgets: ≤40 draw calls / ≤40k triangles on the done frame (from art-pass notes).

| Letter | Keyword | Phoneme | Status | Object instancing | Notes |
|--------|---------|---------|--------|-------------------|-------|
| a | apple | AE | done | yes (lacquer flecks) | Sound match ✓ |
| b | ball | B | done | yes (panel wedges) | Sound match ✓ |
| c | cup | K | done | yes (band studs) | Hard c /k/ ✓ |
| d | dog | D | done | yes (legs, ears, spots) | Sound match ✓ |
| e | egg | EH | done | yes (speck bumps) | Sound match ✓ |
| f | fish | F | done | yes (scales) | Sound match ✓ |
| g | goat | G | done | yes (legs, horns) | Hard g ✓ |
| h | hat | HH | done | yes (band studs) | Sound match ✓ |
| i | igloo | IH | done | yes (snow blocks + lumps) | Sound match ✓ |
| j | jam | JH | done | yes (fruit bits) | Sound match ✓ |
| k | kite | K | done | yes (tail bows) | Sound match ✓ |
| l | leaf | L | done | yes (vein ticks) | Sound match ✓ |
| m | moon | M | done | yes (craters) | Sound match ✓ |
| n | nest | N | done | yes (twigs + eggs) | Polish reference |
| o | octopus | AA | done | yes (tentacles) | Short o ✓ |
| p | pan | P | done | letter tips only (merged body) | Polish reference |
| q | quilt | K | done | yes (patches) | /k/ as in quilt ✓ |
| r | ring | R | done | yes (gems) | Sound match ✓ |
| s | sun | S | done | yes (rays) | Sound match ✓ |
| t | top | T | done | yes (crown studs) | Sound match ✓ |
| u | umbrella | AH | done | yes (canopy segments) | Short u ✓ |
| v | van | V | done | yes (wheels, windows) | Sound match ✓ |
| w | web | W | done | yes (strands) | Sound match ✓ |
| x | xylophone | Z | done | yes (bars) | Initial x as /z/ (xylophone) ✓ |
| y | yarn | Y | done | yes (strand loops) | Sound match ✓ |
| z | zip | Z | done | yes (teeth) | Sound match ✓ |

## Counts (after this pass)

- **done:** 26
- **rough:** 0
- **missing:** 0

Every Trace scene also uses InstancedMesh for tip caps and guide dots in `scene3d.js`.

## Sound match

All 26 keywords start with the taught letter and the taught CMUdict phoneme (`npm run check:preview` letters section passes).  
Note: **x → xylophone** uses phoneme **Z** (as in the word’s onset), not /ks/.

## Frame rate / budgets

Measured during `tests/capture-trace.mjs` on SwiftShader (software GL) — FPS numbers there are **not** laptop-GPU realistic (medians ~4–7 fps). Use draw-call / triangle budgets instead:

- All scenes stayed **under 40 draw calls** and **under 40k triangles** on the done frame.
- Heaviest: **n/nest** (~11 calls / ~24.9k tris). Next: **m/moon**, **y/yarn**, **b/ball** (~11–13k–15k tris).
- **No scene exceeded the triangle/draw budget.** No scene flagged as a laptop frame-drop candidate from those budgets.

Reduced-motion (`?motion=reduce`) captures for all 26 at 1280 are under `docs/letter-scenes/screenshots/*-reduce.png` and `docs/letter-scenes/sheet-1280-reduce.png`.

## Screenshots

- Per-letter done stills: `docs/letter-scenes/screenshots/trace-{letter}-done-{1280|390}.png`
- Contact sheets: `docs/letter-scenes/sheet-1280.png`, `sheet-390.png`, `sheet-1280-reduce.png`
