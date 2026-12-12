#!/usr/bin/env python3
# This Source Code Form is subject to the terms of the Mozilla Public
# License, v. 2.0. If a copy of the MPL was not distributed with this
# file, You can obtain one at http://mozilla.org/MPL/2.0/.
"""Point Firefox's in-app uses of the app icon at the Sadim mark's SVG.

Inside the browser the Sadim mark is the gradient mark alone, never on a tile
(owner, 2026-12-12; docs/design/REDESIGN.md, round 2). Firefox draws its logo
from chrome://branding/content/icon16.png to icon128.png (the app icon, which
the operating system also uses) and about-logo.png in the address bar, Settings,
dialogs, about: pages and their tab icons. This script rewrites those addresses
in Firefox's source to chrome://branding/content/about-logo.svg, the gradient
mark that takes lifted stops on a dark page (scripts/make-branding-art.py,
auto_mark), so it stays sharp and keeps its contrast in both schemes.

The files are listed, so a rebase that moves one fails here instead of shipping
the tile, and a new use of a branding PNG that is not listed fails too. Left
alone, with the reason:
- browser/components/qrcode/QRCodeWorker.worker.mjs draws about-logo@2x.png on a
  canvas in a worker, which takes no SVG; that PNG is the gradient mark, for a
  QR code on white.
- browser/components/backup/BackupService.sys.mjs puts the app icon in the
  backup's archive page, read outside Sadim, where the app icon names the app.
- Storybook stories and tests are not shipped.

Usage: plain-mark.py <firefox-source>
"""

import re
import sys
from pathlib import Path

PLAIN = "chrome://branding/content/about-logo.svg"
TILE = re.compile(r"chrome://branding/content/(?:icon(?:16|32|48|64|128)|about-logo(?:@2x)?)\.png")
# A <link> or other tag whose image now is an SVG says so
PNG_TYPE = re.compile(r'(<link\b[^>]*?)type="image/png"([^>]*?' + re.escape(PLAIN) + ")", re.S)
PNG_TYPE_AFTER = re.compile(r"(<link\b[^>]*?" + re.escape(PLAIN) + r'[^>]*?)type="image/png"', re.S)

FILES = [
    "browser/base/content/aboutDialog.css",
    "browser/base/content/browser.js",
    "browser/components/aboutlogins/content/aboutLogins.html",
    "browser/components/aboutlogins/content/aboutLoginsImportReport.html",
    "browser/components/aboutwelcome/content/aboutwelcome.html",
    "browser/components/aiwindow/ui/content/firstrun.html",
    "browser/components/asrouter/content/asrouter-admin.html",
    "browser/components/asrouter/modules/InfoBar.sys.mjs",
    "browser/components/asrouter/modules/OnboardingMessageProvider.sys.mjs",
    "browser/components/asrouter/modules/PanelTestProvider.sys.mjs",
    "browser/components/migration/FirefoxProfileMigrator.sys.mjs",
    "browser/components/migration/content/migration-dialog-window.html",
    "browser/components/preferences/config/downloads.mjs",
    "browser/components/tabbrowser/content/opentabs.html",
    "browser/components/tabbrowser/content/tabbrowser.js",
    "browser/components/urlbar/QuickActionsLoaderDefault.sys.mjs",
    "browser/components/urlbar/UrlbarProviderCalculator.sys.mjs",
    "browser/components/urlbar/UrlbarProviderQuickSuggestContextualOptIn.sys.mjs",
    "browser/components/urlbar/content/UrlbarView.mjs",
    "browser/extensions/newtab/content-src/components/Logo/_Logo.scss",
    "browser/extensions/newtab/css/activity-stream.css",
    "browser/extensions/newtab/css/nova/activity-stream.css",
    "browser/themes/shared/browser-shared.css",
    "browser/themes/shared/controlcenter/panel.css",
    "browser/themes/shared/identity-block/identity-block.css",
    "browser/themes/shared/preferences/applications.css",
    "browser/themes/shared/toolbarbutton-icons.css",
    "browser/themes/shared/urlbar/view-nova.css",
    "browser/themes/shared/urlbar/view-proton.css",
    "toolkit/components/aboutpdf/content/aboutPDF.html",
    "toolkit/components/aboutprocesses/content/aboutProcesses.js",
    "toolkit/components/normandy/content/about-studies/about-studies.html",
    "toolkit/components/prompts/src/CommonDialog.sys.mjs",
    "toolkit/content/aboutAbout.html",
    "toolkit/content/aboutProfiles.xhtml",
    "toolkit/content/aboutSupport.xhtml",
    "toolkit/content/neterror/supportpages/connection-not-secure.html",
    "toolkit/content/neterror/supportpages/time-errors.html",
    "toolkit/content/widgets/moz-page-nav/moz-page-nav.css",
    "toolkit/mozapps/extensions/content/components/addon-mlmodel-details.mjs",
    "toolkit/mozapps/extensions/content/components/mlmodel-card-list-additions.mjs",
    "toolkit/themes/osx/global/wizard.css",
    "toolkit/themes/windows/global/wizard.css",
]
LEFT_ALONE = {
    "browser/components/qrcode/QRCodeWorker.worker.mjs",
    "browser/components/backup/BackupService.sys.mjs",
}
SCANNED = ("browser", "toolkit")
SUFFIXES = {".css", ".js", ".mjs", ".jsx", ".scss", ".html", ".xhtml", ".template"}


def shipped(rel):
    parts = rel.split("/")
    return not (
        rel.endswith(".stories.mjs")
        or any(p in ("test", "tests", "storybook", "docs") or p.startswith("test_") for p in parts)
    )


def rewrite(text):
    text, n = TILE.subn(PLAIN, text)
    text = PNG_TYPE.sub(r'\1type="image/svg+xml"\2', text)
    text = PNG_TYPE_AFTER.sub(r'\1type="image/svg+xml"', text)
    return text, n


def main(src):
    src = Path(src)
    errors = []
    for rel in FILES:
        path = src / rel
        if not path.is_file():
            errors.append(f"{rel}: Firefox no longer has this file")
            continue
        text, n = rewrite(path.read_text(encoding="utf-8"))
        if n == 0:
            errors.append(f"{rel}: no branding PNG to replace")
            continue
        path.write_text(text, encoding="utf-8")
        print(f"  {rel} ({n})")
    # A use Firefox added since this list was made
    listed = set(FILES) | LEFT_ALONE
    for top in SCANNED:
        for path in (src / top).rglob("*"):
            if not path.is_file() or path.suffix not in SUFFIXES:
                continue
            rel = path.relative_to(src).as_posix()
            if rel in listed or not shipped(rel):
                continue
            if TILE.search(path.read_text(encoding="utf-8", errors="replace")):
                errors.append(f"{rel}: uses a branding PNG and is not listed in scripts/plain-mark.py")
    for e in errors:
        print(f"error: {e}", file=sys.stderr)
    return 1 if errors else 0


if __name__ == "__main__":
    if len(sys.argv) != 2:
        sys.exit(__doc__)
    sys.exit(main(sys.argv[1]))
