# Project memory

## Product intent & audience

- Project is "Sadim Browser" (SaqrCorp): a privacy-focused web browser with its own public repo; companion repo `SaqrCorp/SadimBrowser-internal` is public and accessible — contains a handover kit and two internal audits (61-finding December audit; 15-repo security audit).
- Positioning benchmarks against established privacy browsers (Zen, Brave).
- Ecosystem: browser, website, Cloudflare Worker (crash intake, waitlist), sync service (Saqr ID / Wasl), Tor window, VPN bridge, Arc importer, new tab feed.
- Feature set considered fully in scope for comparison (none skipped): SShield blocking, Tor window, VPN, tabs and spaces, new tab feed, sync via Saqr ID, Wasl panel, Nour search, reader/read-later, quick actions, themes.
- Time-critical context: Arc browser is shutting down (per user, "tomorrow"), making the Arc importer / Arc-to-Sadim migration path a top priority for incoming users.

## Brand personality & voice

- Audit and technical communication: plain, direct, actionable; findings must have location and definition of "fixed".
- Internal naming: "SShield" (ad/tracker blocker), "Wasl panel", "Tor window", "VPN bridge", "Arc importer", "new tab feed", "Nour search".

## Visual design & UX direction

- Not yet inferred; no design decisions observed.

## Decisions, constraints & rationale

- Audit approach: re-verify the 27 open items from the 20 Dec inventory against current code before finding new issues; run repo's own check scripts as baseline.
- Public repo's audit inventory is faithful to the internal audits (not a distortion). Internal repo front page is stale (claims no release/deployed site) while public repo shows shipped beta and live site; treat public repo as source of truth.
- Internal-only (owner-level) risks for final report: no working Wasl database backup (Saqr ID accounts exist in one place only), single-person account access with one account lacking 2FA, Blacksmith CI bill over its $100 limit (against $0 budget rule), stale Cloudflare tokens, two SShield crawlers on two accounts with repos disagreeing which is live, no external downtime monitor.
- Internal security audit confirms no leaked secret values in repo; biggest remaining risks are owner actions (backup permission, branch protection, secret environments), not code.
- Comparison scope (updated): every feature, each graded behind / at parity / ahead vs Zen, Brave, and (where relevant) Arc, framed as what a switcher would miss or gain — not a bare checklist. Build on internal audit's Zen research (session-loss complaints, fork update lag) rather than repeating it.
- Arc migration is highest priority: audit importer end-to-end (profile detection on Windows/macOS, including Windows Store path; spaces/pinned tabs/sidebar fidelity; safe failure on corrupt files); align the website's "switch from Arc" messaging with what the importer actually supports today.
- Known importer defect gets top priority: opens Arc's saved addresses with excessive power and accepts addresses it should refuse — must be fixed before the Arc shutdown wave.
- Report structure: single document — issues ranked by severity, meaningful gaps vs Zen/Brave/Arc, ordered fix list separating "code fixes" from "owner-only steps".
- Other known code gaps to re-verify: error-page missing security headers, unauthenticated confirm-by-link waitlist flow, patch fuzz, pref check gap, missing update deadline alarm, feed unbounded fetches, load-replay in Tor/VPN bridge, missing user-gesture check, sync phrase-as-key design.

## Open questions & assumptions

- Unanswered: should the audit also test the live website/update servers as they behave today, or repo code only? Stated default if no answer: code only, plus a quick check of the live site's security headers.
- Assume the 20 Dec inventory may be stale; treat as unverified until re-checked.
- Handover kit references accounts, secrets map, and key storage — reference only; never store secret values in memory if they surface.
- Assumption to verify: Arc's exact shutdown date and what on-disk data remains importable afterward; confirm against what the importer reads.