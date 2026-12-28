"""Kokoro-ONNX synthesis worker (U5). Runs inside the private Speech venv
with model files kept outside the repo. Prints JSON on stdout:
{"voice": ..., "sample_rate": ..., "duration": ..., "path": ...}
"""
import argparse
import json
import os
import sys

import soundfile as sf
from kokoro_onnx import Kokoro


def main() -> int:
    parser = argparse.ArgumentParser()
    parser.add_argument("--model", required=True)
    parser.add_argument("--voices", required=True)
    parser.add_argument("--text", required=True)
    parser.add_argument("--voice", required=True)
    parser.add_argument("--out", required=True)
    parser.add_argument("--lang", default="en-us")
    parser.add_argument("--speed", type=float, default=1.0)
    args = parser.parse_args()
    kokoro = Kokoro(args.model, args.voices)
    samples, sample_rate = kokoro.create(args.text, voice=args.voice, speed=args.speed, lang=args.lang)
    sf.write(args.out, samples, sample_rate)
    print(json.dumps({"voice": args.voice, "sample_rate": sample_rate, "duration": round(len(samples) / sample_rate, 3), "path": args.out}))
    return 0


if __name__ == "__main__":
    sys.exit(main())
