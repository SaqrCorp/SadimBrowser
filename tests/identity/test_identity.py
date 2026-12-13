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


def pair(path, name):
    """A light-dark() pair from a sheet; var(--sadim-x) on either side reads that token from tokens.css."""
    css = (REPO / path).read_text(encoding="utf-8")
    found = re.search(rf"{name}: light-dark\(([^,]+), ([^)]+\)?)\);", css)
    if not found:
        raise AssertionError(f"{name} is not a light-dark() pair in {path}")
    out = []
    for scheme, value in enumerate(found.groups()):
        ref = re.fullmatch(r"var\((--sadim-[a-z-]+)\)", value.strip())
        out.append(token(ref.group(1))[scheme] if ref else tuple(int(value[i : i + 2], 16) for i in (1, 3, 5)))
    return tuple(out)


class SettingsPages(unittest.TestCase):
    """Round 3 (owner, 2026-12-12): Settings and the built-in pages in Sadim's own shapes (patches/0185)."""

    SETTINGS = "theme/browser/themes/shared/sadim/settings.css"
    PAGES = "theme/toolkit/themes/shared/sadim/pages.css"

    def test_text_reads_on_every_tone(self):
        for name in ("canvas", "card", "row", "row-hover"):
            ground = pair(self.SETTINGS, f"--sadim-settings-{name}")
            for scheme, back in enumerate(ground):
                for ink in ("--sadim-text", "--sadim-text-muted"):
                    self.assertGreaterEqual(contrast(token(ink)[scheme], back), 4.5, (name, ink, scheme))

    def test_tones_step_apart(self):
        canvas, card, row = (pair(self.SETTINGS, f"--sadim-settings-{n}") for n in ("canvas", "card", "row"))
        for scheme in (0, 1):
            self.assertGreater(contrast(canvas[scheme], card[scheme]), 1.05, scheme)
            self.assertGreater(contrast(card[scheme], row[scheme]), 1.03, scheme)

    def test_chosen_section_is_a_solid_pill(self):
        css = (REPO / self.SETTINGS).read_text(encoding="utf-8")
        self.assertIn("--page-nav-button-background-color-selected: var(--sadim-accent);", css)
        canvas = pair(self.SETTINGS, "--sadim-settings-canvas")
        for scheme, (accent, ink) in enumerate(zip(token("--sadim-accent"), token("--sadim-on-accent"))):
            self.assertGreaterEqual(contrast(ink, accent), 4.5, scheme)
            self.assertGreaterEqual(contrast(accent, canvas[scheme]), 3, scheme)

    def test_pages_share_the_settings_tones(self):
        for name in ("canvas", "card", "row", "row-hover", "hairline"):
            self.assertEqual(pair(self.PAGES, f"--sadim-pages-{name}"), pair(self.SETTINGS, f"--sadim-settings-{name}"))

    def test_primary_buttons_are_steel(self):
        # Owner, 2026-12-13: primary buttons are steel everywhere, on these pages as in PR #42's
        tokens = (REPO / "theme/toolkit/themes/shared/sadim/tokens.css").read_text(encoding="utf-8")
        self.assertIn("--button-background-color-primary: var(--sadim-primary);", tokens)
        self.assertIn("--button-text-color-primary: var(--sadim-on-primary);", tokens)
        self.assertEqual(token("--sadim-primary")[0], (0x3A, 0x5A, 0x7A))
        for fill in ("--sadim-primary", "--sadim-primary-hover", "--sadim-primary-active"):
            for scheme, (fg, bg) in enumerate(zip(token("--sadim-on-primary"), token(fill))):
                self.assertGreaterEqual(contrast(fg, bg), 4.5, (fill, scheme))
        for scheme, ground in enumerate(pair(self.PAGES, "--sadim-pages-card")):
            self.assertGreaterEqual(contrast(token("--sadim-primary")[scheme], ground), 3, scheme)

    def test_sheets_are_linked_by_the_patch(self):
        added = "\n".join(added_lines(REPO / "patches/0185-sadim-settings-pages.patch"))
        self.assertIn("chrome://browser/skin/sadim/settings.css", added)
        self.assertIn("pages.css", added)
        self.assertIn('id="category-sadim-shield"', added)


if __name__ == "__main__":
    unittest.main()
