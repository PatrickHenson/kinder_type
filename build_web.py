"""
Build the browser version's generated assets into web/ (run with the project venv:
.venv/bin/python build_web.py):

    web/words.json     dictionary by length, extracted from game.py
    web/audio/*.mp3    one pre-synthesized speech clip per word (Piper, at build time)
    web/audio/welcome.mp3, lesson_complete.mp3
    web/sfx/*.wav      laser / fail / music loop, copied from sounds/

Piper (GPL-3.0) is run as a separate program and never imported; the shipped site contains just
the audio. Requires ffmpeg on PATH. Existing word clips are skipped, so reruns only add new words (phrases are always rebuilt).
"""
import ast
import json
import os
import shutil
import subprocess
import sys
import tempfile

ROOT = os.path.dirname(os.path.abspath(__file__))
WEB = os.path.join(ROOT, "web")
VOICE = os.path.join(ROOT, "voices", "en_US-amy-medium.onnx")
PIPER = os.path.join(os.path.dirname(sys.executable), "piper")
# "Kinnder" is deliberate: it makes the voice pronounce "Kinder" correctly. Screens say "Kinder".
PHRASES = {
    "welcome": "Welcome to Kinnder Type. Who is playing?",
    "lesson_complete": "Great job! Lesson complete.",
}


def load_dictionary():
    tree = ast.parse(open(os.path.join(ROOT, "game.py"), encoding="utf-8").read())
    for node in tree.body:
        if isinstance(node, ast.Assign) and getattr(node.targets[0], "id", "") == "DICTIONARY_BY_LENGTH":
            return ast.literal_eval(node.value)
    raise SystemExit("DICTIONARY_BY_LENGTH not found in game.py")


def to_mp3(src, dst, bitrate="40k"):
    subprocess.run(["ffmpeg", "-y", "-loglevel", "error", "-i", src, "-ac", "1",
                    "-codec:a", "libmp3lame", "-b:a", bitrate, dst], check=True)


def synthesize(texts, out_dir):
    """Speak each text in one run of the piper program; returns the WAV paths in the same order."""
    result = subprocess.run(
        [PIPER, "-m", VOICE, "-d", out_dir, "--output-dir-naming", "timestamp"],
        input="".join(text + "\n" for text in texts), text=True, capture_output=True,
    )
    if result.returncode:
        raise SystemExit("piper failed:\n" + result.stderr)
    # piper logs "Wrote <path>" once per input line, in order
    prefix = "INFO:__main__:Wrote "
    return [line[len(prefix):] for line in result.stderr.splitlines() if line.startswith(prefix)]


def main():
    os.makedirs(os.path.join(WEB, "audio"), exist_ok=True)
    os.makedirs(os.path.join(WEB, "sfx"), exist_ok=True)

    dictionary = load_dictionary()
    with open(os.path.join(WEB, "words.json"), "w") as f:
        json.dump({str(k): v for k, v in dictionary.items()}, f)

    # Kept as WAV: MP3 encoder padding would put an audible gap in the music loop.
    for name in ("laser", "fail", "music_loop"):
        shutil.copyfile(os.path.join(ROOT, "sounds", name + ".wav"), os.path.join(WEB, "sfx", name + ".wav"))

    # Normal mode also speaks single letters and punctuation marks (spoken by name).
    punct = {"p_period": "period", "p_comma": "comma", "p_apostrophe": "apostrophe", "p_dash": "dash",
             "p_semicolon": "semicolon", "p_slash": "slash"}
    items = list(PHRASES.items())
    items += [(c, c) for c in "abcdefghijklmnopqrstuvwxyz"]
    items += list(punct.items())
    items += [(w, w) for ws in dictionary.values() for w in ws]
    todo = [(name, text) for name, text in items
            if name in PHRASES  # phrases may be reworded
            or not os.path.exists(os.path.join(WEB, "audio", name + ".mp3"))]
    with tempfile.TemporaryDirectory() as tmp:
        for (name, _), wav in zip(todo, synthesize([text for _, text in todo], tmp), strict=True):
            to_mp3(wav, os.path.join(WEB, "audio", name + ".mp3"))
            print("made", name)


if __name__ == "__main__":
    main()
