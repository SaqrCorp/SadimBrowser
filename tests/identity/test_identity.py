# This Source Code Form is subject to the terms of the Mozilla Public
# License, v. 2.0. If a copy of the MPL was not distributed with this
# file, You can obtain one at http://mozilla.org/MPL/2.0/.
"""Static checks for Sadim's identity (internal identity notes).

No Saqr Tech colour in the product (internal no-saqr-colours decision), the
faces bundled and loaded from chrome:// only, the 2 px focus line, and the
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

# SShield keeps its own mark (owner, 2026-12-12): the address bar's SShield
# button and the site panel's SShield section show SShield's gold mark, copied
# unchanged from SaqrCorp/SShield-Extended brand/sshield-icon.svg at 5ece7f2
# (SShield's TRADEMARK.md: its logo files are used as they are). Like Wasl's,
# it is another Saqr Tech product's own look, not Sadim's.
SSHIELD = ["components/sadimshield/content/sshield-icon.svg"]
SSHIELD_MARK_SHA256 = "332571859373de0d88ab89dac376042b8a2706fc916f2b9316582088c47c37b7"
SSHIELD_GOLD = (0xE5, 0xB9, 0x43)

TEXT = {".css", ".svg", ".mjs", ".js", ".json", ".py", ".sh", ".xml", ".nsi", ".ftl", ".html", ".patch", ".mn", ".inc"}


def shipped_files():
    for entry in SHIPPED:
        path = REPO / entry
        files = [path] if path.is_file() else sorted(p for p in path.rglob("*") if p.is_file())
        for f in files:
            rel = f.relative_to(REPO).as_posix()
            if f.suffix in TEXT and rel not in WASL + SSHIELD and "/tests/" not in f"/{rel}":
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

    def test_menus_open_in_150ms_and_close_at_once(self):
        # Owner, 2026-12-17 ("Yes, animate menus"): 150 ms and 4 px on open, nothing on close, instant under reduced
        # motion (internal design-system notes section 5.3).
        tokens = (REPO / "theme/toolkit/themes/shared/sadim/tokens.css").read_text(encoding="utf-8")
        self.assertIn("--sadim-dur-menu: 150ms;", tokens)
        self.assertRegex(tokens, r"prefers-reduced-motion: reduce\)\s*\{\s*:root\s*\{\s*--sadim-dur-menu: 0ms;")
        self.assertRegex(tokens, r'&\[animate="open"\]\s*\{\s*transition-duration: var\(--sadim-dur-menu\);')
        self.assertRegex(tokens, r'&\[animate="cancel"\]\s*\{\s*transition-duration: 0ms;')
        self.assertIn("translateY(-4px)", tokens)
        self.assertNotIn("70px", tokens)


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

    def test_plex_is_whole_not_subset(self):
        # The owner wants Plex whole, not subset: the Arabic page went from 130 KB
        # to 270 KB and he accepted that cost out loud. A subset name - an infix
        # like "-arabic-" before the weight - is the design he rejected, so it
        # fails here on the reason rather than as a missing file later (#192
        # named three that were never committed, and dev2 went red on the
        # existence check instead of on the decision).
        css = self.TOKENS.read_text(encoding="utf-8")
        names = [u.rsplit("/", 1)[1] for u in re.findall(r'src: url\("([^"]+)"\)', css)]
        plex = [n for n in names if n.startswith("ibm-plex")]
        self.assertTrue(plex, "no Plex face in tokens.css")
        for name in plex:
            self.assertRegex(name, r"^ibm-plex-sans-arabic-(400|500|600)\.woff2$",
                             f"{name}: Plex is whole, not subset (owner's instruction)")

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
    """A steel line, no ring and no glow: 1 px on the address bar (owner, 2026-12-16, the soft fields), 2 px on the new
    tab's box."""

    def test_address_bar(self):
        css = (REPO / "theme/browser/themes/shared/sadim/browser.css").read_text(encoding="utf-8")
        self.assertIn("--urlbar-background-outline-focused: none;", css)
        self.assertRegex(css, r"#urlbar\[focused\]:not\(\[suppress-focus-border\]\) > \.urlbar-background \{\s*border-color: var\(--sadim-focus\);")

    def test_new_tab_box(self):
        # The new tab hides its search box (homepage/lib/home.css, Rooms 2026-12-19); content.css styles the one in a
        # private window, and the new tab's should it ever show
        css = (REPO / "theme/toolkit/themes/shared/sadim/content.css").read_text(encoding="utf-8")
        self.assertIn("--content-search-handoff-ui-fakefocus-box-shadow-inner: transparent;", css)
        self.assertIn("--content-search-handoff-ui-fakefocus-box-shadow-outer: transparent;", css)
        # Focused, the box's line is 2 px, on the new tab and in a private window
        self.assertEqual(len(re.findall(r"content-search-handoff-ui\[fakefocus\] \{\s*--content-search-handoff-ui-border-width: 2px;", css)), 2)

    def test_new_tab_focus_follows_the_theme(self):
        # One steel focus colour: a theme from Settings, Appearance sets --sadim-focus, and the new tab's focus takes it
        css = (REPO / "theme/toolkit/themes/shared/sadim/content.css").read_text(encoding="utf-8")
        for prop in ("--newtab-button-focus-border", "--content-search-handoff-ui-fakefocus-border-color"):
            self.assertRegex(css, rf"{prop}: var\(--sadim-focus, light-dark\(#3a5a7a, #899caf\)\);", prop)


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


def arabic_scale():
    """IBM Plex Sans Arabic's size-adjust in tokens.css, as a factor: the same on all three faces."""
    tokens = (REPO / "theme/toolkit/themes/shared/sadim/tokens.css").read_text(encoding="utf-8")
    found = set(re.findall(r'font-family: "IBM Plex Sans Arabic";[^}]*size-adjust: (\d+)%;', tokens))
    if len(found) != 1:
        raise AssertionError(f"IBM Plex Sans Arabic has no single size-adjust: {found}")
    return int(found.pop()) / 100


def mix(a, b, share):
    return tuple(round(x * share + y * (1 - share)) for x, y in zip(a, b))


class Critique(unittest.TestCase):
    """The owner's critique of 2026-12-11, rows I17 to I25 of internal identity notes."""

    def test_no_strong_lines_on_what_highlights(self):
        # No strong border on anything that highlights, text fields included (owner, 2026-12-16): the address field
        # and text fields are soft fills with no line at rest, and the steel focus line shows only while focused; the
        # 3:1 line stays on checkboxes and toggles, where it is the control's shape. The field at rest is an island of
        # the room (Rooms, 2026-12-19).
        css = (REPO / "theme/browser/themes/shared/sadim/browser.css").read_text(encoding="utf-8")
        self.assertIn("--urlbar-background-border: 1px solid transparent;", css)
        self.assertIn("--urlbar-background-background-color: var(--sadim-room-island);", css)
        self.assertIn("--urlbar-background-border-breakout: 1px solid var(--sadim-line);", css)
        self.assertIn("--tab-selected-outline-color: transparent;", css)
        self.assertRegex(css, r"#urlbar\[focused\][^{]*\{\s*border-color: var\(--sadim-focus\);")
        tokens = (REPO / "theme/toolkit/themes/shared/sadim/tokens.css").read_text(encoding="utf-8")
        for name in ("--checkbox-border-color", "--toggle-border-color"):
            self.assertIn(f"{name}: var(--sadim-line-strong);", tokens)
        for name in ("--input-border-color", "--input-text-border-color"):
            self.assertIn(f"{name}: transparent;", tokens)
        self.assertIn("--input-text-background-color: var(--sadim-muted);", tokens)
        for name in ("--border-color", "--border-color-interactive"):
            self.assertIn(f"{name}: var(--sadim-line);", tokens)
        self.assertEqual(tokens.count("var(--sadim-line-strong)"), 2)
        for scheme, (edge, page) in enumerate(zip(token("--sadim-line-strong"), token("--sadim-page"))):
            self.assertGreaterEqual(contrast(edge, page), 3, scheme)
        # The new tab's and the private window's search boxes rest with no line
        content = (REPO / "theme/toolkit/themes/shared/sadim/content.css").read_text(encoding="utf-8")
        self.assertNotRegex(content, r"unfocused-border-color: (?!transparent)")

    def test_settings_selection_has_a_soft_edge(self):
        # The chosen section: Sadim's fill inside the soft line, no strong border (owner, 2026-12-16); Firefox's accent
        # text and semibold weight still tell it apart.
        css = (REPO / "theme/toolkit/themes/shared/sadim/content.css").read_text(encoding="utf-8")
        self.assertIn("--page-nav-button-indicator-width: 0px;", css)
        self.assertIn("--page-nav-button-border-color-selected: var(--sadim-line);", css)
        added = added_lines(REPO / "patches/0156-sadim-page-nav-selected-edge.patch")
        self.assertIn(
            "    box-shadow: inset 0 0 0 1px var(--page-nav-button-border-color-selected, transparent);", added
        )

    def test_token_reader_refuses_a_missing_token(self):
        with self.assertRaises(AssertionError):
            token("--sadim-no-such-token")

    def test_ai_controls_pane_hidden(self):
        prefs = (REPO / "settings/prefs.js").read_text(encoding="utf-8")
        self.assertIn('pref("browser.preferences.aiControls", false);', prefs)

    def test_one_wasl_entry_with_the_wasl_mark(self):
        # Round 2: the chatbot entry and its icon patch are gone. Round 3 (2026-12-21): the sidebar's Wasl button went
        # with the sidebar, so the 20 px shadow-root rule (patches/0155) is gone too. Round 4 (2026-12-30): the toolbar
        # button is Sadim's own widget (features/SadimWaslPanel.sys.mjs, initButton), so the add-on carries no action
        # and no command, and the one mark it still ships is the add-on's own icon. The guard follows the entry rather
        # than the file it used to live in, so a later change that puts a second Wasl entry back still fails here.
        self.assertFalse((REPO / "patches/0003-wasl-provider.patch").exists())
        manifest = (REPO / "extensions/wasl/extension/manifest.json").read_text(encoding="utf-8")
        self.assertRegex(manifest, r'"icons": \{\s*"48": "icons/wasl\.svg"')
        self.assertNotIn('"browser_action"', manifest)
        self.assertNotIn('"commands"', manifest)
        self.assertFalse((REPO / "patches/0155-sadim-sidebar-wasl-icon.patch").exists())
        # 2026-12-30: the entry is Sadim's own widget now, so the mark is drawn by the toolbar's stylesheet (tabs.css)
        # rather than over an add-on's button, and the rule that dressed that button left browser.css with it.
        css = (REPO / "tabs/tabs.css").read_text(encoding="utf-8")
        self.assertRegex(
            css,
            r'#sadim-wasl-button \{\s*list-style-image: url\("chrome://browser/skin/sadim/wasl\.svg"\);',
        )
        self.assertNotIn("#wasl-button {", (REPO / "theme/browser/themes/shared/sadim/browser.css").read_text(encoding="utf-8"))
        for path in sorted(REPO.glob("patches/*.patch")):
            text = path.read_text(encoding="utf-8")
            self.assertNotIn('view="wasl_sadim-sidebar-action"]', text, f"{path.name} still dresses a sidebar Wasl button")

    def test_wasl_mark_in_sadims_colours(self):
        # Owner, 2026-12-13: the Wasl mark follows Sadim's icon colours, never Wasl's gold. Recoloured, never redrawn:
        # the bubble and eyes keep Wasl's geometry in every copy.
        icons = REPO / "extensions/wasl/extension/icons"
        full = (icons / "wasl.svg").read_text(encoding="utf-8")
        small = (REPO / "theme/browser/themes/shared/sadim/wasl.svg").read_text(encoding="utf-8")
        self.assertEqual((icons / "wasl-16.svg").read_text(encoding="utf-8"), small)
        gold = re.compile(r"daa842|b38327|c99636|c0902f|8a6420", re.IGNORECASE)
        for name, svg in (("wasl.svg", full), ("theme wasl.svg", small)):
            self.assertIsNone(gold.search(svg), name)
        self.assertIn('fill="context-fill"', small)
        self.assertIn(".line { fill: none; stroke: #3a5a7a; stroke-width: 6.4; }", full)
        self.assertIn(".eye { fill: #6c4f98; }", full)
        self.assertIn(".line { stroke: #899caf; } .eye { fill: #a795c1; }", full)
        shape = re.compile(r'(d="M13\.115 1A[^"]+"|<rect[^>]*x="(?:32\.1|67\.8)"[^>]*rx="2\.2")')
        strip = lambda svg: [re.sub(r'\s(class|fill|stroke[-a-z]*)="[^"]*"', "", m) for m in shape.findall(svg)]
        self.assertEqual(strip(full), strip(small))
        self.assertEqual(len(strip(full)), 4)
        # Steel and violet as graphics: 3:1 on the page in both schemes.
        page = token("--sadim-page")
        for scheme, (line, eye) in enumerate((("3a5a7a", "6c4f98"), ("899caf", "a795c1"))):
            for colour in (line, eye):
                rgb = tuple(int(colour[i : i + 2], 16) for i in (0, 2, 4))
                self.assertGreaterEqual(contrast(rgb, page[scheme]), 3, (colour, scheme))

    def test_arabic_tab_hint(self):
        ftl = (REPO / "l10n/ar/browser/browser/browser.ftl").read_text(encoding="utf-8")
        self.assertIn("press-tab-label = اضغط على مفتاح Tab لتحديد:", ftl)

    def test_arabic_line_height_fits_the_drawn_size(self):
        # Plex Arabic is drawn at its size-adjust (tokens.css); the line must be 1.6 to 1.8 of that size.
        scale = arabic_scale()
        css = (REPO / "theme/toolkit/themes/shared/sadim/content.css").read_text(encoding="utf-8")
        m = re.search(r":root:dir\(rtl\) body \{\s*line-height: ([0-9.]+);", css)
        self.assertIsNotNone(m, "content.css sets no right-to-left line height")
        self.assertTrue(1.6 <= float(m.group(1)) / scale <= 1.8, m.group(1))

    def test_no_dash_between_a_result_and_its_action(self):
        css = (REPO / "theme/browser/themes/shared/sadim/features.css").read_text(encoding="utf-8")
        self.assertRegex(css, r'\.urlbarView-title-separator::before \{\s*content: "\\00B7";')


class NewTabSearch(unittest.TestCase):
    """Owner, 2026-12-20: "where is the main search, apart from the address bar" - and when three things were
    offered, "not three, one thing: the search bar". One field, the page's own, centred above the shortcuts, working
    without the address bar. The address field on a new tab is not it, and Firefox's box on that page is hidden."""

    CSS = "homepage/lib/home.css"
    MODULE = "homepage/lib/SadimHome.mjs"

    def test_one_centred_field_of_its_own(self):
        css = (REPO / self.CSS).read_text(encoding="utf-8")
        box = css[css.index(".sadim-search {") :]
        box = box[: box.index("}")]
        self.assertIn("margin: 0 auto", box, "centred")
        self.assertIn("inline-size: min(", box, "a field with a width, not a stretch to the window")
        module = (REPO / self.MODULE).read_text(encoding="utf-8")
        self.assertIn('class: "sadim-search-input"', module)
        self.assertIn('type: "search"', module)
        # It searches: the form hands the query to searchQuery and opens the result, rather than moving the text
        # into the address field for the person to press Enter again.
        self.assertIn("searchQuery(searchInput.value)", module)

    def test_firefoxs_own_box_on_that_page_is_hidden(self):
        # Firefox's box on the new tab is a button that hands the query to the address field, and its mark is a second
        # logo beside the sheet's: both hidden from the first paint, so the page has one search and one mark.
        css = (REPO / self.CSS).read_text(encoding="utf-8")
        block = css[css.index("body.activity-stream #root :is(.search-wrapper, .logo-and-wordmark-wrapper)") :]
        self.assertIn("display: none", block[: block.index("}")])


class SteelPrimary(unittest.TestCase):
    """Primary buttons are steel everywhere Sadim styles one (owner, 2026-12-13); the Wasl panel keeps Wasl's."""

    SHEETS = (
        "theme/toolkit/themes/shared/sadim/tokens.css",
        "theme/toolkit/themes/shared/sadim/content.css",
        "theme/browser/themes/shared/sadim/notifications.css",
        "branding/sadim/content/aboutDialog.css",
    )

    def test_steel_and_its_words(self):
        light, dark = token("--sadim-primary")
        self.assertEqual(light, (0x3A, 0x5A, 0x7A))
        for fill in ("--sadim-primary", "--sadim-primary-hover", "--sadim-primary-active"):
            for scheme, (fg, bg) in enumerate(zip(token("--sadim-on-primary"), token(fill))):
                self.assertGreaterEqual(contrast(fg, bg), 4.5, f"{fill}, scheme {scheme}")

    def test_every_primary_fill_is_steel(self):
        fill = re.compile(r"--button-(?:background|text)-color-primary(?:-hover|-active)?:\s*var\((--[\w-]+)\)")
        for sheet in self.SHEETS:
            css = (REPO / sheet).read_text(encoding="utf-8")
            for name in fill.findall(css):
                self.assertIn(name, ("--sadim-primary", "--sadim-primary-hover", "--sadim-primary-active",
                                     "--sadim-on-primary", "--button-text-color-primary"), sheet)

class NebulaHeader(unittest.TestCase):
    """No outline on the chosen tab (owner, 2026-12-12); it is a raised fill (owner, 2026-12-16), the one light shape
    on the room (Rooms, 2026-12-19)."""

    def test_tab_has_no_outline(self):
        css = (REPO / "theme/browser/themes/shared/sadim/browser.css").read_text(encoding="utf-8")
        self.assertIn("--tab-selected-outline-color: transparent;", css)
        self.assertIn("--tab-background-color-selected: var(--sadim-room-selected);", css)
        self.assertNotRegex(css, r"outline: 1px solid var\(--tab-selected-outline-color\)")

    def test_tones_step_apart(self):
        for frame, deck, text in zip(token("--sadim-frame"), token("--sadim-deck"), token("--sadim-text")):
            self.assertGreater(contrast(frame, deck), 1.1)
            self.assertGreaterEqual(contrast(text, frame), 4.5)
            self.assertGreaterEqual(contrast(text, deck), 4.5)

    def test_menu_button_is_three_lines(self):
        # SadimBrowser #130's answer to the owner's report of 2026-12-18, "why sadim menu is just sadim logo?". The
        # button keeps Firefox's menu.svg, which scripts/sync-icons.mjs replaces with Saqr Icons' menu, and no rule
        # swaps in the mark. With a dot on it, the top line's end is masked on the side the dot sits.
        css = (REPO / "theme/browser/themes/shared/sadim/browser.css").read_text(encoding="utf-8")
        self.assertNotRegex(css, r"#PanelUI-menu-button[^{]*\{[^}]*list-style-image")
        icons = (REPO / "scripts/sync-icons.mjs").read_text(encoding="utf-8")
        for name in ("menu.svg", "menu-badged.svg"):
            self.assertIn(f"'browser/themes/shared/icons/{name}': 'menu',", icons)
        self.assertIn("mask: linear-gradient(#000, #000) right top / 8px 6px no-repeat exclude, linear-gradient(#000, #000);", css)
        self.assertIn("&:-moz-locale-dir(rtl) {\n    mask-position: left top, 0 0;", css)


class SShieldMark(unittest.TestCase):
    """SShield's mark is SShield's file, unchanged, and its gold stays in that file."""

    def test_mark_is_sshields_file_unchanged(self):
        import hashlib

        data = (REPO / SSHIELD[0]).read_bytes()
        self.assertEqual(hashlib.sha256(data).hexdigest(), SSHIELD_MARK_SHA256)

    def test_gold_only_in_the_mark(self):
        hits = [rel for rel, f in shipped_files() if re.search(r"e5b943", f.read_text(encoding="utf-8", errors="replace"), re.I)]
        self.assertEqual(hits, [])

    def test_mark_reads_on_light(self):
        # In light the mark sits on an ink disc (--sadim-text): the gold alone is under 3:1 on the light field.
        light_text, dark_text = token("--sadim-text")
        light_frame, dark_frame = token("--sadim-frame")
        self.assertLess(contrast(SSHIELD_GOLD, light_frame), 3)
        self.assertGreaterEqual(contrast(SSHIELD_GOLD, light_text), 3)
        self.assertGreaterEqual(contrast(light_text, light_frame), 3)
        self.assertGreaterEqual(contrast(SSHIELD_GOLD, dark_frame), 3)
        for rel in ("theme/browser/themes/shared/sadim/urlbar.css", "components/sadimshield/content/panel.css"):
            css = (REPO / rel).read_text(encoding="utf-8")
            self.assertIn("background-color: light-dark(var(--sadim-text), transparent);", css, rel)


def pair(path, name):
    """A light-dark() pair from a sheet; var(--sadim-x) on either side, or as the whole value, reads that token from
    tokens.css."""
    css = (REPO / path).read_text(encoding="utf-8")
    whole = re.search(rf"{name}: var\((--sadim-[a-z-]+)\);", css)
    if whole:
        return token(whole.group(1))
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

    def test_the_rail_scrolls_beside_its_rows_not_over_them(self):
        """Owner, 2026-12-20: the rail's scrollbar covered its own nav buttons. The bar is invisible until the pointer
        is over the rail, and the colour is the whole of what this rule can do: #categories is moz-page-nav and the
        box that scrolls is the nav inside its shadow root, which already reserves the gutter and draws a thin bar.
        scrollbar-gutter and scrollbar-width do not inherit, so declaring them here changed nothing - measured in a
        build (2026-12-21). Asserting them was the guard holding a rule that was not doing the work."""
        css = (REPO / self.SETTINGS).read_text(encoding="utf-8")
        rail = css[css.index("#categories {") :]
        rail = rail[: rail.index("}")]
        self.assertNotIn("scrollbar-gutter:", rail)
        self.assertNotIn("scrollbar-width:", rail)
        self.assertIn("scrollbar-color: transparent transparent;", rail)
        self.assertIn("padding-block: 8px;", rail)
        hover = css[css.index("#categories:is(:hover, :focus-within)") :]
        self.assertIn("scrollbar-color:", hover[: hover.index("}")])

    def test_tones_step_apart(self):
        canvas, card, row = (pair(self.SETTINGS, f"--sadim-settings-{n}") for n in ("canvas", "card", "row"))
        for scheme in (0, 1):
            self.assertGreater(contrast(canvas[scheme], card[scheme]), 1.05, scheme)
            self.assertGreater(contrast(card[scheme], row[scheme]), 1.03, scheme)

    def test_chosen_section_is_a_solid_row(self):
        css = (REPO / self.SETTINGS).read_text(encoding="utf-8")
        self.assertIn("--page-nav-button-background-color-selected: var(--sadim-accent);", css)
        # Firefox's radius, not a pill
        self.assertNotIn("--page-nav-button-border-radius", css)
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


def hexes(text):
    return [tuple(int(h[i : i + 2], 16) for i in (0, 2, 4)) for h in text]


def pref_colour(name):
    prefs = (REPO / "settings/prefs.js").read_text(encoding="utf-8")
    found = re.search(rf'^pref\("{re.escape(name)}", "#([0-9a-f]{{6}})"\);$', prefs, re.M)
    if not found:
        raise AssertionError(f"{name} is not a hex colour pref")
    return hexes([found.group(1)])[0]


class FormControls(unittest.TestCase):
    """Round 3 (owner, 2026-12-13; internal redesign notes section 16): text 4.5:1, controls and borders 3:1."""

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
class TorWindowPage(unittest.TestCase):
    """Round 4 (2026-12-13): about:sadim-tor and the Tor window's panel, internal redesign notes section 18."""

    CSS = REPO / "components/tor/content/aboutSadimTor.css"
    PANEL = REPO / "components/tor/content/tor-window.css"

    def tor(self, name, path=CSS):
        css = path.read_text(encoding="utf-8")
        found = re.search(rf"--tor-{name}: light-dark\((#[0-9a-f]{{6}}), (#[0-9a-f]{{6}})\);", css)
        self.assertIsNotNone(found, name)
        return tuple(tuple(int(c[i : i + 2], 16) for i in (1, 3, 5)) for c in found.groups())

    def test_text_reads_at_4_5_to_1(self):
        for text in ("text", "muted"):
            for surface in ("canvas", "card", "row"):
                for scheme, (fg, bg) in enumerate(zip(self.tor(text), self.tor(surface))):
                    self.assertGreaterEqual(contrast(fg, bg), 4.5, (text, surface, scheme))

    def test_marks_and_progress_at_3_to_1(self):
        for mark in ("steel", "success"):
            for scheme, (fg, bg) in enumerate(zip(self.tor(mark), self.tor("row"))):
                self.assertGreaterEqual(contrast(fg, bg), 3, (mark, scheme))
        for scheme, (fill, track) in enumerate(zip(self.tor("violet"), self.tor("track"))):
            self.assertGreaterEqual(contrast(fill, track), 3, scheme)

    def test_panel_shares_the_page_tones(self):
        for name in ("hairline", "muted"):
            self.tor(name, self.PANEL)
        self.assertEqual(self.tor("hairline", self.PANEL), self.tor("hairline"))
        self.assertEqual(self.tor("mark", self.PANEL), self.tor("steel"))
        self.assertEqual(self.tor("onion", self.PANEL), self.tor("violet"))
        # The panel is Firefox's arrow panel, on Sadim's raised tone; its rows use the page's row tone.
        for surface in (token("--sadim-raised"), self.tor("row")):
            for scheme, (fg, bg) in enumerate(zip(self.tor("muted", self.PANEL), surface)):
                self.assertGreaterEqual(contrast(fg, bg), 4.5, scheme)
        self.assertIn("background-color: light-dark(#f6f5fa, #262634);", self.PANEL.read_text(encoding="utf-8"))

    def test_no_state_in_a_danger_colour(self):
        # Wasl rule 11: blocked, not connected and errors are notices.
        for path in (self.CSS, self.PANEL):
            css = path.read_text(encoding="utf-8")
            self.assertNotRegex(css, r"danger|error-color|#b3261e|#d32f2f", path.name)

    def test_arabic_search_wording_matches_the_new_tab(self):
        newtab = (REPO / "l10n/ar/browser/browser/newtab/newtab.ftl").read_text(encoding="utf-8")
        browser = (REPO / "l10n/ar/browser/browser/browser.ftl").read_text(encoding="utf-8")
        private = (REPO / "l10n/ar/browser/browser/aboutPrivateBrowsing.ftl").read_text(encoding="utf-8")
        named = "ابحث في { $engine } أو أدخل عنوانًا"
        plain = "ابحث أو أدخل عنوانًا"
        self.assertIn(f"newtab-search-box-handoff-text = {named}", newtab)
        self.assertIn(f"newtab-search-box-handoff-text-no-engine = {plain}", newtab)
        self.assertIn(f"urlbar-placeholder =\n    .placeholder = {plain}\n", browser)
        self.assertIn("urlbar-placeholder-with-name =\n    .placeholder = " + named.replace("$engine", "$name"), browser)
        self.assertIn(f"about-private-browsing-handoff-text = {named}", private)
        self.assertIn(f"about-private-browsing-handoff-text-no-engine = {plain}", private)


if __name__ == "__main__":
    unittest.main()


class FocusedAddressPanel(unittest.TestCase):
    """Owner, 2026-12-20: the focused address bar looked trash and unprofessional; Zen's focus mode is the reference.
    The bar at rest is untouched, the focused field becomes a panel over the page on a soft shadow, it fades in over
    150 ms instead of scaling, and the 1 px steel line stays (his 2026-12-16 decision)."""

    URLBAR = "theme/browser/themes/shared/sadim/urlbar.css"

    def test_the_panel_lifts_off_the_page(self):
        css = (REPO / self.URLBAR).read_text(encoding="utf-8")
        panel = css[css.index("#urlbar[breakout-extend] > .urlbar-background {") :]
        panel = panel[: panel.index("}")]
        self.assertIn("box-shadow:", panel)
        self.assertIn("border-radius: var(--urlbar-background-border-radius, 12px);", panel)
        self.assertIn("animation: none !important;", panel, "no scale from 98%")

    def test_it_fades_rather_than_moving(self):
        css = (REPO / self.URLBAR).read_text(encoding="utf-8")
        self.assertIn("@media (prefers-reduced-motion: no-preference)", css)
        self.assertIn("animation: sadim-urlbar-panel-in 150ms ease-out;", css)
        fade = css[css.index("@keyframes sadim-urlbar-panel-in") :]
        fade = fade[: fade.index("}")]
        self.assertIn("opacity:", fade)
        self.assertNotIn("scale", fade)
        self.assertNotIn("translate", fade)

    def test_the_line_is_still_one_pixel(self):
        browser = (REPO / "theme/browser/themes/shared/sadim/browser.css").read_text(encoding="utf-8")
        self.assertIn("--urlbar-background-border: 1px solid transparent;", browser)
        self.assertIn("--urlbar-background-outline-focused: none;", browser)


class OneSettingsDoor(unittest.TestCase):
    """One settings door in the sidebar's footer, and it is Sadim's own (owner, 2026-12-20: "ماشي شيل بتاع فايرفوكس الي بيلغبط ده").

    Firefox's Customize sidebar panel ends with a link labelled "Manage { -brand-short-name } settings" - with our
    brand name on it, "Manage Sadim settings" - and it opens about:preferences, the browser's settings. He read it as
    Sadim's settings and got Firefox's, so two doors in one footer, one of them wearing our name, is what confused him.
    The panel's block goes; SadimSettingsDoor, our own door beside Firefox's customiser gear, stays. The test holds
    the removal and the reason: a patch that only removes it once would be undone by the next merge that touches the
    panel, so every other patch is checked for putting the block or the string back.
    """

    def test_firefoxs_settings_link_is_out_of_the_panel(self):
        patch = (REPO / "patches/0196-sadim-one-settings-door.patch").read_text(encoding="utf-8")
        removed = [line[1:] for line in patch.splitlines() if line.startswith("-") and not line.startswith("---")]
        joined = "\n".join(removed)
        self.assertIn('id="manage-settings"', joined, "the panel's manage-settings block is what goes")
        self.assertIn('href="about:preferences"', joined, "the link that opens the browser's settings goes with it")
        self.assertIn("sidebar-customize-firefox-settings", joined, "and its label, which reads as ours")

    def test_no_other_patch_puts_it_back(self):
        for other in sorted((REPO / "patches").glob("*.patch")):
            if other.name.startswith("0196-"):
                continue
            added = "\n".join(added_lines(other))
            self.assertNotIn('id="manage-settings"', added, other.name)
            self.assertNotIn("sidebar-customize-firefox-settings", added, other.name)

    def test_sadims_own_door_stays(self):
        door = (REPO / "features/SadimSettingsDoor.sys.mjs").read_text(encoding="utf-8")
        self.assertIn('DOOR_ID = "sadim-settings-door"', door)
        self.assertIn('DOOR_PANE = "sync"', door)


class InstallerMark(unittest.TestCase):
    """The Windows installer's mark is Sadim's, generated from brand/sadim, and the installer window shows it (row ط6).

    The installer is the first thing a person sees of the browser, and it is a separate window with its own art
    (packaging/windows/installer). If its mark were hand-edited, or drifted to Firefox's palette, nothing else in the
    suite would notice: the identity tests read the theme and the new tab, not the installer.
    """

    def test_the_installer_mark_is_the_generated_brand_mark(self):
        js = (REPO / "packaging/windows/installer/sadim-mark.js").read_text(encoding="utf-8")
        self.assertIn("Generated by scripts/make-branding-art.py from brand/sadim/. Do not edit by hand.", js)
        for colour in ("#3A5A7A", "#6C4F98", "#899CAF", "#A795C1"):
            self.assertIn(colour, js, f"the installer mark is missing the brand colour {colour}")
        for firefox in ("#FF7139", "#FF9640", "#20123A", "#592ACB", "#9059FF"):
            self.assertNotIn(firefox, js, f"the installer mark carries Firefox's {firefox}")

    def test_the_installer_window_shows_it(self):
        window = (REPO / "packaging/windows/installer/sadim-window.js").read_text(encoding="utf-8")
        self.assertIn('getElementById("mark").innerHTML = window.SADIM_MARKS[theme === "dark" ? "dark" : "light"]', window)
