# One-time Meta setup: takes your short-lived Graph API Explorer token (+ app id/secret),
# exchanges it for a 60-day token, lists your Pages, and writes the three secrets straight
# into GitHub (never-expiring Page token + Page id + IG user id).
# Run:  python scripts/meta_setup.py
import json
import subprocess
import sys

import requests

REPO = "ryantheeditor28-ops/paxiul-shorts"
GRAPH = "https://graph.facebook.com/v21.0"

SCOPES = ("pages_show_list,pages_manage_posts,pages_read_engagement,"
          "instagram_basic,instagram_content_publish")


def gh_set(name, value):
    r = subprocess.run(["gh", "secret", "set", name, "--repo", REPO, "--body", value],
                       capture_output=True, text=True)
    print(f"  {name}: {'set OK' if r.returncode == 0 else 'FAILED: ' + r.stderr.strip()}")


def main():
    print("== Meta setup ==")
    print("Step 1 done outside: open https://developers.facebook.com/tools/explorer")
    print(f"  - select your app, add these permissions: {SCOPES}")
    print("  - Generate Access Token -> copy it (this is the SHORT-LIVED token)\n")
    short = input("Paste the short-lived token: ").strip()
    app_id = input("App ID (developers.facebook.com -> your app -> Settings -> Basic): ").strip()
    app_secret = input("App secret (same page, show it): ").strip()

    print("\nExchanging for a 60-day token ...")
    r = requests.get(f"{GRAPH}/oauth/access_token", params={
        "grant_type": "fb_exchange_token", "client_id": app_id,
        "client_secret": app_secret, "fb_exchange_token": short}, timeout=30)
    tok = r.json().get("access_token")
    if not tok:
        print(f"exchange failed: {r.text[:300]}")
        return 1
    print("  got 60-day user token")

    print("\nReading your Pages (this also gives the never-expiring PAGE tokens) ...")
    r = requests.get(f"{GRAPH}/me/accounts", params={
        "fields": "name,access_token,instagram_business_account", "access_token": tok}, timeout=30)
    pages = r.json().get("data", [])
    if not pages:
        print(f"no pages found: {r.text[:300]}")
        return 1
    print(f"  {len(pages)} page(s):")
    for i, p in enumerate(pages):
        ig = (p.get("instagram_business_account") or {}).get("id", "-")
        print(f"  [{i}] {p['name']}  page_id={p['id']}  ig={ig}")
    pick = input("\nWhich page number should post? (enter = the one with an IG account): ").strip()
    if pick == "":
        with_ig = [p for p in pages if p.get("instagram_business_account")]
        if not with_ig:
            print("No page has a linked Instagram professional account - link one in the")
            print("Instagram app first (Settings -> Business tools -> connect a Page).")
            return 1
        page = with_ig[0]
    else:
        page = pages[int(pick)]

    ig_id = (page.get("instagram_business_account") or {}).get("id", "")
    print(f"\nSelected: {page['name']}")
    print(f"  META_ACCESS_TOKEN  = {page['access_token'][:18]}...  (never-expiring Page token)")
    print(f"  FB_PAGE_ID         = {page['id']}")
    print(f"  IG_USER_ID         = {ig_id}")
    if not ig_id:
        print("  (no IG account linked to this page - IG posting will skip until linked)")

    print("\nWriting GitHub secrets ...")
    gh_set("META_ACCESS_TOKEN", page["access_token"])
    gh_set("FB_PAGE_ID", page["id"])
    if ig_id:
        gh_set("IG_USER_ID", ig_id)

    print("\nSanity check:")
    r = requests.get(f"{GRAPH}/{page['id']}", params={
        "fields": "name", "access_token": page["access_token"]}, timeout=30)
    print(f"  FB page reads as: {r.json().get('name', r.text[:120])}")
    if ig_id:
        r = requests.get(f"{GRAPH}/{ig_id}", params={
            "fields": "username", "access_token": page["access_token"]}, timeout=30)
        print(f"  IG account reads as: @{r.json().get('username', r.text[:120])}")
    return 0


if __name__ == "__main__":
    sys.exit(main())
