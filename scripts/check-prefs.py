#!/usr/bin/env python3
# This Source Code Form is subject to the terms of the Mozilla Public
# License, v. 2.0. If a copy of the MPL was not distributed with this
# file, You can obtain one at http://mozilla.org/MPL/2.0/.
"""Fail if a preference Sadim sets is not a preference the Firefox source knows.

A pref name Firefox no longer reads is silently ignored, so a lock on it
protects nothing. This reads every pref("name", value[, attr]); line in the
given files and looks for the name in the extracted Firefox tree: as an entry
in modules/libpref/init/StaticPrefList.yaml, or as a quoted string in its
source. Prefs that Firefox reads relative to a branch (the new tab's and the
address bar's) are also found by their name inside that branch, and prefs it
reads by a name it builds by the template it builds them from.

A definition is not a read: Firefox's default pref files (all.js, firefox.js)
and Sadim's own pref files copied into the tree (the branding prefs, which are
settings/prefs.js itself, and the Tor window's) are left out of the search, or
every name Sadim sets would find itself (docs/AUDIT-STABILITY-2026-12.md S-P1).

Usage: check-prefs.py <firefox-source> <prefs file>...
"""

import re
import subprocess
import sys
from pathlib import Path

# What a prefs file can hold: a quoted string, true, false, or a whole number. Not a decimal - Firefox's prefs parser
# has no float type and drops the line with "pref parse error: unexpected character", which is how two smooth-scroll
# preferences shipped broken and nobody noticed until a build log was read (2026-12-20). A float belongs in a string,
# read with GetFloatPref.
VALUE = re.compile(r'^("(?:[^"\\]|\\.)*"|true|false|-?\d+)$')
PREF = re.compile(r'^\s*pref\(\s*"([^"]+)"\s*,\s*(.+?)\s*(?:,\s*(locked|sticky)\s*)?\)\s*;\s*$')
# Branches whose prefs Firefox reads by their short name.
BRANCHES = ("browser.newtabpage.activity-stream.", "browser.urlbar.", "browser.tabs.crashReporting.")
# Prefs Firefox reads by a name it builds: the name passes when the template is in the source.
BUILT_NAMES = {
    r"browser\.migrate\.[\w-]+\.enabled": "browser.migrate.${key}.enabled",
    r"browser\.backup\.template\.fallback-download\.\w+": "browser.backup.template.fallback-download.${updateChannel}",
    r"font\.name-list\.[\w-]+\.[\w-]+": "font.name-list.",
    # The user agent's prefs are built by the macro the header defines:
    # "#define UA_PREF(_pref) UA_PREF_PREFIX _pref", UA_PREF_PREFIX being
    # "general.useragent." (esr153, netwerk/protocol/http/nsHttpHandler.cpp:119,137).
    # general.useragent.compatMode.firefox is read through it at 1321-1323 and is
    # what keeps the Firefox/<version> token once the app is not named Firefox.
    r"general\.useragent\.[\w.]+": "UA_PREF_PREFIX",
}
# Files that define prefs without reading them.
DEFINITIONS = ("all.js", "firefox.js", "firefox-branding.js", "tor-window-prefs.js")
SOURCE_GLOBS = ["*.js", "*.mjs", "*.cpp", "*.h", "*.idl", "*.yaml", "*.toml", "*.css", "*.xhtml", "*.html", "*.rs"]


def read_prefs(path):
    """Return [(name, value, attr, line number)]; fail on a line that looks like a pref but does not parse."""
    found = []
    for n, line in enumerate(Path(path).read_text(encoding="utf-8").splitlines(), 1):
        if not line.lstrip().startswith("pref("):
            continue
        m = PREF.match(line)
        if not m:
            sys.exit(f"error: {path}:{n}: cannot parse: {line.strip()}")
        if not VALUE.match(m.group(2)):
            sys.exit(
                f"error: {path}:{n}: a prefs file cannot hold {m.group(2)}: it takes a quoted string, true, false or "
                f"a whole number, never a decimal (declare a float as a string and read it as one): {line.strip()}"
            )
        found.append((m.group(1), m.group(2), m.group(3), n))
    return found


def known_names(src, wanted):
    yaml = (src / "modules/libpref/init/StaticPrefList.yaml").read_text(encoding="utf-8")
    known = set(re.findall(r"^- name: (\S+)$", yaml, re.M)) & wanted
    patterns = set()
    for name in wanted - known:
        patterns.add(f'"{name}"')
        patterns.update(f'"{t}' if t.endswith(".") else t for n_re, t in BUILT_NAMES.items() if re.fullmatch(n_re, name))
        for branch in BRANCHES:
            if name.startswith(branch):
                patterns.add(f'"{name[len(branch):]}"')
    if not patterns:
        return known
    cmd = ["grep", "-rhoF", "--binary-files=without-match"]
    cmd += [f"--include={g}" for g in SOURCE_GLOBS]
    cmd += [f"--exclude={f}" for f in DEFINITIONS]
    for p in sorted(patterns):
        cmd += ["-e", p]
    cmd.append(str(src))
    out = subprocess.run(cmd, capture_output=True, text=True, check=False)
    if out.returncode > 1:
        sys.exit(f"error: grep failed: {out.stderr.strip()}")
    hits = {line.strip('"') for line in out.stdout.splitlines()}
    for name in wanted - known:
        short = [name[len(b):] for b in BRANCHES if name.startswith(b)]
        built = [t.strip('"') for n_re, t in BUILT_NAMES.items() if re.fullmatch(n_re, name)]
        if name in hits or any(s in hits for s in short) or any(t in hits for t in built):
            known.add(name)
    return known


def main():
    if len(sys.argv) < 3:
        sys.exit("usage: check-prefs.py <firefox-source> <prefs file>...")
    src = Path(sys.argv[1])
    prefs = {path: read_prefs(path) for path in sys.argv[2:]}
    wanted = {name for found in prefs.values() for name, *_ in found}
    known = known_names(src, wanted)
    # A system colour pref ("ui.accentcolor") has a dark-scheme twin with ".dark"
    # appended, which Firefox builds at run time (nsXPLookAndFeel GetColorFromPref).
    known |= {n for n in wanted if n.startswith("ui.") and n.endswith(".dark") and n[: -len(".dark")] in known}
    missing = [(path, n, name) for path, found in prefs.items() for name, _, _, n in found if name not in known]
    for path, n, name in missing:
        print(f"error: {path}:{n}: {name} is not a preference in this Firefox source", file=sys.stderr)
    if missing:
        sys.exit(1)
    print(f"Preferences: all {len(wanted)} names exist in {src}")


if __name__ == "__main__":
    main()
