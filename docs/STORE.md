# Shipping Sadim in the Microsoft Store

Status, 2026-12-19: nothing has been submitted, no account exists, and the package
has not been built on Windows yet. This page says what the Store takes, what breaks
in a packaged Sadim, and what the owner has to do himself. The packaging itself is
`packaging/windows/msix/` and `scripts/make-msix.py`; it runs in
`.github/workflows/build-msix.yml` for a `release` build.

## Why the Store

Windows SmartScreen warns about Sadim's installer because nothing signs it. There
are four ways to change that, and they are not equal
(https://learn.microsoft.com/en-us/windows/apps/package-and-deploy/code-signing-options,
read 2026-12-19):

| Route | Cost | SmartScreen | Eligible for the Store |
| --- | --- | --- | --- |
| Microsoft Store, MSIX package | Free: individual registration is free, and Microsoft re-signs the package | No warning, from the first install | Yes |
| SignPath Foundation (free signing for open source) | Free, on approval; Sadim has not applied | A new certificate: warnings until reputation builds | No |
| OV certificate from a CA | $150–300 a year | Warnings until reputation builds, then clear | No |
| EV certificate | $400 or more a year | Same as OV since 2024; no instant bypass any more | No |
| Azure Artifact Signing (formerly Trusted Signing) | $9.99 a month | Warnings until reputation builds | No |

Two facts decide this. **The Store is the only route that removes the warning on
day one**: Microsoft re-signs an MSIX package after certification, so a Store
install never meets SmartScreen. And **a certificate does not buy trust any more**:
since 2024 an OV or EV signature builds reputation over releases instead of
bypassing the warning, which for a browser that few people have installed means
warnings for a while.

Azure Artifact Signing, the cheapest paid route, is closed to this project as it
stands: individual developers are limited to the USA and Canada, and organizations
to the USA, Canada, the EU and the UK (same page, read 2026-12-19). Egypt is in
neither list.

## What the Store takes

The package is an MSIX. Firefox itself ships this way and the shape is the same for
a fork (https://firefox-source-docs.mozilla.org/browser/installer/windows/installer/MSIX.html):

- **Identity.** `<Identity Name="…" Publisher="…" Version="…">` must match, character
  for character, the values Partner Center shows under the app's "View app identity
  details" (https://learn.microsoft.com/en-us/windows/apps/publish/publish-your-app/msix/app-package-requirements).
  `packaging/windows/msix/identity.json` holds them; `scripts/make-msix.py` refuses to
  pack while the publisher is still the placeholder.
- **Version.** Four numbers, each 1 to 65535, and the fourth is 0 because the Store
  reserves it. Sadim's `version.txt` holds four parts with Sadim's build number
  fourth (`153.9.0.1`), so the build number moves to the third part: `153.9.1.0`.
  The next build is `153.9.2.0`, and after an ESR move `153.10.1.0`, so versions keep
  increasing, which the Store requires. A beta number (`153.9.0.1b4`) cannot be
  expressed at all: **a beta cannot be packaged for the Store**, only a release.
- **Signature.** None is needed. The Store replaces whatever signature the package
  has with a Microsoft one after certification, so no certificate, no HSM and no
  token is bought for the Store route.
- **Capability.** `runFullTrust`, the same restricted capability Firefox's package
  declares: a browser needs its full Win32 process. The submission asks for a
  justification for each restricted capability (Partner Center, Submission options).
- **Engine rule.** Store policy 10.2.1 requires a browser to use the Chromium or
  Gecko engine and to be no more than two major versions behind it. Sadim is Gecko
  ESR 153 and follows Mozilla's point releases within two days
  (`docs/RELEASING.md`), so it meets this; the rule is also why a fork cannot sit on
  an old ESR.

The policies read on 2026-12-19 say nothing specific about VPNs, proxies or Tor, so
Sadim's private window through Tor and its wireproxy are not named by any rule we
found. Review may still ask about them; the honest answer is in `docs/PRIVACY.md`.

## What breaks, and what to do about it

**The profile moves.** An MSIX package runs with AppData write virtualization: what
it writes under `%APPDATA%` lands in the package's own container
(`%LOCALAPPDATA%\Packages\<PackageFamilyName>\LocalCache\Roaming\SaqrTech\Sadim`)
rather than in `%APPDATA%\SaqrTech\Sadim`
(https://learn.microsoft.com/en-us/windows/msix/desktop/flexible-virtualization).
Gecko already handles this: since Firefox 92 a packaged build creates its own
profile and copies an existing one into it the first time it runs
(https://bugzilla.mozilla.org/show_bug.cgi?id=1709969). A Sadim user who moves from
the installer to the Store build should therefore keep their history, bookmarks and
passwords once, on first run. **This has to be tested on the first Windows package**
before anything is submitted: it is the one behaviour that differs between a
packaged and an installed Sadim, and the vendor folder is Sadim's own
(`patches/0001-app-vendor.patch`), not Mozilla's.

After that first copy the two installs are separate: a Store Sadim and an installer
Sadim keep two profiles and do not share history. That is the price of the container,
and the alternative is worse (see below).

**The updater is off.** An MSIX package lives read-only under `WindowsApps` and is
replaced wholesale by the Store, so Firefox's updater cannot write the new files or
install its maintenance service. Firefox disables its updater in MSIX packages for
exactly this reason. `scripts/make-msix.py` does the same without a patch, by writing
`distribution/policies.json` with `DisableAppUpdate: true`, which Gecko already
honours. The consequence is real: **a packaged Sadim is updated by the Store, not by
Sadim**. Every update is a Partner Center submission, and Microsoft's certification
takes hours to a day or two, so a Mozilla security release reaches Store users later
than it reaches installer users, who get the MAR within minutes of `release.yml`.
The two-day rule in `docs/RELEASING.md` has to be read as "the Store submission goes
out within two days", and the package has to be rebuilt for every release.

A beta cannot reach Store users: only release versions have a numeric version. The
Store's package flights can serve a preview build to a chosen group, but each flight
is a separate submission and still needs a release-shaped version.

**Nothing installs itself system-wide.** No maintenance service, no scheduled task
from the installer, no `helper.exe` uninstaller: uninstalling is Windows Settings,
Apps. The manifest declares the file types (`http`, `https`, `mailto`, `.html`,
`.pdf`, `.svg`, `.webp` and the rest of Firefox's list) and the `sadim.exe` execution
alias, and that is how a packaged Sadim becomes a candidate default browser; the user
picks it in Windows Settings. Sadim cannot register itself silently, and any code
that writes `HKCU\Software\Classes` directly is writing into the package's private
hive where nothing else sees it.

**The one way out of the container.** Declaring the restricted capability
`unvirtualizedResources` with `desktop6:FileSystemWriteVirtualization` disabled
would put the profile back in `%APPDATA%\SaqrTech\Sadim` and share it with the
installer build. It is not done here, for two reasons: it needs its own justification
in review, and sharing one profile between two installs that update on different
schedules is how a profile gets written by a newer build and then opened by an older
one. Firefox's own package does not do it either.

## What the owner has to do himself

None of this can be done by an agent: it needs his identity, his agreement to
Microsoft's terms, and his name on the developer account.

1. **Developer account.** Go to https://storedeveloper.microsoft.com (the only entry
   point for the free individual flow) and register as an Individual developer. It is
   free: the $19 fee is waived in this flow
   (https://learn.microsoft.com/en-us/windows/apps/publish/whats-new-individual-developer,
   read 2026-12-19). Verification is a government-issued photo ID and a selfie, taken
   on a phone, and it pre-fills the profile. The same page says the flow covers nearly
   200 markets; confirm Egypt is one of them during sign-up, before anything else is
   planned around it. The account is personal: the Publisher identity it assigns is
   what the package has to carry, and it is not "Saqr Tech" unless a company account
   is opened instead (a company account is not free, needs the company registered,
   and `docs/LAUNCH-RUNBOOK.md` says it is not yet).
2. **Reserve the app name.** Partner Center, Apps and games, New product, reserve a
   name. The reserved name is the second half of the package identity
   (`SaqrTech.SadimBrowser` in `identity.json` is a placeholder for exactly this), and
   the first half is the publisher name Partner Center assigned.
3. **Fill in the identity.** Copy `Package/Identity/Name` and
   `Package/Identity/Publisher` from "View app identity details" into
   `packaging/windows/msix/identity.json`, exactly, and open a pull request with them.
   Nothing else in this repository needs to change for a package to be accepted.
4. **The listing.** From the submission checklist
   (https://learn.microsoft.com/en-us/windows/apps/publish/publish-your-app/msix/create-app-submission,
   read 2026-12-19), what is required rather than optional:
   - Pricing and availability: markets, audience, discoverability, schedule, base
     price (free).
   - Properties: category; the privacy policy URL (Sadim has one:
     `https://sadim.saqrcorp.tech/en/privacy/`); contact details.
   - Age ratings: the whole IARC questionnaire.
   - Packages: the `.msix` or `.msixupload` this repository builds.
   - Store listing in at least one language: description, and at least one
     screenshot (four or more recommended), store logos.
   - Submission options: a justification for each restricted capability
     (`runFullTrust`).
5. **Submit for certification, then publish.** Certification runs the Windows App
   Certification Kit and launches the app on Windows 10 and 11. The usual reasons a
   first browser submission comes back: the package identity does not match the
   account, the app fails to start in the test environment, a screenshot shows a
   version or a name the listing does not, the privacy policy URL is unreachable, or
   the restricted capability has no justification. Each fix is another submission.
6. **Every release after that** is another submission, built by the same workflow and
   uploaded by hand.

## The honest summary

- If the goal is "no SmartScreen warning", the Store is the cheapest correct answer:
  free, and no certificate to buy. It costs a separate profile for Store users, a
  second update path that waits for Microsoft's certification, and no beta channel.
- If those costs are unacceptable, the alternative is an OV certificate ($150–300 a
  year) or SignPath Foundation (free, on approval), and the warning stays until
  publisher reputation builds. SignPath is already the project's plan for signing
  (`docs/CODE_SIGNING_POLICY.md`); a certificate and a Store listing are not mutually
  exclusive, since the Store re-signs its own package regardless.
- Nothing here is submitted, signed or paid for yet.

## Sources

Read 2026-12-19:

- Code signing options, including the Store re-signing and the certificate costs:
  https://learn.microsoft.com/en-us/windows/apps/package-and-deploy/code-signing-options
- Free individual developer registration:
  https://learn.microsoft.com/en-us/windows/apps/publish/whats-new-individual-developer
- App package requirements, identity values and the version's fourth part:
  https://learn.microsoft.com/en-us/windows/apps/publish/publish-your-app/msix/app-package-requirements
- Submission checklist: https://learn.microsoft.com/en-us/windows/apps/publish/publish-your-app/msix/create-app-submission
- Flexible virtualization: https://learn.microsoft.com/en-us/windows/msix/desktop/flexible-virtualization
- Store policies (7.20), the browser rule at 10.2.1:
  https://learn.microsoft.com/en-us/windows/apps/publish/store-policies
- Firefox's MSIX package, and its updater being disabled in it:
  https://firefox-source-docs.mozilla.org/browser/installer/windows/installer/MSIX.html
- The profile copy on first run from a package:
  https://bugzilla.mozilla.org/show_bug.cgi?id=1709969
