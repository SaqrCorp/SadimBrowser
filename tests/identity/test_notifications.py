# This Source Code Form is subject to the terms of the Mozilla Public
# License, v. 2.0. If a copy of the MPL was not distributed with this
# file, You can obtain one at http://mozilla.org/MPL/2.0/.
"""Static checks for Sadim's notification surfaces: the bars above the page, the permission panels, the prompt in a
tab (theme/browser/themes/shared/sadim/notifications.css, the "Prompts" block of content.css, patches/0063), the
private window's badge, and no emoji anywhere Sadim ships (owner, 2026-12-13, rule A). They read the repository
only. Run them with
  python3 -m unittest discover -s tests/identity -v
"""

import re
import unittest

from test_identity import REPO, SAQR_COLOURS, contrast, token

CSS = REPO / "theme/browser/themes/shared/sadim/notifications.css"
BROWSER = REPO / "theme/browser/themes/shared/sadim/browser.css"
CONTENT = REPO / "theme/toolkit/themes/shared/sadim/content.css"
PATCH = REPO / "patches/0063-sadim-tor-prompt-in-tab.patch"

# Firefox's blues (the design system's accent, the old Photon blues, the info icon) and the system accent, which
# is blue on most desktops: none belongs in a Sadim surface.
FIREFOX_BLUE = re.compile(
    r"#(?:0060df|0061e0|0250bb|053e94|0a84ff|0090ed|00ddff|45a1ff|80ebff|073072|054096|0996f8|00b3f4|0062fa)\b"
    r"|--color-blue-|\bAccentColor\b|\bHighlight\b|-moz-accent-color",
    re.IGNORECASE,
)

# Unicode's Extended_Pictographic property (emoji-data.txt, Unicode 16; generated with JavaScript's
# \p{Extended_Pictographic}), the emoji presentation selector and the keycap mark.
PICTOGRAPHIC = re.compile(
    "["
    "\u00a9\u00ae\u203c\u2049\u2122\u2139\u2194-\u2199\u21a9-\u21aa\u231a-\u231b\u2328\u23cf\u23e9-\u23f3"
    "\u23f8-\u23fa\u24c2\u25aa-\u25ab\u25b6\u25c0\u25fb-\u25fe\u2600-\u2604\u260e\u2611\u2614-\u2615"
    "\u2618\u261d\u2620\u2622-\u2623\u2626\u262a\u262e-\u262f\u2638-\u263a\u2640\u2642\u2648-\u2653"
    "\u265f-\u2660\u2663\u2665-\u2666\u2668\u267b\u267e-\u267f\u2692-\u2697\u2699\u269b-\u269c"
    "\u26a0-\u26a1\u26a7\u26aa-\u26ab\u26b0-\u26b1\u26bd-\u26be\u26c4-\u26c5\u26c8\u26ce-\u26cf\u26d1"
    "\u26d3-\u26d4\u26e9-\u26ea\u26f0-\u26f5\u26f7-\u26fa\u26fd\u2702\u2705\u2708-\u270d\u270f\u2712"
    "\u2714\u2716\u271d\u2721\u2728\u2733-\u2734\u2744\u2747\u274c\u274e\u2753-\u2755\u2757\u2763-\u2764"
    "\u2795-\u2797\u27a1\u27b0\u27bf\u2934-\u2935\u2b05-\u2b07\u2b1b-\u2b1c\u2b50\u2b55\u3030\u303d\u3297"
    "\u3299\U0001f004\U0001f02c-\U0001f02f\U0001f094-\U0001f09f\U0001f0af-\U0001f0b0\U0001f0c0"
    "\U0001f0cf-\U0001f0d0\U0001f0f6-\U0001f0ff\U0001f170-\U0001f171\U0001f17e-\U0001f17f\U0001f18e"
    "\U0001f191-\U0001f19a\U0001f1ae-\U0001f1e5\U0001f201-\U0001f20f\U0001f21a\U0001f22f"
    "\U0001f232-\U0001f23a\U0001f23c-\U0001f23f\U0001f249-\U0001f25f\U0001f266-\U0001f321"
    "\U0001f324-\U0001f393\U0001f396-\U0001f397\U0001f399-\U0001f39b\U0001f39e-\U0001f3f0"
    "\U0001f3f3-\U0001f3f5\U0001f3f7-\U0001f3fa\U0001f400-\U0001f4fd\U0001f4ff-\U0001f53d"
    "\U0001f549-\U0001f54e\U0001f550-\U0001f567\U0001f56f-\U0001f570\U0001f573-\U0001f57a\U0001f587"
    "\U0001f58a-\U0001f58d\U0001f590\U0001f595-\U0001f596\U0001f5a4-\U0001f5a5\U0001f5a8"
    "\U0001f5b1-\U0001f5b2\U0001f5bc\U0001f5c2-\U0001f5c4\U0001f5d1-\U0001f5d3\U0001f5dc-\U0001f5de"
    "\U0001f5e1\U0001f5e3\U0001f5e8\U0001f5ef\U0001f5f3\U0001f5fa-\U0001f64f\U0001f680-\U0001f6c5"
    "\U0001f6cb-\U0001f6d2\U0001f6d5-\U0001f6e5\U0001f6e9\U0001f6eb-\U0001f6f0\U0001f6f3-\U0001f6ff"
    "\U0001f7da-\U0001f7ff\U0001f80c-\U0001f80f\U0001f848-\U0001f84f\U0001f85a-\U0001f85f"
    "\U0001f888-\U0001f88f\U0001f8ae-\U0001f8af\U0001f8bc-\U0001f8bf\U0001f8c2-\U0001f8cf"
    "\U0001f8d9-\U0001f8ff\U0001f90c-\U0001f93a\U0001f93c-\U0001f945\U0001f947-\U0001f9ff"
    "\U0001fa58-\U0001fa5f\U0001fa6e-\U0001faff\U0001fc00-\U0001fffd"
    "\ufe0f\u20e3"
    "]"
)
# The copyright, registered and trade mark signs are text in a licence or a notice, never shown as emoji unless an
# emoji selector follows them (which PICTOGRAPHIC catches).
LEGAL_SIGNS = {"\u00a9", "\u00ae", "\u2122"}

# The folders whose files end up in the browser
SHIPPED_FOLDERS = [
    "components", "features", "homepage", "privacy", "tabs", "vpn", "sponsored", "arcimport", "international",
    "l10n", "branding", "settings", "extensions", "theme", "search", "newtab",
]
TEXT = {".css", ".mjs", ".js", ".json", ".ftl", ".properties", ".html", ".xhtml", ".svg", ".txt", ".md", ".nsi",
        ".inc", ".mn", ".xml", ".py", ".sh", ".dtd"}

# Lines that hold emoji as data and never show them. The Arc importer reads the emoji a user gave a space in Arc and
# picks a Saqr Icons container icon for it; each row of its table is a name, the emoji it matches and Arc's own icon
# names. The emoji is matched, never drawn.
DATA_ROWS = {
    "arcimport/SadimArcMapping.sys.mjs": re.compile(r'^\s*\["[a-z]+", "[^"]+", \['),
}


def without_comments(css):
    return re.sub(r"/\*.*?\*/", "", css, flags=re.S)


def emoji_hits():
    hits = []
    for folder in SHIPPED_FOLDERS:
        for path in sorted((REPO / folder).rglob("*")):
            rel = path.relative_to(REPO).as_posix()
            if not path.is_file() or path.suffix not in TEXT or "/tests/" in f"/{rel}" or "node_modules" in rel:
                continue
            for n, line in enumerate(path.read_text(encoding="utf-8", errors="replace").splitlines(), 1):
                found = [ch for ch in PICTOGRAPHIC.findall(line) if ch not in LEGAL_SIGNS]
                if not found or (rel in DATA_ROWS and DATA_ROWS[rel].match(line)):
                    continue
                codes = " ".join(f"U+{ord(ch):04X}" for ch in found)
                hits.append(f"{rel}:{n}: {codes}")
    return hits


class Contrast(unittest.TestCase):
    """Text 4.5:1 and the focus line 3:1, in light and dark (WCAG 2.2 1.4.3 and 1.4.11)."""

    def test_bar_text_on_the_bar(self):
        for surface in ("--sadim-raised", "--sadim-muted"):
            for text in ("--sadim-text", "--sadim-text-muted"):
                for scheme, (fg, bg) in enumerate(zip(token(text), token(surface))):
                    self.assertGreaterEqual(contrast(fg, bg), 4.5, f"{text} on {surface}, scheme {scheme}")

    def test_link_and_icon_on_the_bar(self):
        # The "Learn more" link and the information icon are the accent on the raised surface
        for scheme, (fg, bg) in enumerate(zip(token("--sadim-accent"), token("--sadim-raised"))):
            self.assertGreaterEqual(contrast(fg, bg), 4.5, scheme)

    def test_primary_button(self):
        for fill in ("--sadim-primary", "--sadim-primary-hover", "--sadim-primary-active"):
            for scheme, (fg, bg) in enumerate(zip(token("--sadim-on-primary"), token(fill))):
                self.assertGreaterEqual(contrast(fg, bg), 4.5, f"--sadim-on-primary on {fill}, scheme {scheme}")

    def test_secondary_button(self):
        for scheme, (fg, bg) in enumerate(zip(token("--sadim-text"), token("--sadim-muted"))):
            self.assertGreaterEqual(contrast(fg, bg), 4.5, scheme)

    def test_focus_line(self):
        for surface in ("--sadim-raised", "--sadim-muted", "--sadim-deck"):
            for scheme, (fg, bg) in enumerate(zip(token("--sadim-focus"), token(surface))):
                self.assertGreaterEqual(contrast(fg, bg), 3, f"--sadim-focus on {surface}, scheme {scheme}")


class Shapes(unittest.TestCase):
    """The hairline and edge rule: a floating surface is raised, ringed by the 1 px --sadim-line hairline at 12 px,
    with no shadow of its own; a control's edge is its focus line, 2 px in --sadim-focus (owner, 2026-12-15)."""

    def setUp(self):
        self.css = without_comments(CSS.read_text(encoding="utf-8"))

    def test_bar_surface(self):
        # The surface is the room's island and it is ungated (owner, 2026-12-20: a white bar in the ink room on a light
        # desktop): Firefox's own value is light-dark(white, ...) and follows the system, so a bar painted only under
        # :not([lwtheme]) is white in an ink room
        ungated = self.css[self.css.index("notification-message {\n    --info-bar-background-color") :]
        ungated = ungated[: ungated.index("\n  }\n")]
        for declaration in (
            "--info-bar-background-color: var(--sadim-room-island);",
            "--info-bar-text-color: var(--sadim-on-room);",
            "--message-bar-text-color: var(--sadim-on-room);",
            "--message-bar-border-color: var(--sadim-room-hover);",
        ):
            self.assertIn(declaration, ungated)
        island, text = token("--sadim-room-island-ground"), token("--sadim-on-room")
        for scheme in (0, 1):
            self.assertGreaterEqual(contrast(text[scheme], island[scheme]), 4.5, scheme)
        bar = self.css[self.css.index(":root:not([lwtheme]) notification-message {") :]
        bar = bar[: bar.index("\n  }\n")]
        for declaration in (
            "background-color: var(--info-bar-background-color-configurable, var(--sadim-room-island));",
            "border: 1px solid var(--sadim-line);",
            "border-radius: 12px;",
            "box-shadow: none;",
            "color: var(--sadim-on-room);",
            "--icon-color-information: var(--sadim-accent);",
            "--focus-outline: 2px solid var(--sadim-focus);",
        ):
            self.assertIn(declaration, bar)
        # Buttons keep Firefox's radius (no pills): nothing here sets its own
        self.assertNotIn("999px", self.css)
        self.assertRegex(bar, r"&::before \{\s*display: none;")

    def test_panel_and_prompt_frame(self):
        self.assertIn("--panel-border-color: var(--sadim-line);", self.css)
        self.assertIn("--panel-border-radius: 12px;", self.css)
        self.assertIn("outline: 1px solid var(--sadim-line);", self.css)

    def test_buttons(self):
        self.assertIn("min-height: 32px;", self.css)
        self.assertIn("--button-min-height: 32px;", self.css)
        self.assertRegex(self.css, r"(?m)^\s+padding: 0 16px;")
        self.assertIn("--button-padding: 0 16px;", self.css)
        self.assertIn("--button-background-color-primary: var(--sadim-primary);", self.css)
        self.assertIn("--button-text-color-primary: var(--sadim-on-primary);", self.css)
        self.assertIn("background-color: var(--sadim-muted);", self.css)
        self.assertIn("outline: 2px solid var(--sadim-focus);", self.css)
        # Every focus outline is 2 px; the prompt frame's hairline stays 1 px
        for width in re.findall(r"focus-outline(?:-width)?: (\d+)px", self.css):
            self.assertEqual(width, "2")
        for width, colour in re.findall(r"(?<!-)outline: (\d+)px solid var\(--sadim-(\w+)\)", self.css):
            self.assertEqual(width, "2" if colour == "focus" else "1", colour)

    def test_only_tokens(self):
        # Colours come from tokens.css: no literal colour, no Firefox blue, no Saqr Tech colour
        css = CSS.read_text(encoding="utf-8")
        self.assertIsNone(FIREFOX_BLUE.search(css))
        self.assertIsNone(SAQR_COLOURS.search(css))
        self.assertNotRegex(without_comments(css), r"#[0-9a-fA-F]{3,8}\b|rgba?\(|hsla?\(")

    def test_logical_properties_only(self):
        self.assertNotRegex(self.css, r"(?:margin|padding|border)-(?:left|right)\b|\b(?:left|right):|text-align: (?:left|right)")

    def test_user_themes_and_high_contrast_keep_firefox(self):
        # Everything but the Arabic access key rules (which only drop an underline) sits in the media query
        body = self.css[self.css.index("@media not ((forced-colors) or (prefers-contrast)) {") :]
        self.assertIn("notification-message {", body)
        rules = re.findall(r"^  (:root[^{]*)\{", body, re.MULTILINE)
        self.assertTrue(rules)
        for selector in rules:
            self.assertIn(":root:not([lwtheme])", selector)


class Arabic(unittest.TestCase):
    """Arabic wraps without touching lines (rule C): at least 1.6 in the bars, the panels and the prompt."""

    def test_line_height_at_least_1_6(self):
        css = without_comments(CSS.read_text(encoding="utf-8"))
        rtl = re.findall(r"&:-moz-locale-dir\(rtl\) \{\s*line-height: ([\d.]+);", css)
        self.assertEqual(len(rtl), 2, "the bar and the panel each set Arabic's line height")
        for value in rtl:
            self.assertGreaterEqual(float(value), 1.6)
        bar = css[css.index(":root:not([lwtheme]) notification-message {") :]
        bar = bar[: bar.index("\n  }\n")]
        self.assertRegex(bar, r"&:-moz-locale-dir\(rtl\) \{\s*line-height: 1\.[6-9]")
        content = without_comments(CONTENT.read_text(encoding="utf-8"))
        prompt = re.search(r"#commonDialogWindow\[subdialog\]:-moz-locale-dir\(rtl\) #infoBody \{\s*line-height: ([\d.]+);", content)
        self.assertIsNotNone(prompt)
        self.assertGreaterEqual(float(prompt.group(1)), 1.6)

    def test_no_access_key_underline_in_arabic(self):
        css = without_comments(CSS.read_text(encoding="utf-8"))
        self.assertIn("notification-message:-moz-locale-dir(rtl) .notification-button .button-text[value]::before", css)
        self.assertIn("popupnotification moz-button::part(moz-button-label)", css)
        content = without_comments(CONTENT.read_text(encoding="utf-8"))
        self.assertIn(":host(#commonDialog:-moz-locale-dir(rtl)) button[dlgtype] .button-text[value]::before", content)

    def test_buttons_are_never_cut(self):
        css = without_comments(CSS.read_text(encoding="utf-8"))
        self.assertIn("min-width: max-content;", css)
        self.assertIn("flex-shrink: 0;", css)


class Registration(unittest.TestCase):
    def test_browser_css_imports_it_before_any_rule(self):
        css = without_comments(BROWSER.read_text(encoding="utf-8"))
        at = css.index('@import url("chrome://browser/skin/sadim/notifications.css");')
        self.assertLess(at, css.index("{"))

    def test_private_badge_is_a_saqr_icon(self):
        css = CSS.read_text(encoding="utf-8")
        self.assertIn('list-style-image: url("chrome://browser/skin/sadim/icons/venetian-mask.svg");', css)
        icon = (REPO / "theme/browser/themes/shared/sadim/icons/venetian-mask.svg").read_text(encoding="utf-8")
        self.assertIn('stroke="context-fill"', icon)
        self.assertIn("Saqr Icons", icon)

    def test_tor_prompt_stays_and_is_anchored_to_its_tab(self):
        # The owner keeps the prompt (2026-12-13); it opens in the tab whose load asked, with the old window
        # prompt only when there is no tab
        added = "\n".join(l[1:] for l in PATCH.read_text(encoding="utf-8").splitlines() if l.startswith("+") and not l.startswith("+++"))
        self.assertIn("Services.prompt.MODAL_TYPE_TAB", added)
        self.assertIn("Services.prompt.confirmExBC(", added)
        self.assertIn("Services.prompt.confirmEx(null, ...args)", added)
        self.assertIn('privacy-spoof-english', PATCH.read_text(encoding="utf-8"))


class NoEmoji(unittest.TestCase):
    """Rule A (owner, 2026-12-13): no emoji as an icon or decoration in anything Sadim ships; Saqr Icons only."""

    def test_no_emoji_in_shipped_files(self):
        hits = emoji_hits()
        self.assertEqual(hits, [], "emoji in shipped files:\n" + "\n".join(hits))

    def test_the_scan_sees_an_emoji(self):
        self.assertTrue(PICTOGRAPHIC.search("\U0001f3ad"))
        self.assertTrue(PICTOGRAPHIC.search("\u2708\ufe0f"))
        self.assertFalse(PICTOGRAPHIC.search("سديم Sadim \u2713 \u2192"))


if __name__ == "__main__":
    unittest.main()
