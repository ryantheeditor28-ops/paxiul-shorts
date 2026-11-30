#!/usr/bin/env python3
"""Bank a story into stories/queue/ from a plain .txt file.

Format: first line = title, everything after = story body.
Usage:  python scripts/bank_story.py stories/inbox/my-story.txt [more.txt ...]

Writes stories/queue/<slug>/{script.md, story_source.json} — the same pair the
Reddit fetcher produces, so build_daily.py consumes them identically (oldest
queued folder first, never re-posting an id already in data/state.json).
"""
import hashlib
import json
import re
import sys
from pathlib import Path

HERE = Path(__file__).resolve().parent
ROOT = HERE.parent
INBOX = ROOT / "stories" / "inbox"
QUEUE = ROOT / "stories" / "queue"

MIN_WORDS, MAX_WORDS = 260, 460  # Shorts-safe window: the planner pads per scene,
# so ~450 words is the practical ceiling for a <3:00 film


def clean(text):
    text = text.replace("&amp;", "&").replace("&gt;", ">").replace("&lt;", "<")
    text = re.sub(r"\[(.+?)\]\(.+?\)", r"\1", text)
    text = re.sub(r"https?://\S+", "", text)
    text = re.sub(r"[*_~`#]+", "", text)
    text = re.sub(r"\n{3,}", "\n\n", text)
    return text.strip()


def bank(path: Path):
    raw = path.read_text(encoding="utf-8", errors="replace").strip()
    lines = raw.splitlines()
    if len(lines) < 2:
        return f"SKIP {path.name}: need a title line + body"
    title = lines[0].strip()
    body = clean("\n".join(lines[1:]).strip())
    words = len(body.split())
    if words < MIN_WORDS or words > MAX_WORDS:
        return (f"SKIP {path.name}: {words} words (pipeline window is "
                f"{MIN_WORDS}-{MAX_WORDS}; split or trim the story)")
    slug = re.sub(r"[^a-z0-9]+", "-", title.lower()).strip("-")[:40] or "story"
    sid = "q" + hashlib.sha1((title + body).encode("utf-8")).hexdigest()[:9]
    dest = QUEUE / f"{slug}-{sid}"
    dest.mkdir(parents=True, exist_ok=True)
    (dest / "script.md").write_text(
        f'# VOICEOVER SCRIPT — "{title}"\n\n'
        f"Source: banked story (stories/inbox/{path.name}), no Reddit source.\n\n"
        f"- Word count: {words}\n\n## Script\n\n" + "\n\n".join(
            p.strip() for p in body.split("\n\n") if p.strip()) + "\n",
        encoding="utf-8")
    (dest / "story_source.json").write_text(json.dumps({
        "id": sid, "slug": f"{slug}-{sid}", "title": title,
        "author": "PaxiulStorymaker", "permalink": "", "score": 0,
        "num_comments": 0, "subreddit": "paxiulstories", "words": words,
        "source_file": path.name,
    }, ensure_ascii=False, indent=1), encoding="utf-8")
    return f"BANKED {path.name} -> {dest.name} ({words} words)"


def main():
    paths = [Path(a) for a in sys.argv[1:]]
    if not paths and INBOX.exists():
        paths = sorted(INBOX.glob("*.txt"))
    if not paths:
        print("nothing to bank: pass .txt files or drop them in stories/inbox/")
        return 1
    QUEUE.mkdir(parents=True, exist_ok=True)
    out = [bank(p) for p in paths]
    print("\n".join(out))
    return 0 if any(o.startswith("BANKED") for o in out) else 1


if __name__ == "__main__":
    sys.exit(main())
