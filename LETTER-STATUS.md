# Letter scenes status (A–Z)

Fresh morning palette only (sky-blue wall, birch desk, red letter).
Budgets (from art-pass notes): ≤40 draw calls / ≤40k triangles on the done frame.

| Letter | Keyword | Phoneme | Status | Object instancing | Notes |
|--------|---------|---------|--------|-------------------|-------|
| a | apple | AE | rough | no (lathe + stem/leaf meshes) | Toy apple present; not instanced; polish below nest/pan |
| b | — | — | missing | — | No letter JSON / recipe wired |
| c | — | — | missing | — | `cup` recipe exists in objects.js but unused |
| d | — | — | missing | — | |
| e | — | — | missing | — | |
| f | — | — | missing | — | |
| g | — | — | missing | — | |
| h | — | — | missing | — | |
| i | igloo | IH | done | yes (snow blocks + lumps) | Strong polish reference |
| j | — | — | missing | — | |
| k | — | — | missing | — | |
| l | — | — | missing | — | |
| m | — | — | missing | — | |
| n | nest | N | done | yes (twigs + eggs) | Strong polish reference |
| o | — | — | missing | — | |
| p | pan | P | done | no (merged body + handle) | Strong polish reference; few draws by merge |
| q | — | — | missing | — | |
| r | — | — | missing | — | |
| s | sun | S | done | yes (rays) | Polished; shader pulse on rays |
| t | top | T | rough | no (merged lathe bands) | Toy top present; needs pass vs nest/pan |
| u | — | — | missing | — | |
| v | — | — | missing | — | |
| w | — | — | missing | — | |
| x | — | — | missing | — | |
| y | — | — | missing | — | |
| z | — | — | missing | — | |

## Counts (before pass)

- **done:** 4 (i, n, p, s)
- **rough:** 2 (a, t)
- **missing:** 20 (b–h, j–m, o, q–r, u–z)

## Letter tip / guide dots

Every Trace scene already uses InstancedMesh for tip caps and guide dots in `scene3d.js`. The “Object instancing” column above is about the keyword toy.

## Frame drops

_(filled after capture / profiling)_

## Sound match checks

_(filled after keyword audit)_
