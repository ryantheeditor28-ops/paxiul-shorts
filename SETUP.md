# SETUP — from zero to posting

## 1. Secrets

Add these in **Settings → Secrets and variables → Actions → Repository secrets**.
Never paste secrets into issues, chats, or code.

### Meta (Facebook + Instagram) — one never-expiring Page token

1. **Graph API Explorer** <https://developers.facebook.com/tools/explorer/> — select your
   app, tick permissions: `pages_show_list`, `pages_manage_posts`,
   `pages_read_engagement`, `instagram_basic`, `instagram_content_publish` →
   **Generate Access Token**.
2. Exchange for a 60-day token (browser URL):
   `https://graph.facebook.com/v21.0/oauth/access_token?grant_type=fb_exchange_token&client_id=APP_ID&client_secret=APP_SECRET&fb_exchange_token=SHORT_TOKEN`
3. With the 60-day token in the Explorer, request:
   `GET /me/accounts?fields=name,access_token,instagram_business_account`
4. For your Page: the returned `access_token` is the **never-expiring Page token**,
   `id` is the Page id, `instagram_business_account.id` is the IG user id.
5. Secrets:
   - `META_ACCESS_TOKEN` = the Page token
   - `FB_PAGE_ID` = the Page id
   - `IG_USER_ID` = the instagram_business_account id

> The Meta **app id + secret are only needed to mint tokens** (step 2). Keep them out of
> the repo. If you ever need to re-mint, repeat steps 1-4.

### YouTube

Reuse the values you minted for openshorts-autopilot (`get_youtube_token.py`, same
Google Cloud project and channel):
- `YT_CLIENT_ID`, `YT_CLIENT_SECRET`, `YT_REFRESH_TOKEN`

To mint fresh ones: run `python scripts/get_youtube_token.py --client-id ... --client-secret ...`
(copied from openshorts) and follow the browser consent.

### Reddit (story source)

1. <https://www.reddit.com/prefs/apps> → **create another app...** → type **script**,
   redirect uri `http://localhost:8080`.
2. Secrets: `REDDIT_CLIENT_ID` (the string under the app name), `REDDIT_CLIENT_SECRET`.

## 2. First run (dry)

Actions → daily story → Run workflow → `dry_run` ✅. The run:
- fetches the next r/AmazingStories story (or the fallback if you tick `skip_fetch`)
- builds voice, captions, score, render, encodes (~30-70 min on the runner)
- uploads `daily-videos` artifacts — download and watch before going live.

## 3. Go live

Run once more with `dry_run` unchecked, or just wait for the daily 12:00 ET cron.
Check `data/state.json` (committed after every run) for per-platform URLs.

## 4. Tune

- `SUBREDDIT` repo variable changes the source subreddit.
- `MIN_WORDS` / `MAX_WORDS` / `MIN_SCORE` env defaults live at the top of
  `scripts/fetch_reddit.py` (edit + commit).
- Posting text: `scripts/publish.py` → `build_texts()`.
- Schedule: `.github/workflows/daily.yml` cron lines (keep the two DST slots; the
  runner's slot check makes only the 12:00-ET one act).

## 5. Troubleshooting

| Symptom | Fix |
|---|---|
| A platform `skipped` in state | Its secrets are missing/short-named — see table in README |
| IG `media_publish` fails | Account must be **professional** + linked to the Page; token must be a **Page** token |
| FB upload fails | `FB_PAGE_ID` must be a Page you manage; try re-minting the Page token |
| YouTube `quotaExceeded` | Default quota ≈ 6 uploads/day; the daily run uses 1 |
| Reddit "NO STORY" | Qualifying pool exhausted that day → fallback story ships; loosen `MIN_SCORE`/word window |
| Run took >2h | Render is SwiftShader (software GL) on the runner — normal for ~5,000 frames; public repo = free minutes |
| Cron didn't fire | GitHub disables schedules after 60 repo-idle days — state commits keep it alive; check Actions isn't paused |
