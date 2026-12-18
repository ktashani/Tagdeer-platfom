# Headless Search Console + GA4 SEO Loop

Run weekly SEO & analytics reports directly against official Google REST APIs — **no Chrome after one-time consent, no third-party plugins, and zero extra npm packages**.

## One-Time Setup (OAuth2 Desktop Client — Recommended)

1. In **Google Cloud Console** (`tagdeer-analytics`), enable:
   - **Google Search Console API**
   - **Google Analytics Data API**
   - **Google Analytics Admin API** *(for `--sync-key-events`)*
2. In **Google Auth Platform → Branding / Audience**:
   - Configure External consent screen (`Tagdeer SEO Loop`) and add your own Google account email under **Test users**.
3. In **Google Auth Platform → Clients**:
   - Create a **Desktop app** OAuth client (`tagdeer-seo-cli`) and download the JSON to:
     `~/.config/tagdeer/gsc-ga4-client.json` (`chmod 600`, outside git).
4. Run the one-time consent flow once:
   ```bash
   node scripts/seo-loop-report.mjs --auth
   ```
   Open the printed URL, approve with your Search Console + GA4 owner account, and the refresh token is saved securely to `~/.config/tagdeer/gsc-ga4-oauth.json` (`chmod 600`).

## Running Headlessly (Zero Chrome Forever)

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
