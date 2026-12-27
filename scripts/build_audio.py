"""Generate the MP3 clips listed in scripts/audio/clips.json.

edge-tts output (Microsoft Edge neural voices) is cached untouched in scripts/.cache/raw/<lang>/<raw>;
each clip is then transcoded to 24 kbps mono into public/audio/<lang>/<file> with the bundled ffmpeg.
Raw files that already exist (or legacy files in public/audio named like raw ones) are reused, so nothing is
downloaded twice.
"""
import asyncio
import json
import random
import re
import shutil
import subprocess
import sys
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

import truststore

truststore.inject_into_ssl()

import edge_tts  # noqa: E402
import imageio_ffmpeg  # noqa: E402

ROOT = Path(__file__).resolve().parent.parent
OUT = ROOT / "public" / "audio"
RAW = ROOT / "scripts" / ".cache" / "raw"
FFMPEG = imageio_ffmpeg.get_ffmpeg_exe()
CONCURRENCY = 4
ATTEMPTS = 5


async def download(sem, clip, done):
    raw = RAW / clip["lang"] / clip["raw"]
    async with sem:
        last = None
        for attempt in range(ATTEMPTS):
            try:
                tmp = raw.with_suffix(".tmp")
                await edge_tts.Communicate(clip["text"], clip["voice"]).save(str(tmp))
                if tmp.stat().st_size < 500:
                    raise RuntimeError("clip too small")
                tmp.replace(raw)
                done["ok"] += 1
                if done["ok"] % 100 == 0:
                    print(f"  downloaded {done['ok']} / {done['todo']}", flush=True)
                return
            except Exception as e:  # noqa: BLE001
                last = e
                await asyncio.sleep(2**attempt)
        done["failed"].append((clip["file"], repr(last)))


def transcode(clip):
    src = RAW / clip["lang"] / clip["raw"]
    dst = OUT / clip["lang"] / clip["file"]
    tmp = dst.with_suffix(".tmp.mp3")
    r = subprocess.run(
        [FFMPEG, "-y", "-loglevel", "error", "-i", str(src), "-ac", "1", "-ar", "24000", "-b:a", "24k", str(tmp)],
        capture_output=True,
    )
    if r.returncode != 0 or not tmp.exists() or tmp.stat().st_size < 200:
        tmp.unlink(missing_ok=True)
        return clip["file"]
    tmp.replace(dst)
    return None


def duration(path):
    r = subprocess.run([FFMPEG, "-i", str(path)], capture_output=True, text=True)
    m = re.search(r"Duration: (\d+):(\d+):(\d+\.\d+)", r.stderr)
    return int(m[1]) * 3600 + int(m[2]) * 60 + float(m[3]) if m else None


async def main():
    clips = json.loads((ROOT / "scripts" / "audio" / "clips.json").read_text(encoding="utf8"))
    for lang in ("he", "en"):
        (OUT / lang).mkdir(parents=True, exist_ok=True)
        (RAW / lang).mkdir(parents=True, exist_ok=True)

    # reuse pre-existing outputs named like raw files (first 48 kbps generation) as raw sources
    reused = 0
    for c in clips:
        raw = RAW / c["lang"] / c["raw"]
        legacy = OUT / c["lang"] / c["raw"]
        if not raw.exists() and legacy.exists() and c["raw"] != c["file"]:
            shutil.copy2(legacy, raw)
            reused += 1
    if reused:
        print(f"reused {reused} existing clips as raw sources")

    need_raw = [c for c in clips if not (RAW / c["lang"] / c["raw"]).exists() and not (OUT / c["lang"] / c["file"]).exists()]
    print(f"{len(clips)} clips, {len(need_raw)} to download")
    done = {"ok": 0, "todo": len(need_raw), "failed": []}
    sem = asyncio.Semaphore(CONCURRENCY)
    await asyncio.gather(*(download(sem, c, done) for c in need_raw))

    todo = [c for c in clips if not (OUT / c["lang"] / c["file"]).exists() and (RAW / c["lang"] / c["raw"]).exists()]
    print(f"transcoding {len(todo)} clips to 24 kbps")
    with ThreadPoolExecutor(8) as pool:
        bad = [b for b in pool.map(transcode, todo) if b]

    wanted = {(c["lang"], c["file"]) for c in clips}
    for lang in ("he", "en"):
        for f in (OUT / lang).glob("*"):
            if (lang, f.name) not in wanted:
                f.unlink()

    missing = [c["file"] for c in clips if not (OUT / c["lang"] / c["file"]).exists()]
    size = sum(f.stat().st_size for f in OUT.rglob("*.mp3"))
    print(f"downloaded {done['ok']}, download failures {len(done['failed'])}, transcode failures {len(bad)}, missing {len(missing)}, total {size / 1e6:.1f} MB")
    for f, e in done["failed"][:10]:
        print("  FAILED", f, e[:120])

    sample = random.Random(1).sample([c for c in todo if (OUT / c["lang"] / c["file"]).exists()], min(10, len(todo)))
    for c in sample:
        a = duration(RAW / c["lang"] / c["raw"])
        b = duration(OUT / c["lang"] / c["file"])
        flag = "ok" if a is not None and b is not None and abs(a - b) <= 0.06 else "MISMATCH"
        print(f"  duration {c['file']}: raw {a:.3f}s -> 24k {b:.3f}s {flag}")
        if flag != "ok":
            missing.append(c["file"])
    sys.exit(1 if missing else 0)


asyncio.run(main())
