# Reddit story fetcher: picks the next unseen qualifying text post from a subreddit
# (default r/AmazingStories) and writes work/script.md + work/story_source.json.
# Auth: Reddit app-only OAuth (REDDIT_CLIENT_ID / REDDIT_CLIENT_SECRET secrets - the same
# "script" app pattern openshorts uses). Falls back to public .json endpoints without auth.
# Every qualifying story is narrated WITH attribution: the post's author + permalink are
# written into story_source.json and included in every platform's caption/description.
import json
import os
import re
import sys
import time

import requests

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(HERE)
WORK = os.path.join(ROOT, "work")
DATA = os.path.join(ROOT, "data")

SUBREDDIT = os.environ.get("SUBREDDIT", "AmazingStories")
MIN_WORDS = int(os.environ.get("MIN_WORDS", "330"))
MAX_WORDS = os.environ.get("MAX_WORDS", "640")
MAX_WORDS = int(MAX_WORDS)
MIN_SCORE = int(os.environ.get("MIN_SCORE", "25"))
STATE_FILE = os.path.join(DATA, "state.json")

UA = "paxiul-shorts/1.0 (story narration pipeline; contact via github)"


def state():
    if os.path.exists(STATE_FILE):
        with open(STATE_FILE, encoding="utf-8") as fh:
            return json.load(fh)
    return {"posted": {}}


def bearer_token():
    cid = os.environ.get("REDDIT_CLIENT_ID", "")
    secret = os.environ.get("REDDIT_CLIENT_SECRET", "")
    if not (cid and secret):
        return None
    try:
        r = requests.post(
            "https://www.reddit.com/api/v1/access_token",
            data={"grant_type": "client_credentials"},
            auth=(cid, secret),
            headers={"User-Agent": UA},
            timeout=30,
        )
        if r.status_code == 200:
            return r.json().get("access_token")
        print(f"reddit oauth: {r.status_code} {r.text[:120]} (falling back to public json)")
    except Exception as exc:  # noqa: BLE001
        print(f"reddit oauth failed: {exc} (falling back to public json)")
    return None


def fetch_listing(path, token):
    """returns list of post dicts"""
    headers = {"User-Agent": UA}
    if token:
        headers["Authorization"] = f"Bearer {token}"
    url = f"https://oauth.reddit.com{path}" if token else f"https://www.reddit.com{path}"
    for attempt in range(3):
        try:
            r = requests.get(url, headers=headers, params={"limit": 100}, timeout=30)
            if r.status_code == 200:
                return [c["data"] for c in r.json().get("data", {}).get("children", [])]
            print(f"reddit listing {path}: {r.status_code}, retry {attempt + 1}")
        except Exception as exc:  # noqa: BLE001
            print(f"reddit listing {path}: {exc}, retry {attempt + 1}")
        time.sleep(2 + attempt)
    return []


# ---------------------------------------------------------------- RSS fallback (no app)
# reddit serves Atom feeds on *.rss even when .json is blocked, with the full selftext
# as HTML content for text posts. No scores available there (score filter skipped).
import re as _re
import xml.etree.ElementTree as ET

def fetch_rss(subreddit, sort="hot", t="week"):
    url = f"https://www.reddit.com/r/{subreddit}/{sort}/.rss"
    if sort == "top":
        url = f"https://www.reddit.com/r/{subreddit}/top/.rss?t={t}"
    for attempt in range(3):
        try:
            r = requests.get(url, headers={"User-Agent": UA}, timeout=30)
            if r.status_code != 200:
                print(f"reddit rss {sort}: {r.status_code}, retry {attempt + 1}")
            else:
                break
        except Exception as exc:  # noqa: BLE001
            print(f"reddit rss {sort}: {exc}, retry {attempt + 1}")
        time.sleep(2 + attempt)
    else:
        return []
    try:
        root = ET.fromstring(r.content)
    except ET.ParseError as exc:
        print(f"reddit rss parse failed: {exc}")
        return []
    ns = {"a": "http://www.w3.org/2005/Atom"}
    out = []
    for entry in root.findall("a:entry", ns):
        title = (entry.findtext("a:title", "", ns) or "").strip()
        link = ""
        lel = entry.find("a:link", ns)
        if lel is not None:
            link = lel.get("href", "")
        author = entry.findtext("a:author/a:name", "", ns) or "unknown"
        html = entry.findtext("a:content", "", ns) or ""
        m = _re.search(r"/comments/([a-z0-9]+)/", link)
        pid = m.group(1) if m else ""
        # selftext HTML -> prose (block tags to newlines, strip the rest)
        html = _re.sub(r"(?i)</p>|<br\s*/?>|</li>|</h\d>", "\n", html)
        text = _re.sub(r"<[^>]+>", "", html)
        text = clean_text(text)
        # skip media/link posts (little text, image/video hosts present)
        if len(text) < 200 or "i.redd.it" in html or "v.redd.it" in html:
            continue
        out.append({"id": pid, "title": title, "author": author,
                    "permalink": f"/r/{subreddit}/comments/{pid}/",
                    "selftext": text, "score": 0, "stickied": False,
                    "over_18": False, "spoiler": False, "num_comments": 0,
                    "subreddit": subreddit})
    print(f"reddit rss {sort}: {len(out)} text posts")
    return out


def clean_text(text):
    """reddit markdown -> clean narration prose"""
    text = text.replace("&amp;", "&").replace("&gt;", ">").replace("&lt;", "<").replace("&#39;", "'").replace("&quot;", '"')
    text = re.sub(r"\[(.+?)\]\(.+?\)", r"\1", text)          # [text](url) -> text
    text = re.sub(r"https?://\S+", "", text)                  # bare urls
    text = re.sub(r"[*_~`#]+", "", text)                      # markdown emphasis
    text = re.sub(r"^>\s?", "", text, flags=re.M)             # quotes
    lines = []
    for ln in text.splitlines():
        ln = ln.strip()
        if re.match(r"^(edit|update|tldr|tl;dr)\b", ln, re.I):
            break
        lines.append(ln)
    text = "\n".join(lines)
    text = re.sub(r"\n{3,}", "\n\n", text)
    return text.strip()


DISQUALIFY = re.compile(
    r"\[?(series|part\s*\d+|update\d*|pt\.?\s*\d+|prompt|poem|chapter)\b|/r/|r/", re.I)


def qualifying(post):
    if post.get("stickied") or post.get("pinned") or post.get("over_18") or post.get("spoiler"):
        return None
    if post.get("author") in (None, "[deleted]", "AutoModerator"):
        return None
    title = post.get("title", "")
    if DISQUALIFY.search(title):
        return None
    body = clean_text(post.get("selftext", "") or "")
    if len(body) < 200:
        return None
    words = len(body.split())
    if not (MIN_WORDS <= words <= MAX_WORDS):
        return f"len {words}"
    if not post.get("rss") and post.get("score", 0) < MIN_SCORE:
        return f"score {post.get('score')}"
    return None


def build_script_md(post, body):
    title = post["title"].strip()
    words = len(body.split())
    est = words / 3.7
    paras = [p.strip() for p in body.split("\n\n") if p.strip() and not p.strip().startswith("#")]
    return (
        f'# VOICEOVER SCRIPT — "{title}"\n\n'
        f"Source: r/{SUBREDDIT}, u/{post.get('author')} ({'https://reddit.com' + post.get('permalink', '')}).\n"
        f"Auto-fetched by the daily pipeline; narrated with attribution on publish.\n\n"
        f"- Word count: {words}\n"
        f"- Estimated duration: ~{int(est // 60)}:{int(est % 60):02d} at ~3.7 words/sec + pauses\n\n"
        f"## Script\n\n" + "\n\n".join(paras) + "\n"
    )


def main():
    os.makedirs(DATA, exist_ok=True)
    st = state()
    seen = set(st["posted"].keys())
    retired = {k for k, v in st.get("failed", {}).items() if v.get("attempts", 0) >= 2}
    print(f"state: {len(seen)} stories posted, {len(retired)} retired after repeated failures")

    token = bearer_token()
    picked = None
    report = []
    candidates = []
    subs = [s.strip() for s in SUBREDDIT.split(",") if s.strip()]
    if token:
        for sub in subs:
            for path in (f"/r/{sub}/hot", f"/r/{sub}/top/?t=week"):
                candidates.extend(fetch_listing(path, token))
    if not candidates:
        # no OAuth creds or all json listings blocked -> Atom feeds (no app required)
        for sub in subs:
            for sort, t in (("hot", "day"), ("top", "week"), ("top", "month")):
                for post in fetch_rss(sub, sort, t):
                    post["rss"] = True
                    candidates.append(post)
    for post in candidates:
        pid = post.get("id")
        if not pid or pid in seen or pid in retired:
            continue
        why = qualifying(post)
        if why:
            report.append(f"  skip {pid}: {why}")
            continue
        picked = post
        break
    if report:
        print("\n".join(report[:12]))
    if not picked:
        print("NO STORY: every candidate used or disqualified — nothing to do today")
        return 2

    body = clean_text(picked.get("selftext", ""))
    md = build_script_md(picked, body)
    os.makedirs(WORK, exist_ok=True)
    with open(os.path.join(WORK, "script.md"), "w", encoding="utf-8") as fh:
        fh.write(md)
    slug = re.sub(r"[^a-z0-9]+", "-", picked["title"].lower()).strip("-")[:40] or picked["id"]
    source = {
        "id": picked["id"],
        "slug": f"{slug}-{picked['id']}",
        "title": picked["title"].strip(),
        "author": picked.get("author"),
        "permalink": "https://reddit.com" + picked.get("permalink", ""),
        "score": picked.get("score"),
        "num_comments": picked.get("num_comments"),
        "subreddit": picked.get("subreddit", SUBREDDIT),
        "words": len(body.split()),
    }
    with open(os.path.join(WORK, "story_source.json"), "w", encoding="utf-8") as fh:
        json.dump(source, fh, ensure_ascii=False, indent=1)
    print(f"PICKED: [{source['id']}] r/{SUBREDDIT} u/{source['author']} score={source['score']} words={source['words']}")
    print(f"  \"{source['title']}\"")
    print(f"  {source['permalink']}")
    return 0


if __name__ == "__main__":
    sys.exit(main())
