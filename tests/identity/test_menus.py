# This Source Code Form is subject to the terms of the Mozilla Public
# License, v. 2.0. If a copy of the MPL was not distributed with this
# file, You can obtain one at http://mozilla.org/MPL/2.0/.
"""Static checks for Sadim's menus (internal identity notes row I30).

The page, link, image, text field, selection, tab and toolbar context menus take
the menu rules in theme/toolkit/themes/shared/sadim/tokens.css (every menu) and
theme/browser/themes/shared/sadim/browser.css (the browser window's own items).
These tests read the repository only. Run them with
  python3 -m unittest discover -s tests/identity -v
"""

import re
import unittest

from test_identity import REPO, contrast, mix, token

TOKENS = REPO / "theme/toolkit/themes/shared/sadim/tokens.css"
BROWSER = REPO / "theme/browser/themes/shared/sadim/browser.css"
SYNC = REPO / "scripts/sync-icons.mjs"
ICONS = REPO / "theme/browser/themes/shared/sadim/icons"

# Firefox's blues: the accent, its hover and active, the focus ring and the old photon blues and cyan.
FIREFOX_BLUE = re.compile(
    r"#(0060df|0061e0|0250bb|053e94|00ddff|3a8ee6|0a84ff|45a1ff|80ebff|0090ed|00b3f4|80ebff|73a7f3|054096)\b",
    re.IGNORECASE,
)
SAQR_COLOURS = re.compile(r"daa842|c0902f|8a6420|14171d", re.IGNORECASE)


# --sadim-room-focus is one value for both themes (the room is ink in both), so it is not a light-dark() pair
FOCUS_ROOM = (203, 189, 230)


def alpha_token(name):
    """A light-dark() pair of rgb(r g b / a) values, as ((r, g, b), a) per scheme."""
    css = TOKENS.read_text(encoding="utf-8")
    pair = r"rgb\((\d+) (\d+) (\d+) / ([0-9.]+)\)"
    found = re.search(rf"{name}: light-dark\({pair}, {pair}\);", css)
    if not found:
        raise AssertionError(f"{name} is not a light-dark() pair of rgb() colours with alpha")
    g = found.groups()
    return [((int(g[0]), int(g[1]), int(g[2])), float(g[3])), ((int(g[4]), int(g[5]), int(g[6])), float(g[7]))]


def over(colour, alpha, ground):
    return mix(colour, ground, alpha)


def menu_block():
    """The menu colour rules of tokens.css: from the menus and panels block to the menus' motion, which is not a colour
    and so sits outside the high contrast guard."""
    css = TOKENS.read_text(encoding="utf-8")
    start = css.index("@media not (-moz-platform: macos) {")
    return css[start : css.index("/*\n * Menus and toolbar panels open in 150 ms")]


def menus_in_browser_css():
    css = BROWSER.read_text(encoding="utf-8")
    return css[css.index("The context menus (internal identity notes row I30)") :]


def grounds():
    """Per scheme: the menu surface, a highlighted row and a pressed row.

    The surface is the room's island (owner, 2026-12-20: a menu is another island in the ink room, in both themes), and
    a row steps to the room's hover tone and then to the room's ground. Reading these from the room's own tokens is the
    point: the surface moved from --sadim-raised to the island tonight, and a test that names the variable has to be
    rewritten every time the design moves instead of failing when the menu stops being the room's.
    """
    island = token("--sadim-room-island-ground")
    hover = token("--sadim-room-hover-ground")
    ground = token("--sadim-room-ground")
    return [(island[i], hover[i], ground[i]) for i in (0, 1)]


class Surface(unittest.TestCase):
    """The menu is another island in the room: the room's surface, text and edge in both themes, a 12 px menu with 8 px
    rows 4 px from every edge."""

    def test_surface_tokens(self):
        css = menu_block()
        for line in (
            "--panel-background-color: var(--sadim-room-island);",
            "--panel-text-color: var(--sadim-on-room);",
            "--panel-border-color: var(--sadim-room-hover);",
            "--panel-border-radius: 12px;",
            "--menuitem-border-radius: 8px;",
            "--menuitem-padding: 6px 12px;",
        ):
            self.assertIn(line, css)
        # An arrow panel reads none of those variables (popup.css sets them only on :not([type="arrow"])): its surface is
        # painted on ::part(content), the part popup.css paints
        self.assertRegex(
            css,
            r'panel\[type="arrow"\]::part\(content\) \{\s*background: var\(--sadim-panel-surface\);',
        )
        rows = css[css.index(":root:not([lwtheme]) menupopup:where(:not([type=\"arrow\"])) {") :]
        rows = rows[: rows.index("}")]
        self.assertIn("--panel-padding: 4px;", rows)
        self.assertIn("--menuitem-margin: 0;", rows)

    def test_the_room_is_ink_in_both_themes(self):
        # What the owner asked for: the same picture on a light desktop as on a dark one. The surface is ink in both
        # schemes, and the text on it reads, so a light system cannot turn a menu into a white card again
        island = token("--sadim-room-island-ground")
        text = token("--sadim-on-room")
        for scheme, name in enumerate(("light", "dark")):
            self.assertGreater(contrast(island[scheme], (255, 255, 255)), 7, name)
            self.assertGreaterEqual(contrast(text[scheme], island[scheme]), 4.5, name)

    def test_no_new_shadow(self):
        # The edge is the line plus Firefox's own popup shadow, as Sadim's panels; no Sadim shadow
        self.assertNotIn("--panel-box-shadow", menu_block())
        self.assertNotIn("box-shadow", menus_in_browser_css())

    def test_text_reads_on_every_row_tone(self):
        # The room's text on the island, on a highlighted row and on a pressed row: 4.5:1 or more in both themes. The
        # page's --sadim-text is not it: in a light system it is ink on a plum island, 1.3:1
        text = token("--sadim-on-room")
        muted = token("--sadim-on-room-muted")
        for scheme, ground_set in enumerate(grounds()):
            for name, ground in zip(("surface", "hover", "pressed"), ground_set):
                self.assertGreaterEqual(contrast(text[scheme], ground), 4.5, (scheme, name))
            # Shortcuts and submenu arrows are the room's muted text on the island; on a highlighted row they take the
            # row's own tone, because muted on the next step is 4.47:1 light and 4.25:1 dark
            self.assertGreaterEqual(contrast(muted[scheme], ground_set[0]), 4.5, (scheme, "muted on the island"))
        css = menu_block()
        self.assertRegex(
            css,
            r":is\(menu, menuitem\)\[_moz-menuactive\]:not\(\[disabled\]\) > \.menu-accel \{\s*color: var\(--sadim-on-room\);",
        )

    def test_hover_and_pressed_tones(self):
        # A highlighted row is the room's text on the next step of the island, a pressed row the step below it: the
        # page's --sadim-hover and --sadim-active are washes for a white card, not for the plum island
        css = menu_block()
        self.assertRegex(
            css,
            r":root:not\(\[lwtheme\]\) :is\(menu, menuitem\)\[_moz-menuactive\]:not\(\[disabled\]\) \{\s*"
            r"color: var\(--sadim-on-room\);\s*background-color: var\(--sadim-room-hover\);",
        )
        self.assertRegex(css, r"\[_moz-menuactive\]:not\(\[disabled\]\):hover:active \{\s*background-color: var\(--sadim-room-ground\);")

    def test_disabled_rows_still_read(self):
        # Not held to 4.5:1 (WCAG exempts inactive controls), but legible and plainly quieter than a live row
        self.assertIn(
            "--sadim-menu-disabled: color-mix(in srgb, var(--sadim-on-room-muted) 70%, var(--sadim-room-island));",
            menu_block(),
        )
        self.assertRegex(menu_block(), r":is\(menu, menuitem\)\[disabled\] \{\s*color: var\(--sadim-menu-disabled\);")
        text, muted, island = token("--sadim-on-room"), token("--sadim-on-room-muted"), token("--sadim-room-island-ground")
        for scheme in (0, 1):
            disabled = mix(muted[scheme], island[scheme], 0.7)
            self.assertGreaterEqual(contrast(disabled, island[scheme]), 3, scheme)
            self.assertLess(contrast(disabled, island[scheme]), contrast(text[scheme], island[scheme]) / 2, scheme)


class LinesAndEdges(unittest.TestCase):
    """The edge and separators are --sadim-line hairlines: decorative, a step off the surface, never a control."""

    def test_separator_is_a_hairline_with_margin(self):
        css = menu_block()
        self.assertIn("--panel-separator-color: var(--sadim-room-hover);", css)
        self.assertRegex(css, r"menupopup > menuseparator \{\s*padding: 4px 8px;")

    def test_line_is_a_visible_step(self):
        # The separator is the island's next step, the same tone the panel's edge takes: on the island in both themes
        line, island = token("--sadim-room-hover-ground"), token("--sadim-room-island-ground")
        for scheme in (0, 1):
            self.assertGreater(contrast(line[scheme], island[scheme]), 1.1, scheme)


class KeyboardFocus(unittest.TestCase):
    """The row the arrow keys are on gets a 2 px line in the room's focus tone (owner, 2026-12-15), 3:1 or more on
    every tone it can sit on. The steel --sadim-focus is for the page's fields; on the plum island it is 1.6:1."""

    def test_rule(self):
        self.assertRegex(
            menu_block(),
            r"menupopup :is\(menu, menuitem\)\[_moz-menuactive\]:not\(:hover, \[open\]\) \{\s*"
            r"outline: 2px solid var\(--sadim-room-focus\);\s*outline-offset: -2px;",
        )

    def test_contrast(self):
        focus = (FOCUS_ROOM, FOCUS_ROOM)
        for scheme, ground_set in enumerate(grounds()):
            for name, ground in zip(("surface", "hover", "pressed"), ground_set):
                self.assertGreaterEqual(contrast(focus[scheme], ground), 3, (scheme, name))


class Marks(unittest.TestCase):
    """Checks, radio marks, submenu arrows and badges in Sadim's colours and Saqr Icons."""

    def test_check_and_radio(self):
        css = menu_block()
        self.assertIn("appearance: none;", css)
        self.assertIn('content: url("chrome://global/skin/icons/check.svg");', css)
        self.assertIn('content: url("chrome://browser/skin/sadim/icons/circle-small.svg");', css)
        self.assertIn("fill: var(--sadim-room-selected);", css)
        # The room's light shape, not the accent: #6c4f98 on the plum island is 1.84:1 in a light system
        mark = token("--sadim-room-selected")
        for scheme, ground_set in enumerate(grounds()):
            for ground in ground_set:
                self.assertGreaterEqual(contrast(mark[scheme], ground), 3, scheme)

    def test_submenu_arrow_mirrors(self):
        css = menu_block()
        self.assertIn('background-image: url("chrome://browser/skin/sadim/icons/chevron-right.svg");', css)
        self.assertRegex(css, r"menupopup > menu:-moz-locale-dir\(rtl\)::after \{[^}]*scale: -1 1;")

    def test_badge(self):
        css = menu_block()
        self.assertIn("--badge-background-color-filled: var(--sadim-muted);", css)
        self.assertIn("--badge-text-color-filled: var(--sadim-accent);", css)
        accent, muted, muted_text = token("--sadim-accent"), token("--sadim-muted"), token("--sadim-text-muted")
        for scheme in (0, 1):
            self.assertGreaterEqual(contrast(accent[scheme], muted[scheme]), 4.5, scheme)
            self.assertGreaterEqual(contrast(muted_text[scheme], muted[scheme]), 4.5, scheme)

    def test_icons_are_saqr_icons(self):
        sync = SYNC.read_text(encoding="utf-8")
        self.assertIn("'browser/themes/shared/drm-icon.svg': 'lock-keyhole'", sync)
        self.assertRegex(sync, r"'chevron-right', // Every menu")
        self.assertRegex(sync, r"'circle-small', // Every menu")
        self.assertIn("'browser/themes/shared/sadim/icons/circle-small.svg'", sync.split("const FILLED", 1)[1].split("]);", 1)[0])
        for path in (
            ICONS / "chevron-right.svg",
            ICONS / "circle-small.svg",
            REPO / "theme/browser/themes/shared/drm-icon.svg",
            # The navigation row's icons
            REPO / "theme/browser/themes/shared/icons/back.svg",
            REPO / "theme/browser/themes/shared/icons/forward.svg",
            REPO / "theme/toolkit/themes/shared/icons/reload.svg",
            REPO / "theme/toolkit/themes/shared/icons/close.svg",
            REPO / "theme/browser/themes/shared/icons/bookmark-hollow.svg",
            REPO / "theme/browser/themes/shared/icons/bookmark.svg",
            REPO / "theme/toolkit/themes/shared/icons/check.svg",
        ):
            self.assertTrue(path.is_file(), path)
            self.assertIn("Generated by scripts/sync-icons.mjs", path.read_text(encoding="utf-8"), path)
        self.assertIn('fill="context-fill"', (ICONS / "circle-small.svg").read_text(encoding="utf-8"))

    def test_container_and_group_icons(self):
        css = menus_in_browser_css()
        for firefox, saqr in (
            ("fruit", "apple"), ("briefcase", "briefcase"), ("circle", "circle"), ("dollar", "circle-dollar-sign"),
            ("fence", "fence"), ("fingerprint", "fingerprint-pattern"), ("gift", "gift"), ("pet", "paw-print"),
            ("vacation", "plane"), ("cart", "shopping-cart"), ("chill", "sofa"), ("tree", "trees"), ("food", "utensils"),
        ):
            self.assertIn(
                f'.identity-icon-{firefox} {{ --identity-icon: url("chrome://browser/content/sadim/tabs/icons/{saqr}.svg"); }}', css
            )
            self.assertTrue((REPO / f"theme/browser/themes/shared/sadim/tabs/{saqr}.svg").is_file(), saqr)
        self.assertIn('--menuitem-icon: url("chrome://browser/content/sadim/tabs/icons/folder.svg");', css)


class BrowserItems(unittest.TestCase):
    """The navigation row, Wasl's submenu and right to left."""

    def test_navigation_row_is_round(self):
        css = menus_in_browser_css()
        self.assertRegex(css, r"#context-navigation \{[^}]*> \.menuitem-iconic \{\s*flex: none;\s*border-radius: 50%;")
        self.assertIn("--menuitem-icon-fill: var(--sadim-room-selected);", css)

    def test_reload_does_not_mirror(self):
        self.assertRegex(menus_in_browser_css(), r"#context-reload:-moz-locale-dir\(rtl\) \{\s*transform: none;")

    def test_wasl_mark_in_one_colour(self):
        css = menus_in_browser_css()
        self.assertIn('menu[id^="wasl_sadim-menuitem-"] > .menu-icon', css)
        self.assertIn('content: url("chrome://browser/skin/sadim/wasl.svg");', css)
        self.assertIn('"id": "wasl@sadim"', (REPO / "extensions/wasl/extension/manifest.json").read_text(encoding="utf-8"))

    def test_sadim_items_keep_their_place(self):
        # Firefox's order stays; Sadim's own items are added beside Firefox's at run time
        layout = (REPO / "features/SadimLayout.sys.mjs").read_text(encoding="utf-8")
        self.assertIn('doc.getElementById("context-selectall").after(item);', layout)
        tabs = (REPO / "tabs/SadimTabs.sys.mjs").read_text(encoding="utf-8")
        self.assertIn('doc.getElementById("context_selectAllTabs")', tabs)
        self.assertFalse(list((REPO / "patches").glob("0171-*")), "no reordering patch: Firefox's order is kept")


class Guards(unittest.TestCase):
    """High contrast and user themes keep Firefox's menus; no Saqr colour and no Firefox blue in the menu rules."""

    def test_under_the_guards(self):
        css = TOKENS.read_text(encoding="utf-8")
        guard = css.index("@media not ((forced-colors) or (prefers-contrast)) {")
        self.assertLess(guard, css.index("@media not (-moz-platform: macos) {"))
        block = re.sub(r"/\*.*?\*/", "", menu_block(), flags=re.S)
        selectors = [s for s in re.findall(r"(?:^|[{};])\s*([^{};]+?)\s*\{", block) if not s.startswith("@")]
        self.assertGreaterEqual(len(selectors), 15)
        for selector in selectors:
            self.assertTrue(selector.startswith(":root:not([lwtheme])"), selector)
        browser = menus_in_browser_css()
        guarded = browser[: browser.index("/* Saqr Icons mirror only what points")]
        self.assertIn("@media not ((forced-colors) or (prefers-contrast)) {", guarded)
        top = re.findall(r"^  (:root[^{]*)\{", guarded, flags=re.M)
        self.assertGreaterEqual(len(top), 4)
        for selector in top:
            self.assertTrue(selector.startswith(":root:not([lwtheme])"), selector)

    def test_no_saqr_colour_or_firefox_blue(self):
        for path in (TOKENS, BROWSER, ICONS / "chevron-right.svg", ICONS / "circle-small.svg"):
            text = path.read_text(encoding="utf-8")
            self.assertIsNone(SAQR_COLOURS.search(text), path)
            self.assertIsNone(FIREFOX_BLUE.search(text), path)
        # Menus name no system accent either
        self.assertNotRegex(menu_block(), r"AccentColor|-moz-menuhover|Highlight\b")


def css_rules(text):
    """(selector, body) pairs of a sheet's innermost rules, comments removed."""
    text = re.sub(r"/\*.*?\*/", "", text, flags=re.S)
    return [(s.strip(), b) for s, b in re.findall(r"([^{};]+)\{([^{}]*)\}", text)]


class ArabicRows(unittest.TestCase):
    """Rule C (owner, 2026-12-13): no access key underline on Arabic letters, and rows with room for Arabic."""

    def test_no_underline_right_to_left_only(self):
        css = TOKENS.read_text(encoding="utf-8")
        self.assertIn(":root:-moz-locale-dir(rtl) :is(menupopup, menubar) .menu-text[value]::before {\n  content: attr(value);", css)
        self.assertIn(":root:-moz-locale-dir(rtl) :is(menupopup, menubar, panelview) label .accesskey {\n  text-decoration: none;", css)
        # Left to right keeps Firefox's underline: every rule that drops it is scoped to right to left
        for path in (TOKENS, BROWSER):
            for selector, body in css_rules(path.read_text(encoding="utf-8")):
                if "attr(value)" in body or ("accesskey" in selector and "text-decoration" in body):
                    self.assertIn(":-moz-locale-dir(rtl)", selector, (path.name, selector))

    def test_rows_have_room(self):
        css = TOKENS.read_text(encoding="utf-8")
        line = re.search(r":root:-moz-locale-dir\(rtl\) menupopup :is\(\.menu-text, \.menu-highlightable-text, \.menu-accel\) \{\s*line-height: (\d+)px;", css)
        self.assertIsNotNone(line)
        size = int(re.search(r"--sadim-text-ui: (\d+)px;", css).group(1))
        adjust = int(re.search(r'font-family: "IBM Plex Sans Arabic";[^}]*size-adjust: (\d+)%;', css).group(1)) / 100
        ratio = int(line.group(1)) / (size * adjust)
        self.assertGreaterEqual(ratio, 1.6)
        self.assertLessEqual(ratio, 1.8)
        self.assertRegex(css, r":root:not\(\[lwtheme\]\):-moz-locale-dir\(rtl\) :is\(menupopup, panel\):where\(:not\(\[type=\"arrow\"\]\)\) \{\s*--menuitem-padding: 4px 12px;")

    def test_latin_runs_isolated_in_sadims_labels(self):
        layout = (REPO / "features/SadimLayout.sys.mjs").read_text(encoding="utf-8")
        self.assertIn("{ text: `\\u2068${preview(offer.text)}\\u2069` }", layout)


# Every common item named in the owner's review (2026-12-13), with its Saqr Icon
MENU_ICONS = {
    "context-openlinkintab": "plus", "context-openlink": "app-window", "context-openlinkprivate": "venetian-mask",
    "context-copylink": "link", "context-savepage": "save", "context-selectall": "square-dashed-text",
    "context-take-screenshot": "scan", "context-viewsource": "code-xml", "context-inspect": "square-dashed-mouse-pointer",
    "context-copy": "copy", "context-cut": "scissors", "context-paste": "clipboard-paste", "context-delete": "trash",
    "context-undo": "undo-2", "context-redo": "redo-2", "context-saveimage": "save", "context-copyimage-contents": "copy",
    "context-viewimage": "image", "context-searchselect": "search", "context-print-selection": "printer",
    "context-translate-selection": "languages", "context_openANewTab": "plus", "context_reloadTab": "rotate-cw",
    "context_duplicateTab": "copy", "context_pinTab": "pin", "context_toggleMuteTab": "volume-x",
    "context_moveTabOptions": "move", "context_closeTab": "x", "context_undoCloseTab": "undo-2",
    "context_bookmarkTab": "star", "toolbar-context-openANewTab": "plus", "toolbar-context-customize": "paintbrush",
}
# Icons that point a direction: the only ones turned round right to left
POINTING = {"undo-2", "redo-2", "panel-left"}
EMOJI = re.compile("[\U0001F000-\U0001FAFF\u2600-\u27BF\u2B00-\u2BFF\uFE0F]")


class RowIcons(unittest.TestCase):
    """Saqr Icons on the common items, in one column, muted; only pointing icons mirror."""

    def icon_of(self):
        mapping = {}
        for selector, body in css_rules(BROWSER.read_text(encoding="utf-8")):
            found = re.search(r'--sadim-menu-icon: url\("chrome://browser/skin/sadim/icons/([a-z0-9-]+)\.svg"\)', body)
            if found:
                for ident in re.findall(r"#([\w-]+)", selector):
                    mapping.setdefault(ident, found.group(1))
        return mapping

    def test_common_items(self):
        mapping = self.icon_of()
        for ident, name in MENU_ICONS.items():
            self.assertEqual(mapping.get(ident), name, ident)

    def test_every_icon_is_synced(self):
        sync = SYNC.read_text(encoding="utf-8")
        for name in set(self.icon_of().values()):
            self.assertRegex(sync, rf"'{re.escape(name)}', //", name)
            svg = (ICONS / f"{name}.svg").read_text(encoding="utf-8")
            self.assertIn("Generated by scripts/sync-icons.mjs", svg)
            self.assertIn('stroke="context-fill"', svg)

    def test_one_column_in_the_muted_colour(self):
        css = menus_in_browser_css()
        self.assertIn("--menuitem-icon-fill: var(--sadim-on-room-muted);", css)
        self.assertRegex(css, r"> \.menu-icon \{\s*display: revert;\s*margin-inline-end: 10px;")
        # A row with no icon keeps the column with an empty picture, so labels line up
        self.assertIn("content: var(--sadim-menu-icon, url(\"data:image/svg+xml,", css)
        # The row icons are the room's muted tone on the island, 5.65:1 light and 5.36:1 dark
        muted, island = token("--sadim-on-room-muted"), token("--sadim-room-island-ground")
        for scheme in (0, 1):
            self.assertGreaterEqual(contrast(muted[scheme], island[scheme]), 3, scheme)

    def test_only_pointing_icons_mirror(self):
        mapping = self.icon_of()
        css = menus_in_browser_css()
        rule = re.search(r":root:not\(\[lwtheme\]\) :is\(([^)]*)\):-moz-locale-dir\(rtl\) > \.menu-icon \{\s*scale: -1 1;", css)
        self.assertIsNotNone(rule)
        mirrored = {mapping[i] for i in re.findall(r"#([\w-]+)", rule.group(1))}
        self.assertEqual(mirrored, POINTING)


class NoEmoji(unittest.TestCase):
    """Rule A: no emoji in the menus' CSS content or in the menu strings Sadim owns."""

    def test_css_content(self):
        for path in (TOKENS, BROWSER):
            for selector, body in css_rules(path.read_text(encoding="utf-8")):
                for value in re.findall(r"content:\s*([^;]+);", body):
                    self.assertIsNone(EMOJI.search(value), (path.name, selector))

    def test_menu_strings(self):
        for path in (
            REPO / "features/locales/en-US/features.ftl",
            REPO / "features/locales/ar/features.ftl",
            REPO / "tabs/locales/en-US/sadim-tabs.ftl",
            REPO / "tabs/locales/ar/sadim-tabs.ftl",
            REPO / "extensions/wasl/extension/_locales/en/messages.json",
            REPO / "extensions/wasl/extension/_locales/ar/messages.json",
        ):
            if path.exists():
                self.assertIsNone(EMOJI.search(path.read_text(encoding="utf-8")), path)


    def test_profiles_row_starts_its_run(self):
        """The Profiles row is the first row under the tiles, and it starts a run there.

        The tiles are drawn above it by order: -1, not by standing above it in the document, so the run rule keyed on
        a toolbarseparator before the row never reaches it: its previous sibling is the account row, hidden when nobody
        is signed in. Measured in a window (2026-12-30, the owner's crop of the menu): the row met the tiles flush with
        a flat top, and with this rule the gap is 4 px and the corner 10 px, the same as any other run's first row.
        """
        css = BROWSER.read_text(encoding="utf-8")
        rule = re.search(
            r"> :is\(#appMenu-empty-profiles-button, #appMenu-profiles-button\):not\(\[hidden\]\) \{\s*"
            r"margin-block-start: 4px;\s*"
            r"&::before \{\s*inset-block-start: -4px;\s*"
            r"border-start-start-radius: 10px;\s*"
            r"border-start-end-radius: 10px;",
            css,
        )
        self.assertIsNotNone(rule, "the Profiles row takes the run's 4 px gap and 10 px top corners")
        # The same numbers as the separator rule, so the two cannot drift apart
        self.assertIn("toolbarseparator + &,\n      toolbarseparator + [hidden] + & {\n        margin-block-start: 4px;", css)


if __name__ == "__main__":
    unittest.main()
