# This Source Code Form is subject to the terms of the Mozilla Public
# License, v. 2.0. If a copy of the MPL was not distributed with this
# file, You can obtain one at http://mozilla.org/MPL/2.0/.
"""Static checks for Sadim's identity (docs/design/IDENTITY.md).

No Saqr Tech colour in the product (.agents/memory/no-saqr-colours.md), the
faces bundled and loaded from chrome:// only, the 1 px focus line, and the
plain one-colour mark on the new tab. They read the repository only: no Firefox
source, no network, no build. Run them with
  python3 -m unittest discover -s tests/identity -v
"""

import re
import unittest
from pathlib import Path

REPO = Path(__file__).resolve().parents[2]

# Saqr Tech's gold, its two darker golds and Saqr ink: never in a product.
SAQR_COLOURS = re.compile(r"daa842|c0902f|8a6420|14171d", re.IGNORECASE)

# Everything Sadim ships: the frame and its pages, the new tab, the branding
# and installer art, and the scripts that draw them.
SHIPPED = [
    "theme",
    "homepage/lib",
    "branding",
    "brand/sadim",
    "components",
    "features",
    "privacy",
    "tabs",
    "vpn",
    "sponsored",
    "arcimport",
    "international",
    "search",
    "settings",
    "newtab",
    "packaging",
    "patches",
    "scripts/make-branding-art.py",
    "scripts/sync-icons.mjs",
    "scripts/apply.sh",
]

# Wasl keeps its own look (owner, 2026-12-11): its panel, its mark and its
# shortcut tile on the new tab are Wasl's, not Sadim's.
WASL = [
    "theme/browser/themes/shared/sadim/wasl.svg",
    "newtab/tippytop/sites.json",
]

TEXT = {".css", ".svg", ".mjs", ".js", ".json", ".py", ".sh", ".xml", ".nsi", ".ftl", ".html", ".patch", ".mn", ".inc"}


def shipped_files():
    for entry in SHIPPED:
        path = REPO / entry
        files = [path] if path.is_file() else sorted(p for p in path.rglob("*") if p.is_file())
        for f in files:
            rel = f.relative_to(REPO).as_posix()
            if f.suffix in TEXT and rel not in WASL and "/tests/" not in f"/{rel}":
                yield rel, f


def added_lines(patch):
    return [l[1:] for l in patch.read_text(encoding="utf-8").splitlines() if l.startswith("+") and not l.startswith("+++")]


class NoSaqrColours(unittest.TestCase):
    """The Saqr Tech palette stays on the Saqr website; Sadim's colours come from its own mark."""

    def test_no_saqr_hex_in_shipped_files(self):
        hits = []
        for rel, f in shipped_files():
            for n, line in enumerate(f.read_text(encoding="utf-8", errors="replace").splitlines(), 1):
                if SAQR_COLOURS.search(line):
                    hits.append(f"{rel}:{n}: {line.strip()[:100]}")
        self.assertEqual(hits, [], "Saqr Tech colours in Sadim:\n" + "\n".join(hits))

    def test_no_gold_tokens(self):
        hits = [
            rel
            for rel, f in shipped_files()
            if re.search(r"--sadim-gold", f.read_text(encoding="utf-8", errors="replace"))
        ]
        self.assertEqual(hits, [])

    def test_accent_and_focus_are_the_marks_colours(self):
        tokens = (REPO / "theme/toolkit/themes/shared/sadim/tokens.css").read_text(encoding="utf-8")
        self.assertIn("--sadim-accent: light-dark(#6c4f98, #a795c1);", tokens)
        self.assertIn("--sadim-focus: light-dark(#3a5a7a, #899caf);", tokens)
        board = (REPO / "scripts/make-branding-art.py").read_text(encoding="utf-8")
        self.assertIn('INDIGO, PURPLE = "#3A5A7A", "#6C4F98"', board)


class Faces(unittest.TestCase):
    """Sora and IBM Plex Sans Arabic, bundled and loaded from chrome://, never from the network."""

    TOKENS = REPO / "theme/toolkit/themes/shared/sadim/tokens.css"
    FONTS = REPO / "theme/toolkit/themes/shared/sadim/fonts"

    def test_every_face_is_bundled_and_registered(self):
        css = self.TOKENS.read_text(encoding="utf-8")
        urls = re.findall(r'src: url\("([^"]+)"\)', css)
        self.assertGreaterEqual(len(urls), 9)
        registered = "\n".join(added_lines(REPO / "patches/0152-sadim-fonts.patch"))
        for url in urls:
            self.assertTrue(url.startswith("chrome://global/skin/sadim/fonts/"), url)
            name = url.rsplit("/", 1)[1]
            self.assertTrue((self.FONTS / name).is_file(), name)
            self.assertIn(f"skin/classic/global/sadim/fonts/{name} ", registered)

    def test_no_font_from_the_network(self):
        css = self.TOKENS.read_text(encoding="utf-8")
        self.assertNotRegex(css, r"url\(\"?https?:")
        self.assertNotIn("@import", css)

    def test_licences_travel_with_the_faces(self):
        for name in ("Sora-OFL.txt", "IBMPlexSansArabic-OFL.txt"):
            text = (self.FONTS / name).read_text(encoding="utf-8")
            self.assertIn("SIL OPEN FONT LICENSE", text.upper())

    def test_the_whole_chrome_takes_the_faces(self):
        css = self.TOKENS.read_text(encoding="utf-8")
        self.assertIn('--sadim-font: "Sora", "IBM Plex Sans Arabic", system-ui, sans-serif;', css)
        self.assertRegex(css, r":is\(menupopup, menulist, menubar, panel, tooltip, [^)]*\) \{\s*font-family: var\(--sadim-font\) !important;")

    def test_the_new_tab_may_load_them(self):
        # The new tab's CSP is default-src 'none': without font-src chrome: it draws the system font
        added = added_lines(REPO / "patches/0154-sadim-newtab-font-src.patch")
        csp = [line for line in added if "Content-Security-Policy" in line or "default-src" in line]
        self.assertEqual(len(csp), 6)
        for line in csp:
            self.assertIn("font-src chrome:;", line)
            self.assertNotRegex(line, r"font-src[^;]*https?:")

    def test_imports_come_first(self):
        # A browser drops an @import that follows a rule; browser.css imports the tab layouts
        for css_path in sorted((REPO / "theme").rglob("*.css")) + sorted((REPO / "tabs").rglob("*.css")):
            text = re.sub(r"/\*.*?\*/", "", css_path.read_text(encoding="utf-8"), flags=re.S)
            imports = [m.start() for m in re.finditer(r"@import\b", text)]
            if not imports:
                continue
            first_rule = re.search(r"[{]", text)
            self.assertTrue(first_rule is None or imports[-1] < first_rule.start(), css_path)


class FocusLine(unittest.TestCase):
    """A 1 px muted line on the address bar and the new tab's box: no ring, no glow (owner, 2026-12-11)."""

    def test_address_bar(self):
        css = (REPO / "theme/browser/themes/shared/sadim/browser.css").read_text(encoding="utf-8")
        self.assertIn("--urlbar-background-outline-focused: none;", css)
        self.assertRegex(css, r"#urlbar\[focused\]:not\(\[suppress-focus-border\]\) > \.urlbar-background \{\s*border-color: var\(--sadim-focus\);")

    def test_new_tab_box(self):
        for path in ("theme/toolkit/themes/shared/sadim/content.css", "homepage/lib/home.css"):
            css = (REPO / path).read_text(encoding="utf-8")
            self.assertIn("--content-search-handoff-ui-fakefocus-box-shadow-inner: transparent;", css, path)
            self.assertIn("--content-search-handoff-ui-fakefocus-box-shadow-outer: transparent;", css, path)


class GradientMark(unittest.TestCase):
    """The Sadim mark is the gradient mark alone, with no tile, everywhere (owner, 2026-12-12)."""

    def test_new_tab_mark_is_the_gradient_mark(self):
        css = (REPO / "theme/toolkit/themes/shared/sadim/content.css").read_text(encoding="utf-8")
        self.assertIn('background: url("chrome://global/skin/sadim/sadim-mark.svg")', css)
        self.assertIn('url("chrome://global/skin/sadim/sadim-mark-dark.svg")', css)
        self.assertNotIn("sadim-mark-white.svg", css)
        self.assertNotIn("mask:", css.split(".logo-and-wordmark .logo {", 1)[1].split("}", 1)[0])

    def test_tab_icon_is_the_auto_mark(self):
        added = "\n".join(added_lines(REPO / "patches/0153-sadim-newtab-tab-icon.patch"))
        self.assertNotIn("icon32.png", added)
        self.assertGreaterEqual(added.count("chrome://global/skin/sadim/sadim-mark-auto.svg"), 8)

    def test_in_app_mark_is_a_gradient_that_follows_the_scheme(self):
        mark = (REPO / "brand/sadim/sadim-mark-auto.svg").read_text(encoding="utf-8")
        self.assertIn("prefers-color-scheme: dark", mark)
        self.assertIn("linearGradient", mark)
        self.assertEqual((REPO / "branding/sadim/content/about-logo.svg").read_text(encoding="utf-8"), mark)
        apply = (REPO / "scripts/apply.sh").read_text(encoding="utf-8")
        self.assertIn('scripts/plain-mark.py" "$src"', apply)

    def test_no_tile_files_remain(self):
        for name in ("sadim-tile-small.svg", "sadim-tile-private.svg", "sadim-mark-plain.svg"):
            self.assertFalse((REPO / "brand/sadim" / name).exists(), name)

    def test_app_icon_has_an_alpha_channel(self):
        # PNG colour type 6 (RGBA): the mark sits on a transparent ground, not a tile.
        for name in ("default256.png", "default16.png", "PrivateBrowsing_150.png"):
            data = (REPO / "branding/sadim" / name).read_bytes()
            self.assertEqual(data[25], 6, name)


def token(name):
    """A token's light and dark values from tokens.css, as (r, g, b) tuples."""
    css = (REPO / "theme/toolkit/themes/shared/sadim/tokens.css").read_text(encoding="utf-8")
    found = re.search(rf"{name}: light-dark\((#[0-9a-f]{{6}}), (#[0-9a-f]{{6}})\);", css)
    if not found:
        raise AssertionError(f"{name} is not a light-dark() pair of hex colours")
    return tuple(tuple(int(c[i : i + 2], 16) for i in (1, 3, 5)) for c in found.groups())


def contrast(a, b):
    def luminance(rgb):
        lin = [v / 255 / 12.92 if v / 255 <= 0.04045 else ((v / 255 + 0.055) / 1.055) ** 2.4 for v in rgb]
        return 0.2126 * lin[0] + 0.7152 * lin[1] + 0.0722 * lin[2]

    hi, lo = sorted((luminance(a), luminance(b)), reverse=True)
    return (hi + 0.05) / (lo + 0.05)


def mix(a, b, share):
    return tuple(round(x * share + y * (1 - share)) for x, y in zip(a, b))


class Critique(unittest.TestCase):
    """The owner's critique of 2026-12-11, rows I17 to I25 of docs/design/IDENTITY.md."""

    def test_control_line_and_placeholder(self):
        css = (REPO / "theme/browser/themes/shared/sadim/browser.css").read_text(encoding="utf-8")
        self.assertIn("--sadim-control-line: color-mix(in srgb, var(--sadim-line-strong) 90%, var(--sadim-raised));", css)
        self.assertIn("--urlbar-background-border-breakout: 1px solid var(--sadim-control-line);", css)
        # The line now rounds only the open address list, which sits on the deck over the raised list (round 2)
        line = [mix(s, r, 0.9) for s, r in zip(token("--sadim-line-strong"), token("--sadim-raised"))]
        for scheme, (edge, deck, raised) in enumerate(zip(line, token("--sadim-deck"), token("--sadim-raised"))):
            self.assertGreaterEqual(contrast(edge, deck), 3, scheme)
            self.assertGreaterEqual(contrast(edge, raised), 3, scheme)

    def test_settings_selection_has_a_3_to_1_edge(self):
        css = (REPO / "theme/toolkit/themes/shared/sadim/content.css").read_text(encoding="utf-8")
        self.assertIn("--page-nav-button-indicator-width: 0px;", css)
        self.assertIn("--page-nav-button-border-color-selected: var(--sadim-line-strong);", css)
        added = added_lines(REPO / "patches/0156-sadim-page-nav-selected-edge.patch")
        self.assertIn(
            "    box-shadow: inset 0 0 0 1px var(--page-nav-button-border-color-selected, transparent);", added
        )
        for scheme, (edge, page) in enumerate(zip(token("--sadim-line-strong"), token("--sadim-page"))):
            self.assertGreaterEqual(contrast(edge, page), 3, scheme)

    def test_token_reader_refuses_a_missing_token(self):
        with self.assertRaises(AssertionError):
            token("--sadim-no-such-token")

    def test_ai_controls_pane_hidden(self):
        prefs = (REPO / "settings/prefs.js").read_text(encoding="utf-8")
        self.assertIn('pref("browser.preferences.aiControls", false);', prefs)

    def test_one_wasl_entry_with_the_wasl_mark(self):
        # Round 2: the chatbot entry and its icon patch are gone; the Wasl panel's button is the Wasl mark, at 20 px.
        self.assertFalse((REPO / "patches/0003-wasl-provider.patch").exists())
        manifest = (REPO / "extensions/wasl/extension/manifest.json").read_text(encoding="utf-8")
        self.assertRegex(manifest, r'"default_icon": "icons/wasl-16\.svg"')
        patch = (REPO / "patches/0155-sadim-sidebar-wasl-icon.patch").read_text(encoding="utf-8")
        self.assertIn('moz-button[view="wasl_sadim-sidebar-action"]', patch)
        self.assertIn("--icon-size: 20px;", patch)

    def test_arabic_tab_hint(self):
        ftl = (REPO / "l10n/ar/browser/browser/browser.ftl").read_text(encoding="utf-8")
        self.assertIn("press-tab-label = اضغط على مفتاح Tab لتحديد:", ftl)


class NebulaHeader(unittest.TestCase):
    """Round 2 (owner, 2026-12-12): no outline on the chosen tab, joined to the toolbar in the deck's tone."""

    def test_tab_has_no_outline(self):
        css = (REPO / "theme/browser/themes/shared/sadim/browser.css").read_text(encoding="utf-8")
        self.assertIn("--tab-selected-outline-color: transparent;", css)
        self.assertIn("--tab-background-color-selected: var(--sadim-deck);", css)
        self.assertNotRegex(css, r"outline: 1px solid var\(--tab-selected-outline-color\)")

    def test_tones_step_apart(self):
        for frame, deck, text in zip(token("--sadim-frame"), token("--sadim-deck"), token("--sadim-text")):
            self.assertGreater(contrast(frame, deck), 1.1)
            self.assertGreaterEqual(contrast(text, frame), 4.5)
            self.assertGreaterEqual(contrast(text, deck), 4.5)

    def test_menu_button_is_the_mark(self):
        css = (REPO / "theme/browser/themes/shared/sadim/browser.css").read_text(encoding="utf-8")
        self.assertRegex(css, r"#PanelUI-menu-button \.toolbarbutton-icon \{\s*list-style-image: url\(\"chrome://global/skin/sadim/sadim-mark-auto\.svg\"\)")


def hexes(text):
    return [tuple(int(h[i : i + 2], 16) for i in (0, 2, 4)) for h in text]


def pref_colour(name):
    prefs = (REPO / "settings/prefs.js").read_text(encoding="utf-8")
    found = re.search(rf'^pref\("{re.escape(name)}", "#([0-9a-f]{{6}})"\);$', prefs, re.M)
    if not found:
        raise AssertionError(f"{name} is not a hex colour pref")
    return hexes([found.group(1)])[0]


class FormControls(unittest.TestCase):
    """Round 3 (owner, 2026-12-13; docs/design/REDESIGN.md section 9): text 4.5:1, controls and borders 3:1."""

    def palette(self, which):
        added = "\n".join(added_lines(REPO / "patches/0190-sadim-form-controls.patch"))
        block = re.search(rf"static constexpr SadimPalette {which}\{{(.*?)\}};", added, re.S).group(1)
        names = ["face", "face_hover", "face_active", "face_disabled", "field", "field_disabled", "border",
                 "border_hover", "border_active", "border_disabled", "track", "focus", "halo", "good", "average", "bad"]
        values = re.findall(r"0x[0-9a-f]{2}([0-9a-f]{6})", block)
        self.assertEqual(len(values), len(names), which)
        return dict(zip(names, hexes(values)))

    def test_controls_and_borders(self):
        for which, page, text in (("sSadimLight", (255, 255, 255), (20, 21, 27)), ("sSadimDark", (24, 25, 28), (236, 236, 238))):
            p = self.palette(which)
            for ground in ("face", "face_hover", "face_active", "field"):
                self.assertGreaterEqual(contrast(text, p[ground]), 4.5, (which, ground))
            for ground in ("face", "field"):
                self.assertGreaterEqual(contrast(p["border"], p[ground]), 3, (which, ground))
            self.assertGreaterEqual(contrast(p["border"], page), 3, which)
            self.assertGreaterEqual(contrast(p["focus"], page), 3, which)
            self.assertGreaterEqual(contrast(p["focus"], p["halo"]), 3, which)
            for state in ("good", "average", "bad"):
                self.assertGreaterEqual(contrast(p[state], p["track"]), 3, (which, state))

    def test_accent_and_scrollbars(self):
        for scheme, page in (("", (255, 255, 255)), (".dark", (24, 25, 28))):
            accent = pref_colour("ui.accentcolor" + scheme)
            self.assertGreaterEqual(contrast(pref_colour("ui.accentcolortext" + scheme), accent), 4.5, scheme)
            self.assertGreaterEqual(contrast(accent, page), 3, scheme)
            track = pref_colour("ui.themedScrollbar" + scheme)
            for state in ("", "Hover", "Active"):
                thumb = pref_colour(f"ui.themedScrollbarThumb{state}{scheme}")
                self.assertGreaterEqual(contrast(thumb, track), 3, (scheme, state))
            row = pref_colour("ui.-moz-cellhighlight" + scheme)
            self.assertGreaterEqual(contrast(pref_colour("ui.-moz_cellhighlighttext" + scheme), row), 4.5, scheme)
        self.assertEqual(pref_colour("ui.accentcolor"), token("--sadim-accent")[0])
        self.assertEqual(pref_colour("ui.accentcolor.dark"), token("--sadim-accent")[1])

    def test_devtools_code_colours(self):
        css = (REPO / "theme/devtools/client/themes/sadim/devtools.css").read_text(encoding="utf-8")
        for name in ("--theme-highlight-blue", "--theme-highlight-purple", "--theme-highlight-bluegrey"):
            light, dark = hexes(re.search(rf"{name}: light-dark\(#([0-9a-f]{{6}}), #([0-9a-f]{{6}})\);", css).groups())
            self.assertGreaterEqual(contrast(light, token("--sadim-page")[0]), 4.5, name)
            self.assertGreaterEqual(contrast(dark, token("--sadim-page")[1]), 4.5, name)
        # Forced colours keep DevTools' own values
        self.assertIn(":root:not([forced-colors-active])", css)


if __name__ == "__main__":
    unittest.main()
