# Letter scenes capture sheet

Done-frame stills for Trace and Sound, Fresh morning look only.

- `screenshots/trace-{a–z}-done-1280.png` — desktop
- `screenshots/trace-{a–z}-done-390.png` — phone width
- `screenshots/trace-{a–z}-done-1280-reduce.png` — reduced motion
- `sheet-1280.png` / `sheet-390.png` / `sheet-1280-reduce.png` — contact sheets

Regenerate:

```bash
DONE_ONLY=1 WIDTHS=1280,390 LETTERS=abcdefghijklmnopqrstuvwxyz \
  node tests/capture-trace.mjs docs/letter-scenes/screenshots
DONE_ONLY=1 MOTION=reduce WIDTHS=1280 LETTERS=abcdefghijklmnopqrstuvwxyz \
  node tests/capture-trace.mjs docs/letter-scenes/screenshots
```

See `LETTER-STATUS.md` at the repo root for per-letter status.
