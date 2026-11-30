# How Reading Works

Hands-on early reading practice for pre-K to grade 3, for home and the classroom.
US English, lowercase letters and their sounds.

**Slice 1** teaches s, a, t, p, i, n and twelve words made from them
(sat, pat, tap, nap, pan, tan, pin, tin, sip, tip, sit, pit), in three activities:

- **Trace and Sound** (`/trace/`): trace a letter stroke by stroke, then hear its sound and see its keyword object.
- **Sound Boxes** (`/boxes/`): push one token into a box for each sound in a word.
- **Blend Slide** (`/blend/`): slide along the ramp under the letters to say each sound, then hear the word.

Every activity runs in 3D (three.js) and falls back to a 2D canvas when WebGL is missing or lost.
`?motion=reduce` (or the system setting) removes bouncing, and `?fallback=1` forces 2D.

## Release gate

```
npm run check            # release channel: fails on any placeholder audio
npm run check:preview    # preview channel: lists placeholders as NOT RELEASE-READY
```

The Docker build runs the check first, so a failing check means no deploy.
The preview service sets `RELEASE_CHANNEL=preview`. A production service would leave it unset (release).

## Audio

- `audio/words/*.mp3` are rendered at build time with Piper (`en_US-ljspeech-medium`) by `scripts/render_audio.py`. Only the MP3 files are committed.
- `audio/phonemes/PLACEHOLDER-*.mp3` are synthetic stand-ins. They are marked `"placeholder": true` in `audio/manifest.json` and block a release until the human recordings arrive with a signed CC0 release.

## Licences

Code: MIT (`LICENSE`). Content and audio: CC0 (`CONTENT-LICENSE.md`). Third-party files: `THIRD_PARTY.md`. Privacy: `PRIVACY.md`.

## CI

`ci/github-check.yml` is the GitHub Actions version of the gate. Move it to `.github/workflows/check.yml` to turn it on (pushing workflow files needs a token with the `workflow` scope). Until then the gate runs in the Docker build, which is what blocks Railway deploys.
