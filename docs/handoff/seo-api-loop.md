# Headless Search Console + GA4 SEO Loop

Run weekly SEO & analytics reports directly against official Google REST APIs — **no Chrome, no OAuth popups, no third-party plugins, and zero extra npm packages**.

## One-Time Setup (~3 minutes)

1. Open **Google Cloud Console** (https://console.cloud.google.com) and select/create a project (e.g., `tagdeer-analytics`).
2. Enable these APIs in **APIs & Services → Library**:
   - **Google Search Console API**
   - **Google Analytics Data API**
   - **Google Analytics Admin API** *(optional — only needed for `--sync-key-events`)*
3. Go to **IAM & Admin → Service Accounts → Create Service Account**:
   - Name: `tagdeer-seo-bot`
   - Click **Keys → Add Key → Create new key → JSON** and save it outside the repo at:
     `~/.config/tagdeer/gsc-ga4-sa.json` *(never commit this file to git)*.
4. Copy the service account email (`tagdeer-seo-bot@....iam.gserviceaccount.com`) and grant it access in:
   - **Google Search Console** (`sc-domain:tagdeer.app`) → **Settings → Users and permissions → Add user** (**Restricted** or **Full**).
   - **Google Analytics 4** (Property `569752115`) → **Admin → Property Access Management → Add users** (**Viewer**, or **Editor** if using `--sync-key-events`).

## Running the Loop

```bash
# Print 28-day CTR leaks, Page-2 quick wins, and GA4 top pages
node scripts/seo-loop-report.mjs

# Also auto-mark newly arrived Tagdeer key events in GA4
node scripts/seo-loop-report.mjs --sync-key-events

# Save report to a file
node scripts/seo-loop-report.mjs --days 28 --out /tmp/tagdeer-seo-report.md
```

## Automating Weekly

Use Antigravity's `/schedule` command (e.g., every Sunday morning) to run `node scripts/seo-loop-report.mjs --sync-key-events`, review the CTR leaks and Page-2 queries, and open a PR into `Staging` with targeted `<title>`, `<meta description>`, and FAQ updates.
