# Multi-platform publisher: Facebook Page Reels, Instagram Reels, YouTube upload.
# Ported from the proven openshorts-autopilot publishers (same secret names, same flows):
#   FB: video_reels START -> rupload -> FINISH (falls back to a classic Page video post)
#   IG: REELS container -> rupload bytes -> poll FINISHED -> media_publish
#   YT: refresh token -> resumable videos.insert
# Every platform is isolated: one failure never blocks the others. Results are written to
# work/publish_results.json for build_daily.py to record in data/state.json.
# Attribution: the original Reddit author + post link are included in EVERY caption.
import json
import os
import re
import sys
import time
from pathlib import Path

import requests

HERE = Path(__file__).resolve().parent
ROOT = HERE.parent
WORK = ROOT / "work"

GRAPH_BASE = "https://graph.facebook.com"
RUPLOAD_IG = "https://rupload.facebook.com/ig-upload"
RUPLOAD_FB = "https://rupload.facebook.com/video-upload"
TOKEN_URL = "https://oauth2.googleapis.com/token"
UPLOAD_INIT_URL = "https://www.googleapis.com/upload/youtube/v3/videos"

HASH_TAGS = "#redditstories #storytime #shortstory #stories #animation #paxiulstories"


def graph_version():
    return os.environ.get("META_GRAPH_VERSION", "v21.0").lstrip("v")


def graph_url(path, **params):
    url = f"{GRAPH_BASE}/v{graph_version()}/{path}"
    if params:
        url += "?" + "&".join(f"{k}={requests.utils.quote(str(v))}" for k, v in params.items())
    return url


def load_source():
    with open(WORK / "story_source.json", encoding="utf-8") as fh:
        return json.load(fh)


def build_texts(src):
    title = re.sub(r"\s+", " ", src["title"]).strip()
    attribution = (
        f"Story: \"{title}\" by u/{src.get('author')} on r/{src.get('subreddit')}.\n"
        f"Original: {src.get('permalink')}"
    )
    yt_title = title if len(title) <= 95 else title[:92].rstrip() + "..."
    yt_description = (
        f"{title}\n\n{attribution}\n\n"
        f"Animated narration by Paxiul Stories.\n\n{HASH_TAGS}"
    )
    ig_caption = f"{title}\n\n{attribution}\n\n{HASH_TAGS}"[:2200]
    fb_description = f"{title}\n\n{attribution}\n\n{HASH_TAGS}"
    return {
        "youtube_title": yt_title,
        "youtube_description": yt_description,
        "instagram_caption": ig_caption,
        "facebook_description": fb_description,
    }


# ---------------------------------------------------------------- facebook
def fb_publish(mp4, texts):
    page_id = os.environ.get("FB_PAGE_ID", "")
    token = os.environ.get("FB_PAGE_ACCESS_TOKEN") or os.environ.get("META_ACCESS_TOKEN", "")
    if not (page_id and token):
        return {"status": "skipped", "reason": "secrets missing (FB_PAGE_ID / META_ACCESS_TOKEN)"}
    v = graph_version()

    r = requests.post(graph_url(f"{page_id}/video_reels"),
                      data={"upload_phase": "START", "access_token": token}, timeout=120)
    payload = r.json() if r.content else {}
    if r.status_code >= 400 or payload.get("error"):
        raise RuntimeError(f"START failed: {str(payload)[:300]}")
    video_id = payload.get("video_id")
    if not video_id:
        raise RuntimeError(f"START returned no video_id: {str(payload)[:300]}")

    size = mp4.stat().st_size
    with open(mp4, "rb") as fh:
        r = requests.post(f"{RUPLOAD_FB}/{page_id}/{video_id}",
                          headers={"Authorization": f"OAuth {token}", "offset": "0",
                                   "file_size": str(size), "Content-Type": "application/octet-stream"},
                          data=fh, timeout=1800)
    if r.status_code >= 400:
        raise RuntimeError(f"upload failed ({r.status_code}): {r.text[:300]}")

    r = requests.post(graph_url(f"{page_id}/video_reels"),
                      data={"upload_phase": "FINISH", "video_id": video_id,
                            "video_state": "PUBLISHED",
                            "description": texts["facebook_description"],
                            "access_token": token}, timeout=120)
    payload = r.json() if r.content else {}
    if r.status_code >= 400 or payload.get("error"):
        # Reels length/format rejections -> classic Page video post
        return fb_classic(page_id, token, v, mp4, texts, why=str(payload)[:200])

    permalink = None
    try:
        r = requests.get(graph_url(video_id, fields="permalink_url", access_token=token), timeout=60)
        permalink = (r.json() or {}).get("permalink_url")
    except Exception:  # noqa: BLE001
        pass
    return {"status": "published", "id": video_id,
            "url": f"https://www.facebook.com{permalink}" if permalink else f"https://www.facebook.com/reel/{video_id}"}


def fb_classic(page_id, token, v, mp4, texts, why):
    with open(mp4, "rb") as fh:
        r = requests.post(graph_url(f"{page_id}/videos"),
                          params={"access_token": token},
                          files={"source": (mp4.name, fh, "video/mp4")},
                          data={"description": texts["facebook_description"]}, timeout=1800)
    payload = r.json() if r.content else {}
    if r.status_code >= 400 or payload.get("error"):
        raise RuntimeError(f"reels finish failed ({why}) and classic video also failed: {str(payload)[:300]}")
    return {"status": "published", "id": payload.get("id", ""), "url": f"https://www.facebook.com/{payload.get('id')}",
            "note": "posted as classic page video"}


# ---------------------------------------------------------------- instagram
IG_MAX_BYTES = 14_500_000  # Meta's rupload intake rejects IG media above ~16MB (16,777,216)


def ig_variant(mp4) -> Path:
    """two-pass encode that lands the reel under the intake cap, 1080x1920 kept"""
    import subprocess as sp
    out = WORK / "ig_variant.mp4"
    dur = float(sp.run(["ffprobe", "-v", "error", "-show_entries", "format=duration",
                        "-of", "default=noprint_wrappers=1:nokey=1", str(mp4)],
                       capture_output=True, text=True, check=True).stdout.strip())
    target = IG_MAX_BYTES - 200_000
    audio_kbps = 96
    video_kbps = max(300, int((target * 8) / dur / 1000) - audio_kbps)
    sp.run(["ffmpeg", "-y", "-v", "error", "-i", str(mp4),
            "-c:v", "libx264", "-profile:v", "main", "-pix_fmt", "yuv420p",
            "-preset", "slow", "-b:v", f"{video_kbps}k", "-maxrate", f"{int(video_kbps * 1.4)}k",
            "-bufsize", f"{int(video_kbps * 2)}k", "-pass", "1", "-an", "-f", "mp4", os.devnull],
           check=True)
    sp.run(["ffmpeg", "-y", "-v", "error", "-i", str(mp4),
            "-c:v", "libx264", "-profile:v", "main", "-pix_fmt", "yuv420p",
            "-preset", "slow", "-b:v", f"{video_kbps}k", "-maxrate", f"{int(video_kbps * 1.4)}k",
            "-bufsize", f"{int(video_kbps * 2)}k", "-pass", "2",
            "-c:a", "aac", "-b:a", f"{audio_kbps}k", "-movflags", "+faststart", str(out)],
           check=True)
    print(f"[ig] variant: {mp4.stat().st_size / 1e6:.1f}MB -> {out.stat().st_size / 1e6:.1f}MB "
          f"({video_kbps}kbps video, {dur:.0f}s)", flush=True)
    return out


def _ig_publish_and_link(ig_user_id, token, v, container_id):
    """media_publish a FINISHED container and resolve its permalink"""
    r = requests.post(graph_url(f"{ig_user_id}/media_publish"),
                      data={"creation_id": container_id, "access_token": token}, timeout=120)
    payload = r.json() if r.content else {}
    if r.status_code >= 400 or payload.get("error"):
        raise RuntimeError(f"media_publish failed: {str(payload)[:300]}")
    media_id = payload.get("id", "")
    if not media_id:
        raise RuntimeError("media_publish returned no media id")
    permalink = None
    try:
        r = requests.get(graph_url(media_id, fields="permalink", access_token=token), timeout=60)
        permalink = (r.json() or {}).get("permalink")
    except Exception:  # noqa: BLE001 - cosmetic
        pass
    return {"status": "published", "id": media_id,
            "url": permalink or f"https://www.instagram.com/reel/{media_id}/"}


def ig_publish(mp4, texts):
    ig_user_id = os.environ.get("IG_USER_ID", "")
    token = os.environ.get("META_ACCESS_TOKEN", "")
    if not (ig_user_id and token):
        return {"status": "skipped", "reason": "secrets missing (IG_USER_ID / META_ACCESS_TOKEN)"}
    v = graph_version()

    # Preferred: video_url flow (build_daily commits the video to the public repo and
    # passes IG_VIDEO_URL). Meta fetches the file themselves - bypasses the rupload
    # intake that chokes on larger files.
    video_url = os.environ.get("IG_VIDEO_URL", "")
    if video_url:
        r = requests.post(graph_url(f"{ig_user_id}/media"),
                          data={"media_type": "REELS", "video_url": video_url,
                                "caption": texts["instagram_caption"], "access_token": token},
                          timeout=120)
        payload = r.json() if r.content else {}
        if r.status_code >= 400 or payload.get("error"):
            raise RuntimeError(f"container (video_url) failed: {str(payload)[:300]}")
        container_id = payload.get("id", "")
        deadline = time.time() + 900
        while time.time() < deadline:
            r = requests.get(graph_url(container_id, fields="status_code,status",
                                       access_token=token), timeout=60)
            status = (r.json() or {}).get("status_code")
            if status == "FINISHED":
                break
            if status in ("ERROR", "EXPIRED"):
                raise RuntimeError(f"container {container_id}: {status}")
            time.sleep(15)
        else:
            raise TimeoutError("video_url container never reached FINISHED (900s)")
        return _ig_publish_and_link(ig_user_id, token, v, container_id)

    if mp4.stat().st_size > IG_MAX_BYTES:
        mp4 = ig_variant(mp4)

    r = requests.post(graph_url(f"{ig_user_id}/media"),
                      data={"media_type": "REELS", "upload_type": "resumable",
                            "caption": texts["instagram_caption"], "access_token": token}, timeout=120)
    payload = r.json() if r.content else {}
    if r.status_code >= 400 or payload.get("error"):
        raise RuntimeError(f"container creation failed: {str(payload)[:300]}")
    container_id = payload.get("id")
    if not container_id:
        raise RuntimeError(f"container returned no id: {str(payload)[:300]}")
    upload_uri = payload.get("uri") or f"{RUPLOAD_IG}/{container_id}"

    size = mp4.stat().st_size
    with open(mp4, "rb") as fh:
        r = requests.post(upload_uri,
                          headers={"Authorization": f"OAuth {token}", "offset": "0",
                                   "Content-Type": "application/octet-stream",
                                   "Content-Length": str(size),
                                   "X-Entity-Length": str(size),
                                   "X-Entity-Name": mp4.name,
                                   "X-Entity-Type": "video/mp4"},
                          data=fh, timeout=1800)
    if r.status_code >= 400:
        raise RuntimeError(f"upload failed ({r.status_code}): {r.text[:300]}")

    deadline = time.time() + 900
    while time.time() < deadline:
        r = requests.get(graph_url(container_id, fields="status_code,status", access_token=token), timeout=60)
        status = (r.json() or {}).get("status_code")
        if status == "FINISHED":
            break
        if status in ("ERROR", "EXPIRED"):
            raise RuntimeError(f"container {container_id}: {status}")
        time.sleep(10)
    else:
        raise TimeoutError("container never reached FINISHED (900s)")

    r = requests.post(graph_url(f"{ig_user_id}/media_publish"),
                      data={"creation_id": container_id, "access_token": token}, timeout=120)
    payload = r.json() if r.content else {}
    if r.status_code >= 400 or payload.get("error"):
        raise RuntimeError(f"media_publish failed: {str(payload)[:300]}")
    media_id = payload.get("id", "")
    permalink = None
    try:
        r = requests.get(graph_url(media_id, fields="permalink", access_token=token), timeout=60)
        permalink = (r.json() or {}).get("permalink")
    except Exception:  # noqa: BLE001
        pass
    return {"status": "published", "id": media_id,
            "url": permalink or f"https://www.instagram.com/reel/{media_id}/"}


# ---------------------------------------------------------------- youtube
def yt_access_token():
    cid = os.environ.get("YT_CLIENT_ID", "")
    secret = os.environ.get("YT_CLIENT_SECRET", "")
    refresh = os.environ.get("YT_REFRESH_TOKEN", "")
    if not (cid and secret and refresh):
        return None
    r = requests.post(TOKEN_URL, data={"client_id": cid, "client_secret": secret,
                                       "refresh_token": refresh, "grant_type": "refresh_token"}, timeout=60)
    if r.status_code != 200:
        raise RuntimeError(f"token refresh failed ({r.status_code}): {r.text[:250]}")
    return r.json()["access_token"]


def yt_publish(mp4, texts, is_short=False):
    token = yt_access_token()
    if token is None:
        return {"status": "skipped", "reason": "secrets missing (YT_CLIENT_ID / YT_CLIENT_SECRET / YT_REFRESH_TOKEN)"}
    body = {
        "snippet": {"title": texts["youtube_title"], "description": texts["youtube_description"],
                    "categoryId": "24"},
        "status": {"privacyStatus": "public", "selfDeclaredMadeForKids": False},
    }
    r = requests.post(UPLOAD_INIT_URL, params={"uploadType": "resumable", "part": "snippet,status"},
                      headers={"Authorization": f"Bearer {token}", "Content-Type": "application/json"},
                      json=body, timeout=60)
    if r.status_code >= 400:
        raise RuntimeError(f"init failed ({r.status_code}): {r.text[:250]}")
    upload_url = r.headers.get("Location")
    if not upload_url:
        raise RuntimeError("init had no Location header")

    size = mp4.stat().st_size
    with open(mp4, "rb") as fh:
        r = requests.put(upload_url, headers={"Authorization": f"Bearer {token}",
                                              "Content-Type": "video/mp4", "Content-Length": str(size)},
                         data=fh, timeout=1800)
    if r.status_code not in (200, 201):
        raise RuntimeError(f"upload failed ({r.status_code}): {r.text[:250]}")
    video_id = r.json().get("id", "")
    if not video_id:
        raise RuntimeError("upload response missing video id")
    base = "https://www.youtube.com/shorts/" if is_short else "https://www.youtube.com/watch?v="
    return {"status": "published", "id": video_id, "url": base + video_id}


def main():
    mp4 = Path(sys.argv[1]) if len(sys.argv) > 1 else WORK / "video.mp4"
    src = load_source()
    texts = build_texts(src)
    is_short = os.environ.get("IS_SHORT") == "1"
    # PUBLISH_PLATFORMS=facebook,instagram -> retry only some platforms (default: all)
    wanted = [p.strip().lower() for p in os.environ.get("PUBLISH_PLATFORMS", "").split(",") if p.strip()]
    platforms = [(n, f) for n, f in (("facebook", fb_publish), ("instagram", ig_publish), ("youtube", yt_publish))
                 if not wanted or n in wanted]

    results = {}
    for name, fn in platforms:
        t0 = time.time()
        try:
            info = fn(mp4, texts) if name != "youtube" else fn(mp4, texts, is_short)
            results[name] = info
            print(f"[{name}] {info.get('status')}: {info.get('url', info.get('reason', ''))} "
                  f"({time.time() - t0:.0f}s)", flush=True)
        except Exception as exc:  # noqa: BLE001 - isolation is the whole point
            results[name] = {"status": "failed", "error": f"{type(exc).__name__}: {exc}"}
            print(f"[{name}] FAILED: {exc}", flush=True)

    (WORK / "publish_results.json").write_text(json.dumps(results, indent=1), encoding="utf-8")
    ok = sum(1 for r in results.values() if r.get("status") == "published")
    skipped = sum(1 for r in results.values() if r.get("status") == "skipped")
    print(f"published {ok}, skipped {skipped}, failed {len(results) - ok - skipped}")
    return 0 if (ok or skipped == len(results)) else 1


if __name__ == "__main__":
    sys.exit(main())
