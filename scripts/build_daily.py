# Daily build orchestrator: fetch a Reddit story -> voice -> captions -> clauses ->
# director -> music/sfx/mix -> render -> encode -> (post to FB/IG/YT).
# Runs identically locally and on GitHub Actions. Every step is idempotent-safe:
#   - the America/New_York slot check (TZ_CHECK=1) only lets builds START in the
#     SLOT_HOURS hours (default 09:00 and 17:00 ET) so the ~3h CI render makes
#     films go LIVE around 12:00 and 20:00 ET = two posts a day
#   - state.json's per-day guard allows up to MAX_PER_DAY posts (default 2)
#   - DRY_RUN=1 builds everything but never posts; manual force=true dispatches
#     skip the slot check entirely (TZ_CHECK=0) for on-demand posts
import datetime
import json
import os
import re
import subprocess
import sys
import time
from pathlib import Path

from zoneinfo import ZoneInfo

HERE = Path(__file__).resolve().parent
ROOT = HERE.parent
WORK = ROOT / "work"
OUT = ROOT / "out"
DATA = ROOT / "data"
FPS = 30

DRY_RUN = os.environ.get("DRY_RUN") == "1"
TZ_CHECK = os.environ.get("TZ_CHECK") == "1"
SKIP_FETCH = os.environ.get("SKIP_FETCH") == "1"
SLOT_HOURS = tuple(int(h) for h in os.environ.get("SLOT_HOURS", "9,17").split(",") if h.strip())
MAX_PER_DAY = int(os.environ.get("MAX_PER_DAY", "2"))
TZ_NAME = os.environ.get("TZ_NAME", "America/New_York")


def log(*a):
    print(f"[{time.strftime('%H:%M:%S')}]", *a, flush=True)


def run(cmd, env=None, check=True, timeout=None):
    e = dict(os.environ)
    e.update(env or {})
    r = subprocess.run(cmd, cwd=ROOT, env=e, timeout=timeout)
    if check and r.returncode != 0:
        raise RuntimeError(f"step failed ({r.returncode}): {' '.join(str(c) for c in cmd)}")
    return r


def summary(text):
    p = os.environ.get("GITHUB_STEP_SUMMARY")
    if p:
        with open(p, "a", encoding="utf-8") as fh:
            fh.write(text + "\n")


def state():
    DATA.mkdir(exist_ok=True)
    f = DATA / "state.json"
    if f.exists():
        return json.loads(f.read_text(encoding="utf-8"))
    return {"posted": {}}


def save_state(st):
    (DATA / "state.json").write_text(json.dumps(st, ensure_ascii=False, indent=1), encoding="utf-8")


def slot_ok():
    """Builds may start in the SLOT_HOURS hours (09:00 + 17:00 America/New_York
    by default) so films go live ~12:00 and ~20:00 ET after the ~3h render."""
    if not TZ_CHECK:
        return True
    now = datetime.datetime.now(ZoneInfo(TZ_NAME))
    if now.hour in SLOT_HOURS:
        return True
    hours = ", ".join(f"{h:02d}:00" for h in SLOT_HOURS)
    log(f"slot check: {now.isoformat()} is outside the {hours} {TZ_NAME} slots -> skip")
    return False


def probe_duration(path):
    r = subprocess.run(
        ["ffprobe", "-v", "error", "-show_entries", "format=duration", "-of",
         "default=noprint_wrappers=1:nokey=1", str(path)],
        capture_output=True, text=True, check=True)
    return float(r.stdout.strip())


def main():
    """failure wrapper: record a failed build attempt on the story, then re-raise so
    GitHub marks the run red. Stories with >=2 failed attempts are retired by
    fetch_reddit so one bad story can never block the daily queue."""
    try:
        return _body()
    except SystemExit:
        raise                                    # deliberate exits (no story id yet)
    except Exception as exc:                     # real build/publish failure
        _record_failure(exc)
        raise


def _record_failure(exc):
    if DRY_RUN:
        return
    src_file = WORK / "story_source.json"
    if not src_file.exists():
        return
    try:
        source = json.loads(src_file.read_text(encoding="utf-8"))
    except Exception:  # noqa: BLE001
        return
    st = state()
    rec = st.setdefault("failed", {}).get(source["id"], {"attempts": 0})
    rec["attempts"] = rec.get("attempts", 0) + 1
    rec["last_error"] = f"{type(exc).__name__}: {str(exc)[:240]}"
    rec["title"] = source.get("title", "")
    rec["date"] = datetime.datetime.now(ZoneInfo(TZ_NAME)).date().isoformat()
    st["failed"][source["id"]] = rec
    save_state(st)
    log(f"recorded failed attempt #{rec['attempts']} for [{source['id']}] "
        f"({rec['last_error'][:80]})")


def _body():
    if not slot_ok():
        return 0
    st = state()
    today = datetime.datetime.now(ZoneInfo(TZ_NAME)).date().isoformat()
    posted_today = sum(1 for v in st["posted"].values() if v.get("date") == today)
    if posted_today >= MAX_PER_DAY:
        log(f"{posted_today} story/stories already posted today (limit {MAX_PER_DAY}) -> nothing to do")
        return 0

    WORK.mkdir(exist_ok=True)
    OUT.mkdir(exist_ok=True)

    # ---- 1. fetch the next story (or reuse an existing one when SKIP_FETCH)
    if SKIP_FETCH:
        if not (WORK / "story_source.json").exists():
            fallback = ROOT / "stories" / "fallback"
            if not (fallback / "story_source.json").exists():
                raise SystemExit("SKIP_FETCH=1, no staged story, and no banked fallback")
            import shutil
            for f in ("script.md", "story_source.json"):
                shutil.copy(fallback / f, WORK / f)
            log("fetch: skipped (banked fallback story)")
        else:
            log("fetch: skipped (using the staged story)")
    else:
        env = {"SUBREDDIT": os.environ.get("SUBREDDIT", "AmazingStories")}
        if os.environ.get("FORCE_ID"):
            env["FORCE_ID"] = os.environ["FORCE_ID"]
        log("fetch: picking the next story from reddit ...")
        r = run([sys.executable, "scripts/fetch_reddit.py"], env=env, check=False)
        if r.returncode != 0:
            # 1) stories/queue/<name>/ with script.md + story_source.json (used in order)
            qdir = ROOT / "stories" / "queue"
            picked = None
            for d in (sorted(qdir.iterdir()) if qdir.exists() else []):
                src_f = d / "story_source.json"
                if not src_f.exists():
                    continue
                try:
                    src = json.loads(src_f.read_text(encoding="utf-8"))
                except Exception:
                    continue
                if src.get("id") not in st["posted"]:
                    picked = d
                    break
            if picked is not None:
                import shutil
                log(f"fetch: no fresh story from Reddit -> using queued story '{picked.name}'")
                summary("*Reddit fetch came up empty — shipped the next banked queue story.*\n")
                for f in ("script.md", "story_source.json"):
                    shutil.copy(picked / f, WORK / f)
            else:
                # 2) single fallback story - never re-posted
                fallback = ROOT / "stories" / "fallback"
                if (fallback / "story_source.json").exists():
                    fb = json.loads((fallback / "story_source.json").read_text(encoding="utf-8"))
                    if fb.get("id") in st["posted"]:
                        raise SystemExit(
                            f"no queue stories left and fallback story '{fb.get('title')}' was "
                            f"already posted on {st['posted'][fb['id']]['date']} - refusing to "
                            f"duplicate it. Bank stories in stories/queue/ or fix the Reddit fetch.")
                    log("fetch: no fresh story available -> using the banked fallback story")
                    summary("*Reddit fetch came up empty — shipped the banked fallback story.*\n")
                    import shutil
                    for f in ("script.md", "story_source.json"):
                        shutil.copy(fallback / f, WORK / f)
                else:
                    raise SystemExit(f"fetch failed with no fallback banked (exit {r.returncode})")

    source = json.loads((WORK / "story_source.json").read_text(encoding="utf-8"))
    log(f"story: \"{source['title']}\" by u/{source['author']} (score {source.get('score')})")
    summary(f"## Daily story — {today}\n\n**{source['title']}**\n\n"
            f"by u/{source['author']} on r/{source['subreddit']} · [source]({source['permalink']})\n")

    # ---- 2. voice + captions + clauses + director
    log("voiceover: edge-tts synthesis ...")
    run([sys.executable, "scripts/voiceover.py"])
    log("captions: whisper transcription ...")
    run([sys.executable, "scripts/captions.py"])
    log("clauses: auto clause map (GEN) ...")
    run([sys.executable, "scripts/clauses.py"], env={"GEN_CLAUSES": "1"})
    log("director: shot plan ...")
    run([sys.executable, "scripts/director.py"])

    gen = json.loads((WORK / "gen_story.json").read_text(encoding="utf-8"))
    total_f = gen["total_f"]
    summary(f"- {len(gen['shots'])} shots · {total_f} frames ({total_f / FPS:.1f}s) · flash @ f{gen.get('flash')}\n")

    # ---- 3. score + sfx + mix
    log("music: composing score ...")
    run([sys.executable, "scripts/music.py"])
    log("sfx: cue stem ...")
    run([sys.executable, "scripts/sfx.py"])
    log("mix: mastering to -14 LUFS ...")
    run([sys.executable, "scripts/mix.py"])

    # ---- 4. render every frame (Playwright + SwiftShader on CI)
    log(f"render: {total_f} frames (this is the long step) ...")
    run(["node", "render.mjs", "frames", f"0-{total_f - 1}", "--story", "gen"], timeout=60 * 300)

    # ---- 5. encode: clean master + captioned version
    slug = re.sub(r"[^a-z0-9-]+", "_", source["slug"].lower())
    master = OUT / f"story_{slug}.mp4"
    captioned = OUT / f"story_{slug}_captions.mp4"
    log("encode: master ...")
    run(["ffmpeg", "-y", "-framerate", "30", "-i", "out/frames/f_%06d.jpg", "-i", "work/mix.wav",
         "-c:v", "libx264", "-preset", "slow", "-crf", "18", "-pix_fmt", "yuv420p",
         "-c:a", "aac", "-b:a", "192k", "-movflags", "+faststart", "-shortest", str(master)],
        timeout=60 * 40)
    log("encode: captioned version ...")
    run(["ffmpeg", "-y", "-i", str(master), "-vf", "ass=work/captions.ass",
         "-c:v", "libx264", "-preset", "slow", "-crf", "18", "-pix_fmt", "yuv420p",
         "-c:a", "copy", "-movflags", "+faststart", str(captioned)], timeout=60 * 40)

    dur = probe_duration(captioned)
    summary(f"- master: `{master.name}` · captioned: `{captioned.name}` · {dur:.1f}s\n")

    # ---- 5b. stage the video in the public repo for Instagram's video_url flow
    ig_video_url = ""
    if not DRY_RUN:
        media = ROOT / "media"
        media.mkdir(exist_ok=True)
        staged = media / captioned.name
        import shutil
        shutil.copyfile(captioned, staged)
        log("media: committing the video for IG's video_url fetch ...")
        run(["git", "add", str(staged.relative_to(ROOT)).replace("\\", "/")])
        run(["git", "-c", "user.name=paxiul-bot",
             "-c", "user.email=actions@users.noreply.github.com",
             "commit", "--no-edit", "-m", f"media: {source['slug']} [skip ci]"], check=False)
        run(["git", "pull", "--rebase", "origin", "main"], check=False)
        run(["git", "push", "origin", "main"], check=False)
        repo = os.environ.get("GITHUB_REPOSITORY", "ryantheeditor28-ops/paxiul-shorts")
        ig_video_url = f"https://raw.githubusercontent.com/{repo}/main/media/{captioned.name}"
        summary(f"- IG source: `{ig_video_url}`\n")

    # ---- 6. publish (isolated per platform)
    platforms = {}
    if DRY_RUN:
        log("DRY_RUN: build complete, publishing skipped")
        platforms = {"youtube": {"status": "skipped", "reason": "dry run"},
                     "instagram": {"status": "skipped", "reason": "dry run"},
                     "facebook": {"status": "skipped", "reason": "dry run"}}
        summary("**DRY RUN** — nothing was posted.\n")
    else:
        log("publishing ...")
        r = run([sys.executable, "scripts/publish.py", str(captioned)],
                env={"IG_VIDEO_URL": ig_video_url}, check=False)
        pf = WORK / "publish_results.json"
        if pf.exists():
            platforms = json.loads(pf.read_text(encoding="utf-8"))
        else:
            platforms = {"error": f"publish exit {r.returncode}"}

    # ---- 7. record + report (dry runs never count as posted)
    # prune media files older than 7 days (IG fetches the current one at publish time)
    cutoff = time.time() - 7 * 86400
    for f in (ROOT / "media").glob("*.mp4") if (ROOT / "media").exists() else []:
        if f.stat().st_mtime < cutoff and f.name != captioned.name:
            run(["git", "rm", "-q", str(f.relative_to(ROOT)).replace("\\", "/")], check=False)
    entry = {
        "date": today, "slug": source["slug"], "title": source["title"],
        "author": source["author"], "permalink": source["permalink"],
        "duration_s": round(dur, 2), "platforms": platforms,
    }
    if DRY_RUN:
        st.setdefault("dry_runs", {})[source["id"]] = entry
    else:
        st["posted"][source["id"]] = entry
    save_state(st)

    lines = ["| Platform | Status | URL |", "|---|---|---|"]
    for name in ("facebook", "instagram", "youtube"):
        p = platforms.get(name, {"status": "missing"})
        lines.append(f"| {name} | {p.get('status')} | {p.get('url', p.get('reason', p.get('error', '')))} |")
    summary("\n".join(lines) + "\n")
    log("done")
    # loud failure only when EVERY platform failed (state is already recorded)
    statuses = [p.get("status") for p in platforms.values()]
    if statuses and all(s == "failed" for s in statuses):
        return 1
    return 0


if __name__ == "__main__":
    sys.exit(main())
