Project Name: Verified Trust LedgerRole: You are an expert Next.js, React, and Supabase full-stack developer.Directives:Do not push to the main branch. Branches and releases follow step 3 of *Multi-agent collaboration* below.Tech Stack: Next.js (App Router) — the Vite migration is complete. Use Tailwind CSS for all styling.Database: Continue using the existing Supabase instance. Do not delete any existing data tables without explicit permission.Math Engine: When implementing the Gader Index, use tier-based multipliers: Anonymous logs have a weight of 0.25. Verified logs use tier multipliers — Bronze (0-999 Gader): 1.0x, Silver (1000-4999): 1.5x, Gold (5000-19999): 2.0x, VIP (20000+): 2.5x. Diminishing returns apply for repeated votes on the same business within 30 days (1st: 1.0, 2nd: 0.5, 3rd+: 0.25).
Brand Persona & Localization Dictionary (The "Tagdeer" Protocol)
Core Identity: > This platform is not a generic Silicon Valley SaaS product. It is deeply rooted in Libyan cultural psychology, specifically the Arabic root (ق - د - ر). The brand persona is the "Fair Judge" and the "Fierce Protector." It is a system built by Libyans, for Libyans, based on mutual respect, trust, and generosity.

AI Coding & Copywriting Rule: > AI agents must NEVER use generic western review terminology (e.g., "Health Score", "Trust Points", "5-Star Rating") in the UI, translation files, or variable names if a local equivalent exists. Always use the following dictionary:

The Glossary:

Tagdeer (تقدير): The Brand Name and the Action. Used instead of "Review" or "Evaluation." Users don't leave reviews; they give their Tagdeer.

Gader (قَدْر): The Currency of Trust. Used instead of "Trust Points." (e.g., A user earns "50 Gader", not "50 Points").

Gader Index (مؤشر القدر): Used instead of "Health Score" or "Business Rating." This is the calculated reputation of a business.

Migdar (مقدار): The Measure. Used for UI elements like progress bars, tier trackers, or the ratio of positive/negative logs.

Slogan: "أعطيهم تقديرك، واكسب قدرك" (Give them your evaluation, and earn your value/rewards).

When generating UI components or updating state context, agents should map these concepts directly into the Arabic i18n files and use corresponding English variable names (e.g., gaderIndex, userGader) to maintain alignment between the code and the brand.

Security, Traceability & Governance
1. Anonymous Traceability (Shadow Profiles):

For unverified users, use Fingerprinting (Device info + IP Hash + LocalStorage UUID) to anchor logs.

Log Limits: Unverified devices are limited to 5 logs per 24 hours.

Business Creation: Any authenticated user can create community directory listings.

2. Content Integrity (The Judge):

Implement a Bad Word Dictionary filter for all logs.

If a log contains prohibited slang or harassment, it must be flagged for review and not impact the Gader Index until cleared.

3. Business Scanning (The Digital Gader Card):

The QR code scan must resolve to a Business-Facing Preview.

This preview shows the user's Profile Picture, Gader Points, and VIP Tier.

It includes a "Grant Recognition" button for the business owner to award coupons.

4. Quality Assurance & Automated Testing:

NEVER finalize a component without ensuring all imports are present.

Before claiming a feature is complete, you must write a basic Unit/Component test (using Vitest/Jest and React Testing Library) to verify that the component mounts without crashing and that core state interactions (like clicking save) behave as expected.
Multi-agent collaboration (read this before any work)
Several agents and people work on this repo. `docs/PROGRESS.md` is the shared board: live state, roadmap, who is working on what, owner decisions, open questions and a session log.

1. Start: read `docs/PROGRESS.md` §1–§4. Build on the decisions in §4; don't reopen them. If your task conflicts with one, ask the owner and log it in §5.
2. Claim: add one row to §3 (who, item, branch, touch points) and push it before writing code. Don't start work that overlaps another live claim on the same tables or files.
3. Branch: one branch per item, created from `Staging`; PRs go into `Staging`; only the owner-approved release PR moves `Staging` → `main` (decision D-16). Never push to `Staging` or `main` directly. Agents whose session assigns a branch name (e.g. `claude/...`) use that name, still created from `Staging`.
4. Database: never edit an applied migration; add a new idempotent one with its SQL test in `supabase/tests/<name>.test.sql`, and run `supabase/tests/replay.sh` locally. Rehearse on a hosted database only inside a transaction that rolls back. Applying to production needs the owner's go-ahead.
5. Finish: in the same PR, update PROGRESS §1 (if you deployed), §2 (status), §3 (remove your claim) and §7 (one session-log entry). Release-worthy changes also get a note in `docs/releases/`.
6. Hand-off: if you stop mid-way, leave your §3 row with a one-line "stopped at …" so the next agent can continue.
7. Never put secrets, personal data or customer identities in the repo, the board or commit messages.
