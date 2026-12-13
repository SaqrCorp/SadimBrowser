#!/usr/bin/env python3
# This Source Code Form is subject to the terms of the Mozilla Public
# License, v. 2.0. If a copy of the MPL was not distributed with this
# file, You can obtain one at http://mozilla.org/MPL/2.0/.
"""Fail when a page that loads Firefox's skin blocks Sadim's fonts.

Sora and IBM Plex Sans Arabic load from chrome://global/skin/sadim/fonts/
(patches/0152). A page whose Content Security Policy is `default-src 'none'`
with no `font-src chrome:` blocks them and draws in the system face
(patches/0154, patches/0157). This reads every page under browser/ and
toolkit/ in a Sadim tree and lists each one that links a chrome:// stylesheet
under such a policy. Run by scripts/apply.sh after the patches:
  python3 scripts/check-font-csp.py <source>
"""

import re
import sys
from pathlib import Path

META = re.compile(r'<meta\s+http-equiv="Content-Security-Policy"\s+content="([^"]*)"', re.S | re.I)
STYLESHEET = re.compile(r"chrome://[^\"'\s)]+\.css")
SUFFIXES = (".html", ".xhtml", ".template", ".js")
TOPS = ("browser", "toolkit")
SKIP = {"test", "tests", "testing", "node_modules"}


def directives(policy):
    found = {}
    for part in policy.split(";"):
        words = part.split()
        if words:
            found[words[0].lower()] = words[1:]
    return found


def blocks_chrome_fonts(policy):
    d = directives(policy)
    sources = d.get("font-src", d.get("default-src"))
    if sources is None:
        return False
    return not any(s == "*" or s.startswith("chrome:") for s in sources)


def problems(root):
    found = []
    for top in TOPS:
        for path in sorted((root / top).rglob("*")):
            if path.suffix not in SUFFIXES or SKIP & set(path.relative_to(root).parts):
                continue
            try:
                text = path.read_text(encoding="utf-8")
            except (UnicodeDecodeError, OSError):
                continue
            if not STYLESHEET.search(text):
                continue
            for m in META.finditer(text):
                if blocks_chrome_fonts(" ".join(m.group(1).split())):
                    found.append(str(path.relative_to(root)))
                    break
    return found


def main():
    if len(sys.argv) != 2:
        sys.exit("usage: check-font-csp.py <source>")
    found = problems(Path(sys.argv[1]))
    if found:
        sys.exit("error: these pages block Sadim's fonts; add font-src chrome: to their policy "
                 "(patches/0157-sadim-page-font-src.patch):\n  " + "\n  ".join(found))
    print("font-src: every page that loads Firefox's skin allows chrome: fonts")


if __name__ == "__main__":
    main()
