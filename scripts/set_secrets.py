# One-time secret setup: prompts for each value locally and writes it straight into the
# repo's GitHub Actions secrets via `gh secret set`. Values never touch the chat, the
# repo, or the workflow logs (GitHub secrets are write-only).
# Run:  python scripts/set_secrets.py
import subprocess
import sys

SECRETS = [
    ("META_ACCESS_TOKEN",
     "The never-expiring FACEBOOK PAGE token (from Graph API Explorer -> GET /me/accounts "
     "-> your Page's access_token). Covers both Facebook and Instagram."),
    ("IG_USER_ID",
     "Your Instagram Business account id (instagram_business_account.id from the same "
     "/me/accounts response)"),
    ("FB_PAGE_ID",
     "Your Facebook Page id (the page's id from /me/accounts)"),
    ("REDDIT_CLIENT_ID",
     "Reddit script-app id (reddit.com/prefs/apps -> the string under the app name)"),
    ("REDDIT_CLIENT_SECRET",
     "Reddit script-app secret"),
    ("YT_CLIENT_ID",
     "Google OAuth client id (from openshorts setup, ending in .apps.googleusercontent.com)"),
    ("YT_CLIENT_SECRET",
     "Google OAuth client secret"),
    ("YT_REFRESH_TOKEN",
     "Google OAuth refresh token (from scripts/get_youtube_token.py)"),
]


def main():
    print("Setting repository secrets for ryantheeditor28-ops/paxiul-shorts")
    print("Values are sent straight to GitHub (write-only; unreadable afterwards).\n")
    for name, hint in SECRETS:
        existing = subprocess.run(
            ["gh", "secret", "list", "--repo", "ryantheeditor28-ops/paxiul-shorts"],
            capture_output=True, text=True)
        if name in existing.stdout:
            print(f"= {name}: already set, skipping (delete it in the repo settings to re-enter)")
            continue
        print(f"- {name}")
        print(f"    {hint}")
        value = input("    paste value (enter to skip): ").strip()
        if not value:
            print("    skipped\n")
            continue
        r = subprocess.run(
            ["gh", "secret", "set", name, "--repo", "ryantheeditor28-ops/paxiul-shorts",
             "--body", value], capture_output=True, text=True)
        if r.returncode == 0:
            print("    set OK\n")
        else:
            print(f"    FAILED: {r.stderr.strip()}\n")
    print("Done. Verify: gh secret list --repo ryantheeditor28-ops/paxiul-shorts")


if __name__ == "__main__":
    sys.exit(main())
