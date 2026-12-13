# This Source Code Form is subject to the terms of the Mozilla Public
# License, v. 2.0. If a copy of the MPL was not distributed with this
# file, You can obtain one at http://mozilla.org/MPL/2.0/.
"""No emoji where an icon belongs (owner, 2026-12-13; docs/design/REDESIGN.md, round 4).

Sadim's icons are Saqr Icons (scripts/sync-icons.mjs). An emoji or a pictograph
character drawn as an icon takes the system's emoji font, its colours and its
size, and reads differently on every platform. These checks keep them out of
everything Sadim ships, and check that the places where Firefox itself draws one
(a menu glyph in three strings, two characters on about:processes) are covered.
They read the repository only. Run them with
  python3 -m unittest discover -s tests/identity -v
"""

import re
import unittest

from test_identity import REPO

# Emoji and pictographs: the emoji planes, Miscellaneous Symbols and Dingbats
# (U+2600 to U+27BF, the menu glyph U+2630 among them), arrows and shapes drawn
# as emoji (U+2B00 to U+2BFF), Miscellaneous Technical (U+2300 to U+23FF, the
# hourglass and the watch), the emoji presentation selector, the keycap, the
# few emoji outside those blocks and the tag characters of flag sequences.
EMOJI = re.compile(
    "[\U0001f000-\U0001faff\u2600-\u27bf\u2b00-\u2bff\u2300-\u23ff"
    "\ufe0f\u20e3\u2139\u24c2\u3030\u303d\u3297\u3299\U000e0020-\U000e007f]"
)

# macOS writes its modifier keys as characters, not icons: Command, Control and
# Option, in shortcut labels ("⇧⌘Y") and the comments that describe them.
KEY_GLYPHS = {"\u2318", "\u2303", "\u2325"}

# Everything Sadim ships that a person can see: the frame and its pages, the
# strings, the new tab, Sadim's features and its built-in add-ons.
SHIPPED = [
    "theme",
    "l10n",
    "homepage/lib",
    "newtab",
    "components",
    "features",
    "tabs",
    "privacy",
    "international",
    "search",
    "settings",
    "sponsored",
    "vpn",
    "extensions",
    "arcimport",
    "branding",
    "patches",
]

TEXT = {".css", ".svg", ".mjs", ".js", ".json", ".ftl", ".properties", ".html", ".xhtml", ".patch", ".mn", ".inc", ".dtd"}

# The Arc importer maps the emoji Arc users gave their spaces to Saqr Icons
# (arcimport/SadimArcMapping.sys.mjs); it reads emoji, it never draws one.
READS_EMOJI = {"arcimport/SadimArcMapping.sys.mjs"}


def shipped_files():
    for entry in SHIPPED:
        path = REPO / entry
        files = [path] if path.is_file() else sorted(p for p in path.rglob("*") if p.is_file())
        for f in files:
            rel = f.relative_to(REPO).as_posix()
            parts = rel.split("/")
            if f.suffix not in TEXT or rel in READS_EMOJI or "tests" in parts or "fixtures" in parts:
                continue
            yield rel, f


def emoji_in(text):
    return [ch for ch in EMOJI.findall(text) if ch not in KEY_GLYPHS]


def lines_of(rel, f):
    lines = f.read_text(encoding="utf-8", errors="replace").splitlines()
    if f.suffix == ".patch":
        # A patch's context lines are Firefox's own text; Sadim answers only for what it adds.
        return [(n, l[1:]) for n, l in enumerate(lines, 1) if l.startswith("+") and not l.startswith("+++")]
    return list(enumerate(lines, 1))


class NoEmoji(unittest.TestCase):
    def test_the_pattern(self):
        for ch in "\U0001f600\u2630\u231b\u2699\u2b50\ufe0f\U0001f1f8":
            self.assertTrue(emoji_in(ch), f"U+{ord(ch):04X}")
        # Arabic, Latin, the guillemets, the arrows Sadim's strings use and the macOS keys are not emoji
        for text in ("«تبويب» tab", "→ ← ↑ ↓ ⇧", "⌘ ⌃ ⌥", "١٢٣ ٪"):
            self.assertEqual(emoji_in(text), [], text)

    def test_no_emoji_in_shipped_files(self):
        hits = []
        for rel, f in shipped_files():
            for n, line in lines_of(rel, f):
                found = emoji_in(line)
                if found:
                    codes = " ".join(f"U+{ord(ch):04X}" for ch in found)
                    hits.append(f"{rel}:{n}: {codes}: {line.strip()[:80]}")
        self.assertEqual(hits, [], "Emoji in place of icons; use Saqr Icons (scripts/sync-icons.mjs):\n" + "\n".join(hits))

    def test_the_arc_mapping_is_the_only_exception(self):
        for rel in READS_EMOJI:
            self.assertTrue((REPO / rel).is_file(), rel)


class FirefoxGlyphsCovered(unittest.TestCase):
    """Where Firefox's own text or styles draw an emoji as an icon, Sadim replaces it."""

    # Firefox's strings that draw the main menu as U+2630, in both languages Sadim ships
    MENU_GLYPH = {
        "browser/browser/backupSettings.ftl": [
            "backup-file-moz-browser-restore-step-1",
            "backup-file-other-browser-restore-step-2",
        ],
        "browser/browser/profiles.ftl": ["profiles-appmenu-callout-tour-subtitle"],
    }

    def test_menu_glyph_strings_have_overlays(self):
        for locale in ("en-US", "ar"):
            for path, ids in self.MENU_GLYPH.items():
                text = (REPO / "l10n" / locale / path).read_text(encoding="utf-8")
                for ident in ids:
                    found = re.search(rf"^{re.escape(ident)} = (.+)$", text, re.M)
                    self.assertIsNotNone(found, f"{locale}/{path}: {ident}")
                    self.assertEqual(emoji_in(found.group(1)), [], f"{locale}/{path}: {ident}")

    def test_about_processes_icons(self):
        css = (REPO / "theme/toolkit/themes/shared/sadim/content.css").read_text(encoding="utf-8")
        block = css.split(':root:has(link[href="chrome://global/content/aboutProcesses.css"])', 1)[1]
        # The gear in the actions column's heading is hidden behind Settings' icon
        self.assertRegex(block, r"#column-kill \{\s*color: transparent;\s*background: url\(\"chrome://global/skin/icons/settings\.svg\"\)")
        # The hourglass before a frozen process is Saqr Icons', not U+231B
        self.assertRegex(block, r"\.process\.hung > :first-child > :not\(\.twisty\)::before \{\s*content: \"\";")
        self.assertIn("chrome://browser/skin/sadim/icons/hourglass.svg", block)
        self.assertTrue((REPO / "theme/browser/themes/shared/sadim/icons/hourglass.svg").is_file())


if __name__ == "__main__":
    unittest.main()
