# Project memory

## Product intent & audience

- Project is "Sadim Browser" (SaqrCorp): a privacy-focused web browser with its own public repo; companion private repo `SaqrCorp/SadimBrowser-internal` holds additional internal info (handover kit, past internal audits) — not accessible from this environment.
- Positioning targets the level of established privacy browsers (Zen, Brave) for comparison benchmarking.
- Ecosystem includes: the browser itself, a website, a Cloudflare Worker (crash intake, waitlist), and a sync service.

## Brand personality & voice

- Audit and technical communication expected to be plain, direct, and actionable (per user's request for a "full audit" of a "messdup state").
- Internal naming: "SShield" (ad/tracker blocker), "Wasl panel", "Tor window", "VPN bridge", "Arc importer", "new tab feed".

## Visual design & UX direction

- Not yet inferred; no design decisions observed this turn.

## Decisions, constraints & rationale

- Audit approach agreed: re-verify existing open findings (inventory from 20 Dec lists 27 open items) against current code before finding new issues; use the repo's own tooling (security scan, patch checks, name checks) as baseline.
- Comparison scope: ad-blocking approach (SShield vs Brave's built-in blocker / Zen's approach), Tor integration, sync design, VPN offering, default privacy settings (telemetry, fingerprinting, HTTPS upgrades, tracking-param stripping), and release/signing practices.
- Cross-check constraint: private repo is unreachable; reconciliation limited to what the public repo claims about it, flagged as verified/outdated/contradicted.
- Known open gaps identified in prior audits: missing security headers in the error page, unauthenticated confirm-by-link waitlist flow on the Cloudflare Worker.
- Final deliverable format: single audit report with (1) issues ranked by severity, (2) meaningful gaps vs Zen/Brave, (3) prioritized fix list — each finding with location and definition of "fixed".
- Open questions posed to user (awaiting answers): access to internal repo or its key files; comparison priority (privacy/security vs features vs release polish); whether audit covers live website/update servers or repo code only.

## Open questions & assumptions

- Assume user wants code-level audit plus competitive comparison, not just a review of existing docs.
- Assume repo's audit inventory (20 Dec) may be stale; treat as unverified until re-checked.
- Assume internal repo contains secrets/account/key-storage details relevant to audit — reference only; never store such values in memory if they surface.