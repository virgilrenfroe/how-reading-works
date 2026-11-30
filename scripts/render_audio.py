#!/usr/bin/env python3
"""Render word audio (and clearly marked placeholder phonemes) with Piper.

Build machine only. Piper is GPL-3.0, so it is installed in a virtual environment
OUTSIDE this repo and never shipped; only the MP3 files it produces are committed.

  python3 -m venv ../how-reading-works-tools/.venv
  ../how-reading-works-tools/.venv/bin/pip install piper-tts==1.8.0
  ../how-reading-works-tools/.venv/bin/python scripts/render_audio.py \
      --model ../how-reading-works-tools/voices/en_US-ljspeech-medium.onnx --voice ljspeech

Writes audio/words/<word>.mp3, audio/phonemes/PLACEHOLDER-<g>.mp3 (only where no
human recording exists yet) and audio/manifest.json.
"""
import argparse, json, os, subprocess, sys, tempfile, wave
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
ALLOWED_VOICES = {"ljspeech", "kristin"}

# Raw IPA for the placeholder phonemes (Piper reads [[ ... ]] as phonemes).
# Continuous sounds are lengthened; stops are a single short burst.
PLACEHOLDER_IPA = {"s": "sːːː", "a": "æːː", "t": "t", "p": "p", "i": "ɪːː", "n": "nːːː"}


def sh(*cmd):
    subprocess.run(cmd, check=True, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)


def to_mp3(wav_path, mp3_path):
    # Trim silence at both ends, then normalise loudness for small speakers; mono 22.05 kHz, 64 kbps.
    sh("ffmpeg", "-y", "-loglevel", "error", "-i", str(wav_path),
       "-af", "silenceremove=start_periods=1:start_threshold=-50dB:start_silence=0.02,"
              "areverse,silenceremove=start_periods=1:start_threshold=-50dB:start_silence=0.05,areverse,"
              "loudnorm=I=-18:TP=-2:LRA=7,apad=pad_dur=0.04",
       "-ac", "1", "-ar", "22050", "-codec:a", "libmp3lame", "-b:a", "64k",
       "-map_metadata", "-1", "-id3v2_version", "0", "-write_xing", "0", str(mp3_path))


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--model", required=True)
    ap.add_argument("--voice", required=True, choices=sorted(ALLOWED_VOICES))
    args = ap.parse_args()

    from piper import PiperVoice, SynthesisConfig  # GPL tool, build machine only

    voice = PiperVoice.load(args.model)
    seq = json.loads((ROOT / "content/sequence.json").read_text())
    words = json.loads((ROOT / "content/words.json").read_text())["words"]
    keywords = [json.loads((ROOT / f"content/letters/{g['g']}.json").read_text())["word"] for g in seq["graphemes"]]

    man_path = ROOT / "audio/manifest.json"
    old = json.loads(man_path.read_text()) if man_path.exists() else {"phonemes": {}, "words": {}}
    out = {
        "about": "Audio for slice 1. Word clips are rendered with Piper; phoneme clips marked placeholder are synthetic stand-ins and block a release.",
        "phonemes": {},
        "words": {},
    }
    (ROOT / "audio/words").mkdir(parents=True, exist_ok=True)
    (ROOT / "audio/phonemes").mkdir(parents=True, exist_ok=True)

    def render(text, mp3, length_scale=1.0):
        with tempfile.TemporaryDirectory() as td:
            wav_path = Path(td) / "x.wav"
            with wave.open(str(wav_path), "wb") as wf:
                voice.synthesize_wav(text, wf, syn_config=SynthesisConfig(length_scale=length_scale))
            to_mp3(wav_path, mp3)

    for w in dict.fromkeys(words + keywords):
        rel = f"audio/words/{w}.mp3"
        render(w, ROOT / rel, 1.15)
        out["words"][w] = {"file": rel, "voice": args.voice, "engine": "piper"}
        print("word", w)

    for g in seq["graphemes"]:
        key = g["g"]
        prev = old.get("phonemes", {}).get(key)
        if prev and not prev.get("placeholder") and (ROOT / prev["file"]).exists():
            out["phonemes"][key] = prev  # keep the human recording
            continue
        rel = f"audio/phonemes/PLACEHOLDER-{key}.mp3"
        render(f"[[ {PLACEHOLDER_IPA[key]} ]]", ROOT / rel, 1.0)
        out["phonemes"][key] = {"file": rel, "placeholder": True, "note": "synthetic stand-in, not release-ready"}
        print("placeholder phoneme", key)

    man_path.write_text(json.dumps(out, indent=2, ensure_ascii=False) + "\n")


if __name__ == "__main__":
    sys.exit(main())
