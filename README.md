# paxiul-shorts

Daily automated short-film pipeline: **twice a day** (~**12:00** and ~**20:00 America/New_York**)
a GitHub Actions runner fetches a story from **r/AmazingStories**, narrates it (edge-tts), scores it
(original synthesized music + SFX), renders a fully animated vertical stickman film
(Three.js + Playwright, 1080x1920 @ 30fps), burns word-pop captions, and posts it to
**Facebook**, **Instagram** and **YouTube** — with attribution to the original author on
every platform.

```
GitHub Actions (cron-job.org knock, 2x daily + backup cron)
  -> scripts/fetch_reddit.py    picks the next unseen qualifying r/AmazingStories post
  -> scripts/voiceover.py       narration TTS (edge-tts, free)
  -> scripts/captions.py        whisper word timings -> pop captions (.ass) + srt
  -> scripts/clauses.py         auto clause map (GEN mode)
  -> scripts/director.py        AUTO-CHOREOGRAPHY: shots, cameras, cast, light, music sections
  -> scripts/music.py           original score per section
  -> scripts/sfx.py             synthesized cue stem
  -> scripts/mix.py             master to -14 LUFS / -1.3 dBTP
  -> render.mjs                 headless Chromium frame render (5,000+ frames)
  -> ffmpeg                     master + captioned encodes (h264/AAC, faststart)
  -> scripts/publish.py         FB Page Reels + IG Reels + YT upload (isolated failures)
  -> data/state.json            committed back [skip ci]
```

## The story engine

`web/story_gen.js` is a data-driven world: three procedural sets (workshop / street /
room), a stickman cast, and a camera vocabulary (creeping holds, push-ins, overheads,
two-shots, low angles). `scripts/director.py` maps any narration onto it: one shot per
narrator clause, a 10-beat narrative arc (intro -> setup -> project -> notes -> hours ->
flashback -> empty -> pensive -> resolve -> final), a golden-hour memory section, a
white-flash twist transition, and a per-story color palette. Deterministic per story:
the same story always renders the same film.

The original hand-choreographed film (`web/story.js`, "The $75 Vending Machine") is kept
untouched and still renders via `node render.mjs frames "0-4419"`.

## Content rights

Stories come from Reddit. Every caption/description credits the original author and
links the source post. The pipeline filters to text posts with 330-640 words, skips
series/part posts, and never repeats a story. **Posting adapted Reddit stories is a
rights gray area** — credit + transformation is standard practice for this genre, but if
an author asks for removal, honor it (delete the video, add their post id to
`data/state.json` with a `"blocked": true` note so it never re-runs).

## Manual runs

Repo -> Actions -> **daily story** -> Run workflow:
- `dry_run` (default on): full build, no posting. Watch the log + artifacts.
- `skip_fetch`: use the banked fallback story (also happens automatically if Reddit
  fails or no story qualifies that day).

The finished MP4s are uploaded as run artifacts (`daily-videos`) regardless of posting.

## Secrets (Settings -> Secrets and variables -> Actions)

| Secret | Used for |
|---|---|
| `META_ACCESS_TOKEN` | IG + FB (never-expiring Page token - see SETUP.md) |
| `IG_USER_ID` | Instagram Reels |
| `FB_PAGE_ID` | Facebook Page |
| `YT_CLIENT_ID` / `YT_CLIENT_SECRET` / `YT_REFRESH_TOKEN` | YouTube upload |
| `REDDIT_CLIENT_ID` / `REDDIT_CLIENT_SECRET` | Reddit listing API |

Repository *variables* (optional): `SUBREDDIT` (default `AmazingStories`),
`META_GRAPH_VERSION` (default `v21.0`).

Missing secrets don't crash runs — that platform is skipped and the state records it.
