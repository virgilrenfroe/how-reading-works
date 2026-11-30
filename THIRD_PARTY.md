# Third-party material

Every file listed here is pinned by sha256 in `data/SOURCES.json` and checked by `npm run check`.

| What | Where in this repo | Source | Licence | Shipped to learners? |
|---|---|---|---|---|
| three.js 0.170.0 (`three.module.min.js`) | `vendor/three/` | npm `three@0.170.0` | MIT (`vendor/three/LICENSE`) | Yes |
| Andika 7.000 Regular and Bold, unmodified WOFF2 | `fonts/` | SIL International Andika release | SIL Open Font License 1.1 (`fonts/Andika-OFL.txt`); "Andika" is a Reserved Font Name, so the files are not subset or altered | Yes |
| CMU Pronouncing Dictionary | `data/cmudict.dict` | cmusphinx/cmudict, commit 74790861f652b15e4ac49015a90074ad62a27690 | BSD-style (`data/cmudict.LICENSE`) | No (build check only) |
| Alphabet prototype (stroke tracer, letter scene, 3D objects, 2D fallback, appear motion) | `src/core/` | Our own earlier alphabet-webgl prototype, copied in and adapted (relative three import, dot strokes, "show me" playback, new object recipes) | MIT, same as this repo | Yes |

## Build-time tools (not shipped)

| Tool | Use | Licence | How we keep it out |
|---|---|---|---|
| Piper TTS (`piper-tts`) | Renders the word audio files once, on a build machine | GPL-3.0 | Installed in a virtual environment outside this repo. Only the rendered `.mp3` files are committed. `npm run check` fails if any Piper, espeak or ONNX file is in the served tree or in `package.json`. |
| Piper voice `en_US-ljspeech-medium` | The voice for word audio | Model card: trained on the LJ Speech dataset, which is public domain | The model file is never committed; only its audio output. |
| Pillow, scikit-image, fontTools, brotli | `scripts/glyph_centerlines.py` reads the shipped Andika WOFF2 and derives the letter stroke paths | HPND / BSD-3 / MIT / MIT | Build machine only; only the resulting `content/letters/*.json` is committed. The font itself is not modified. |
| ffmpeg | Converts rendered WAV to MP3 | LGPL/GPL (system package) | Build machine only. |

## Test-only tools (dev dependencies, never shipped)

Playwright (Apache-2.0), @axe-core/playwright and axe-core (MPL-2.0), pa11y (LGPL-3.0). They run against a local server and are not part of the image.

## Art pass (branch only): assets considered

All art on the art-pass branch is procedural (our own code, MIT): canvas-drawn wood, wall, straw and egg textures, and three.js primitives. No third-party models or textures are included. Free options checked and not used:

| Option | Stated licence | Why not used |
|---|---|---|
| 3dassets.dev "Nest with eggs" GLB | CC0 1.0 (stated on its asset page; AI-made) | 5.5k triangles plus GLTFLoader to vendor; style did not match; procedural looked as good |
| kernelCAD bird nest | CC0 (catalog page) | Needs export from their studio; procedural preferred |
| Poly Haven / ambientCG wood textures | CC0 | Image files add weight; canvas wood at 256–512 px reads well |
