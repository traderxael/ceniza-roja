#!/usr/bin/env python3
"""
Generador gratuito de voces en español latino para CENIZA ROJA v2.

Backends soportados:
  - edge (default): Microsoft Neural TTS gratis vía `edge-tts` + masterización FFmpeg.
  - voicestudio: Endpoint local OpenAI-compatible (`/v1/audio/speech`) de repos
                 gratuitos como `jamiepine/voicebox` o `debpalash/VoiceStudio`.

Uso:
  python scripts/generate_voices.py --backend edge
  python scripts/generate_voices.py --backend voicestudio --api-url http://127.0.0.1:8000/v1/audio/speech
"""

import argparse
import asyncio
import json
import os
import shutil
import subprocess
import sys
import tempfile
import urllib.request
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
MANIFEST_PATH = ROOT / "scripts" / "voice_manifest.json"
OUT_VOICES = ROOT / "public" / "audio" / "voices"
OUT_RADIO = ROOT / "public" / "audio" / "radio"

FILTERS = {
    "narrator": (
        "highpass=f=70,lowpass=f=11000,"
        "equalizer=f=130:t=q:w=1.2:g=3.5,"
        "equalizer=f=3200:t=q:w=1.5:g=1.5,"
        "acompressor=threshold=-18dB:ratio=3:attack=15:release=140,"
        "aecho=0.8:0.7:28:0.16,loudnorm=I=-15:TP=-1.5:LRA=9"
    ),
    "clean": (
        "highpass=f=85,lowpass=f=12000,"
        "equalizer=f=2400:t=q:w=1.4:g=2.0,"
        "acompressor=threshold=-16dB:ratio=2.8:attack=10:release=120,"
        "loudnorm=I=-15:TP=-1.5:LRA=8"
    ),
    "radio": (
        "highpass=f=360,lowpass=f=3100,"
        "acompressor=threshold=-20dB:ratio=6:attack=5:release=60,"
        "acrusher=level_in=1:level_out=0.9:bits=11:mode=log:aa=1,"
        "loudnorm=I=-16:TP=-1.5:LRA=6"
    ),
    "radio_heavy": (
        "highpass=f=300,lowpass=f=2700,"
        "equalizer=f=950:t=q:w=1.0:g=4,"
        "acompressor=threshold=-22dB:ratio=8:attack=4:release=50,"
        "acrusher=level_in=1.2:level_out=0.85:bits=9:mode=log:aa=1,"
        "loudnorm=I=-15:TP=-1.5:LRA=5"
    ),
}


def has_ffmpeg() -> bool:
    return shutil.which("ffmpeg") is not None


def apply_ffmpeg_filter(src_path: Path, dst_path: Path, filter_key: str) -> None:
    if not has_ffmpeg():
        shutil.copyfile(src_path, dst_path)
        return
    af = FILTERS.get(filter_key, FILTERS["clean"])
    cmd = [
        "ffmpeg", "-y", "-hide_banner", "-loglevel", "error",
        "-i", str(src_path),
        "-af", af,
        "-ar", "24000", "-ac", "1", "-b:a", "72k",
        str(dst_path),
    ]
    res = subprocess.run(cmd, capture_output=True, text=True)
    if res.returncode != 0:
        print(f"[warn] ffmpeg fallback for {dst_path.name}: {res.stderr.strip()}", file=sys.stderr)
        shutil.copyfile(src_path, dst_path)


async def synth_edge(text: str, voice: str, rate: str, pitch: str, raw_path: Path) -> None:
    import edge_tts
    comm = edge_tts.Communicate(text=text, voice=voice, rate=rate, pitch=pitch)
    await comm.save(str(raw_path))


def synth_voicestudio(text: str, speaker: str, api_url: str, raw_path: Path) -> None:
    payload = json.dumps({
        "model": "tts-1",
        "voice": speaker.lower(),
        "input": text,
        "response_format": "mp3",
    }).encode("utf-8")
    req = urllib.request.Request(
        api_url,
        data=payload,
        headers={"Content-Type": "application/json"},
        method="POST",
    )
    with urllib.request.urlopen(req, timeout=120) as resp:
        raw_path.write_bytes(resp.read())


async def process_item(item: dict, cast: dict, out_dir: Path, args, sem: asyncio.Semaphore) -> tuple[str, bool]:
    dst = out_dir / f"{item['id']}.mp3"
    if dst.exists() and not args.force and dst.stat().st_size > 1500:
        return (item["id"], True)

    profile = cast.get(item["w"], cast["NARR"])
    filter_key = item.get("filter") or profile.get("filter", "clean")

    async with sem:
        with tempfile.TemporaryDirectory() as td:
            raw = Path(td) / f"{item['id']}.raw.mp3"
            for attempt in range(3):
                try:
                    if args.backend == "voicestudio":
                        await asyncio.to_thread(
                            synth_voicestudio, item["t"], item["w"], args.api_url, raw
                        )
                    else:
                        await synth_edge(
                            item["t"],
                            profile["edge_voice"],
                            profile.get("rate", "+0%"),
                            profile.get("pitch", "+0Hz"),
                            raw,
                        )
                    if raw.exists() and raw.stat().st_size > 400:
                        await asyncio.to_thread(apply_ffmpeg_filter, raw, dst, filter_key)
                        return (item["id"], True)
                except Exception as exc:
                    if attempt == 2:
                        print(f"[error] {item['id']} failed: {exc}", file=sys.stderr)
                        return (item["id"], False)
                    await asyncio.sleep(1.2 * (attempt + 1))
    return (item["id"], False)


async def main() -> int:
    parser = argparse.ArgumentParser(description="Genera las voces en español latino de CENIZA ROJA v2.")
    parser.add_argument("--backend", choices=["edge", "voicestudio"], default="edge")
    parser.add_argument("--api-url", default="http://127.0.0.1:8000/v1/audio/speech")
    parser.add_argument("--force", action="store_true", help="Regenera todos los MP3 aunque ya existan")
    parser.add_argument("--concurrency", type=int, default=4)
    args = parser.parse_args()

    manifest = json.loads(MANIFEST_PATH.read_text(encoding="utf-8"))
    cast = manifest["cast"]
    OUT_VOICES.mkdir(parents=True, exist_ok=True)
    OUT_RADIO.mkdir(parents=True, exist_ok=True)

    sem = asyncio.Semaphore(max(1, args.concurrency))
    tasks = []
    for item in manifest["voices"]:
        tasks.append(process_item(item, cast, OUT_VOICES, args, sem))
    for item in manifest["radio"]:
        tasks.append(process_item(item, cast, OUT_RADIO, args, sem))

    results = await asyncio.gather(*tasks)
    ok = sum(1 for _, s in results if s)
    fail = [i for i, s in results if not s]
    print(f"Voces generadas: {ok}/{len(results)} (backend={args.backend}, ffmpeg={has_ffmpeg()})")
    if fail:
        print("Fallaron:", ", ".join(fail), file=sys.stderr)
        return 1
    return 0


if __name__ == "__main__":
    raise SystemExit(asyncio.run(main()))
