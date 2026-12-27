"""Generate the MP3 clips listed in scripts/audio/clips.json with Microsoft Edge neural voices (edge-tts)."""
import asyncio
import json
import sys
from pathlib import Path

import truststore

truststore.inject_into_ssl()

import edge_tts  # noqa: E402

ROOT = Path(__file__).resolve().parent.parent
OUT = ROOT / "public" / "audio"
CONCURRENCY = 4
ATTEMPTS = 5


async def make(sem, clip, done):
    path = OUT / clip["lang"] / clip["file"]
    async with sem:
        for attempt in range(ATTEMPTS):
            try:
                tmp = path.with_suffix(".tmp")
                await edge_tts.Communicate(clip["text"], clip["voice"]).save(str(tmp))
                if tmp.stat().st_size < 500:
                    raise RuntimeError("clip too small")
                tmp.replace(path)
                done["ok"] += 1
                if done["ok"] % 100 == 0:
                    print(f"  {done['ok']} / {done['todo']}", flush=True)
                return
            except Exception as e:  # noqa: BLE001
                await asyncio.sleep(2**attempt)
                last = e
        done["failed"].append((clip["file"], repr(last)))


async def main():
    clips = json.loads((ROOT / "scripts" / "audio" / "clips.json").read_text(encoding="utf8"))
    for lang in ("he", "en"):
        (OUT / lang).mkdir(parents=True, exist_ok=True)
    wanted = {(c["lang"], c["file"]) for c in clips}
    for lang in ("he", "en"):
        for f in (OUT / lang).glob("*"):
            if (lang, f.name) not in wanted:
                f.unlink()
                print("removed orphan", lang, f.name)
    todo = [c for c in clips if not (OUT / c["lang"] / c["file"]).exists()]
    print(f"{len(clips)} clips, {len(todo)} to generate")
    done = {"ok": 0, "todo": len(todo), "failed": []}
    sem = asyncio.Semaphore(CONCURRENCY)
    await asyncio.gather(*(make(sem, c, done) for c in todo))
    missing = [c["file"] for c in clips if not (OUT / c["lang"] / c["file"]).exists()]
    size = sum(f.stat().st_size for f in OUT.rglob("*.mp3"))
    print(f"generated {done['ok']}, failed {len(done['failed'])}, missing {len(missing)}, total {size / 1e6:.1f} MB")
    for f, e in done["failed"][:10]:
        print("  FAILED", f, e)
    sys.exit(1 if missing else 0)


asyncio.run(main())
