# Project memory

## Product intent & audience

- Project is "Sadim Browser" (SaqrCorp): a privacy-focused web browser with its own public repo; companion repo `SaqrCorp/SadimBrowser-internal` is now public and accessible — contains a handover kit and two internal audits (61-finding December audit; 15-repo security audit).
- Positioning targets the level of established privacy browsers (Zen, Brave) for comparison benchmarking.
- Ecosystem: browser, website, Cloudflare Worker (crash intake, waitlist), sync service (Saqr ID / Wasl), Tor window, VPN bridge, Arc importer, new tab feed.

## Brand personality & voice

- Audit and technical communication: plain, direct, actionable; findings must have location and definition of "fixed".
- Internal naming: "SShield" (ad/tracker blocker), "Wasl panel", "Tor window", "VPN bridge", "Arc importer", "new tab feed".

## Visual design & UX direction

- Not yet inferred; no design decisions observed.

## Decisions, constraints & rationale

- Audit approach: re-verify the 27 open items from the 20 Dec inventory against current code before finding new issues; run repo's own check scripts as baseline.
- Internal repo's two audits match what the public repo's audit inventory summarizes — the public inventory is faithful, not a distortion.
- Internal repo front page is stale (claims no release/deployed site) while public repo shows shipped beta and live site; treat public repo as source of truth, flag internal claims as outdated.
- Internal-only (owner-level) risks to fold into final report: no working Wasl database backup (Saqr ID accounts exist in one place only), single-person account access with one account lacking 2FA, Blacksmith CI bill past its $100 limit (against $0 budget rule), stale Cloudflare tokens, two SShield crawlers on two accounts with repos disagreeing on which is live, no external downtime monitor.
- Internal security audit confirms no leaked secret values in repo; remaining big risks are owner actions (backup permission, branch protection, secret environments), not code.
- Comparison scope: ad-blocking (SShield vs Brave/Zen), Tor integration, sync design, VPN, default privacy settings (telemetry, fingerprinting, HTTPS upgrades, tracking-param stripping), release/signing practices; build on internal audit's Zen research (session-loss complaints, fork update lag) rather than repeating it.
- Report structure: single document — issues ranked by severity, meaningful gaps vs Zen/Brave, ordered fix list separating "code fixes" from "owner-only steps".
- Known code gaps to re-verify: error-page missing security headers, unauthenticated confirm-by-link waitlist flow, patch fuzz, pref check gap, missing update deadline alarm, Arc importer unsafe URL handling, feed unbounded fetches, load-replay in Tor/VPN bridge, missing user-gesture check, sync phrase-as-key design.

## Open questions & assumptions

- Awaiting user answers: (1) comparison priority — privacy/security vs features/speed vs release polish; (2) audit live website/update servers too, or repo code only. Question about internal repo access is resolved (now public).
- Assume the 20 Dec inventory may be stale; treat as unverified until re-checked.
- Handover kit references accounts, secrets map, and key storage — reference only; never store secret values in memory if they surface.