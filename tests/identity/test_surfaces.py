# This Source Code Form is subject to the terms of the Mozilla Public
# License, v. 2.0. If a copy of the MPL was not distributed with this
# file, You can obtain one at http://mozilla.org/MPL/2.0/.
"""The browser's surfaces outside the toolbar and Arabic text that wraps (internal redesign notes, round 4).

theme/toolkit/themes/shared/sadim/surfaces.css and dialog.css, wired by
patches/0186-sadim-surfaces.patch: Wasl's shapes (no gradient, stripe or
glow; the owner's radii; logical properties), every colour behind the guard
that keeps a user theme and high contrast on Firefox's look, Arabic lines with
room, and the contrast of what they draw: text 4.5:1, controls and focus lines
3:1. They read the repository only. Run them with
  python3 -m unittest discover -s tests/identity -v
"""

import re
import unittest

from test_identity import REPO, added_lines, contrast, mix, token

SADIM = REPO / "theme/toolkit/themes/shared/sadim"
GUARD = "@media not ((forced-colors) or (prefers-contrast)) {"


def css(name):
    return re.sub(r"/\*.*?\*/", "", (SADIM / name).read_text(encoding="utf-8"), flags=re.S)


def block_after(text, head):
    """The body of the first rule whose selector ends with head, up to its matching brace."""
    start = text.index(head) + len(head)
    depth, i = 1, start
    while depth:
        depth += {"{": 1, "}": -1}.get(text[i], 0)
        i += 1
    return text[start : i - 1]


def steel_token(name):
    """A light-dark() pair surfaces.css sets for the steel primary, as two RGB tuples. Written as
    var(--sadim-primary..., light-dark(...)), the token from tokens.css, which must match the fallback."""
    match = re.search(
        re.escape(name) + r": (?:var\((--sadim-[a-z-]+), )?light-dark\(#([0-9a-f]{6}), #([0-9a-f]{6})\)\)?;", css("surfaces.css")
    )
    ref, light, dark = match.groups()
    fallback = tuple(tuple(int(h[i : i + 2], 16) for i in (0, 2, 4)) for h in (light, dark))
    if ref:
        assert token(ref) == fallback, (name, ref)
    return fallback


def rgba_token(name):
    """A light-dark() pair of rgb(r g b / a) values from tokens.css."""
    tokens = (SADIM / "tokens.css").read_text(encoding="utf-8")
    found = re.search(rf"{name}: light-dark\(rgb\(([\d ]+) / ([\d.]+)\), rgb\(([\d ]+) / ([\d.]+)\)\);", tokens)
    if not found:
        raise AssertionError(f"{name} is not a light-dark() pair of rgb() colours")
    light, la, dark, da = found.groups()
    return (tuple(map(int, light.split())), float(la)), (tuple(map(int, dark.split())), float(da))


def over(colour, ground):
    rgb, alpha = colour
    return mix(rgb, ground, alpha)


class Wiring(unittest.TestCase):
    PATCH = REPO / "patches/0186-sadim-surfaces.patch"

    def test_surfaces_load_after_the_tokens_in_every_window(self):
        patch = self.PATCH.read_text(encoding="utf-8")
        self.assertIn(
            ' @import url("chrome://global/skin/sadim/tokens.css");\n+@import url("chrome://global/skin/sadim/surfaces.css");\n',
            patch,
        )
        self.assertIn("+++ b/toolkit/themes/shared/design-system/dist/tokens-platform.css", patch)

    def test_both_files_are_registered(self):
        added = "\n".join(added_lines(self.PATCH))
        for name in ("surfaces.css", "dialog.css"):
            self.assertRegex(added, rf"skin/classic/global/sadim/{re.escape(name)} +\(\.\./\.\./shared/sadim/{re.escape(name)}\)")
            self.assertTrue((SADIM / name).is_file(), name)

    def test_window_dialogs_link_the_button_sheet(self):
        added = "\n".join(added_lines(self.PATCH))
        self.assertIn('<html:link rel="stylesheet" href="chrome://global/skin/sadim/dialog.css"/>', added)
        # Only for a dialog in its own window: the subdialog branch keeps Firefox's in-content style
        self.assertIn("? this.inContentStyle", self.PATCH.read_text(encoding="utf-8"))


class Shapes(unittest.TestCase):
    """Wasl's design language (owner, 2026-12-12): tone not lines, the owner's radii, no gradient or glow; buttons and
    fields keep Firefox's radii, never a pill (SaqrCorp/Wasl docs/research/2026-12-15-ui-ux.md, Sadim row 4)."""

    FILES = ("surfaces.css", "dialog.css")

    def test_no_gradient_glow_or_stripe(self):
        for name in self.FILES:
            text = css(name)
            self.assertNotRegex(text, r"gradient\(", name)
            self.assertNotRegex(text, r"box-shadow: (?!none)", name)
            self.assertNotRegex(text, r"border-inline-start: \d+px solid (?!transparent)", name)

    def test_radii(self):
        # 8, 12, 24 and 28 px; circles; 4 px for a checkbox, as a page's checkbox (form-controls.md); Firefox's button
        # radius for buttons. No pills.
        allowed = {"4px", "8px", "12px", "24px", "28px", "50%", "var(--button-border-radius)"}
        for name in self.FILES:
            for value in re.findall(r"border-radius: ([^;]+);", css(name)):
                self.assertIn(value, allowed, name)

    def test_logical_properties_only(self):
        physical = r"\b(margin|padding|border)-(left|right|top|bottom)\b|\b(left|right|top|bottom): |text-align: (left|right)|float: (left|right)"
        for name in self.FILES:
            self.assertNotRegex(css(name), physical, name)

    def test_colours_sit_behind_the_guard(self):
        # Before the guard only the Arabic line height: the face, not a colour
        for name in self.FILES:
            text = css(name)
            self.assertIn(GUARD, text, name)
            before = text.split(GUARD, 1)[0]
            self.assertNotRegex(before, r"color|background|border|fill|outline|var\(--sadim-(?!font)", name)
        surfaces = css("surfaces.css")
        guarded = block_after(surfaces, GUARD)
        # Each top-level rule inside the guard names the default theme, or a shadow host that cannot see the root
        for selector in re.findall(r"^  ([^\s{}][^{}]*?) \{$", guarded, re.M):
            for part in selector.split(",\n"):
                part = part.strip().rstrip(",")
                self.assertTrue(part.startswith(":root:not([lwtheme])") or part.startswith(":host("), part)

    def test_infobar_loses_mozillas_stripe(self):
        rule = block_after(css("surfaces.css"), 'notification-message:is(.infobar, [message-bar-type="infobar"]) {')
        self.assertRegex(rule, r"&::before \{\s*display: none;")
        self.assertIn("box-shadow: none;", rule)
        self.assertIn("--message-bar-border-color: transparent;", rule)
        self.assertIn("--message-bar-border-radius: 12px;", rule)

    def test_dialog_buttons_keep_firefoxs_shape_with_a_steel_default(self):
        # Primary buttons are steel (owner, 2026-12-13), in a window dialog and on every surface surfaces.css draws
        text = css("dialog.css")
        rule = block_after(text, "button[dlgtype] {")
        self.assertIn("border-radius: var(--button-border-radius);", rule)
        self.assertRegex(rule, r"&\[default\] \{\s*background-color: var\(--button-background-color-primary\);")
        self.assertIn("--button-background-color-primary: var(--sadim-steel);", block_after(text, ":host {"))
        surfaces = css("surfaces.css")
        primary = block_after(surfaces, ":host(screenshots-buttons) {\n    --button-background-color-primary")
        for head in ("--button-background-color-primary", "--button-text-color-primary"):
            self.assertIn(head, primary)
        self.assertIn("--button-background-color-primary: var(--sadim-steel);", surfaces)
        self.assertIn(":root:not([lwtheme]):is([subdialog], #commonDialogWindow),", surfaces)
        self.assertIn(":root:not([lwtheme]) :is(popupnotification, notification-message, #unified-extensions-discover-extensions),", surfaces)


class ArabicLines(unittest.TestCase):
    """IBM Plex Sans Arabic at 130% with Sora's ascent and descent needs room when it wraps."""

    def test_the_cause_is_still_there(self):
        # If the face's metrics change, the line height below may no longer be needed, or enough
        tokens = (SADIM / "tokens.css").read_text(encoding="utf-8")
        self.assertEqual(tokens.count("size-adjust: 130%;"), 3)
        self.assertEqual(tokens.count("ascent-override: 75%;"), 3)

    def test_wrapped_chrome_text_gets_room(self):
        text = css("surfaces.css")
        rule = block_after(text, ":root:is(:-moz-locale-dir(rtl), :lang(ar)) {")
        for selector in (
            ":where(description, p):not([value], [crop])",
            ".popup-notification-description",
            "#infoTitle",
            "#infoBody",
            ".alertText",
            "notification-message",
            "moz-message-bar",
        ):
            self.assertIn(selector, rule)
        self.assertIn("line-height: 1.6;", rule)
        # Outside the colour guard: the overlap is the same in high contrast
        self.assertLess(text.index(":root:is(:-moz-locale-dir(rtl)"), text.index(GUARD))

    def test_pages_already_have_room(self):
        content = (SADIM / "content.css").read_text(encoding="utf-8")
        # At least 1.6; content.css sets 2.2 since the Arabic face is drawn at size-adjust 130% (PR #42)
        found = re.search(r":root:dir\(rtl\) body \{\s*line-height: ([0-9.]+);", content)
        self.assertIsNotNone(found)
        self.assertGreaterEqual(float(found.group(1)), 1.6)


class Contrast(unittest.TestCase):
    """Round 4's table (internal redesign notes): text 4.5:1, controls and focus lines 3:1, in light and dark."""

    def pairs(self, *names):
        return list(zip(*(token(n) for n in names)))

    def test_text_on_every_surface(self):
        for text_name in ("--sadim-text", "--sadim-text-muted"):
            for ground in ("--sadim-page", "--sadim-deck", "--sadim-raised", "--sadim-frame"):
                for scheme, (fg, bg) in enumerate(self.pairs(text_name, ground)):
                    self.assertGreaterEqual(contrast(fg, bg), 4.5, (text_name, ground, scheme))

    def test_text_on_the_chosen_tint(self):
        # Page Info's chosen section and the Library's chosen row: the accent's tint over the page or the deck
        for scheme, tint in enumerate(rgba_token("--sadim-selected")):
            for ground in ("--sadim-page", "--sadim-deck"):
                bg = over(tint, token(ground)[scheme])
                self.assertGreaterEqual(contrast(token("--sadim-text")[scheme], bg), 4.5, (ground, scheme))

    def test_find_bar_states(self):
        # Not found: 16% danger into the page; the match flash: 20% accent into the page
        for scheme in (0, 1):
            page, text = token("--sadim-page")[scheme], token("--sadim-text")[scheme]
            for name, share in (("--sadim-danger", 0.16), ("--sadim-accent", 0.20)):
                self.assertGreaterEqual(contrast(text, mix(token(name)[scheme], page, share)), 4.5, (name, scheme))
            # The focused field's 1 px steel line on the page
            self.assertGreaterEqual(contrast(token("--sadim-focus")[scheme], page), 3, scheme)

    def test_controls(self):
        for scheme in (0, 1):
            raised = token("--sadim-raised")[scheme]
            # A checkbox or radio at rest: the strong line on the raised tone and on the page
            for ground in ("--sadim-raised", "--sadim-page", "--sadim-deck"):
                self.assertGreaterEqual(contrast(token("--sadim-line-strong")[scheme], token(ground)[scheme]), 3, (ground, scheme))
            # On: the violet box on the raised tone, its check on the violet
            self.assertGreaterEqual(contrast(token("--sadim-accent")[scheme], raised), 3, scheme)
            self.assertGreaterEqual(contrast(token("--sadim-on-accent")[scheme], token("--sadim-accent")[scheme]), 3, scheme)
            # The focus line around a control, on every surface it sits on
            for ground in ("--sadim-raised", "--sadim-page", "--sadim-deck", "--sadim-frame"):
                self.assertGreaterEqual(contrast(token("--sadim-focus")[scheme], token(ground)[scheme]), 3, (ground, scheme))
            # A critical bar's icon and a window dialog's error icon
            self.assertGreaterEqual(contrast(token("--sadim-danger")[scheme], raised), 3, scheme)

    def test_buttons(self):
        for scheme in (0, 1):
            text, muted, raised = (token(n)[scheme] for n in ("--sadim-text", "--sadim-muted", "--sadim-raised"))
            steel = steel_token("--sadim-steel")[scheme]
            on_steel = steel_token("--sadim-on-steel")[scheme]
            # The tonal button
            self.assertGreaterEqual(contrast(text, muted), 4.5, scheme)
            # The steel default: its words at rest, on hover and pressed, and the button against the raised dialog
            for name in ("--sadim-steel", "--sadim-steel-hover", "--sadim-steel-active"):
                self.assertGreaterEqual(contrast(on_steel, steel_token(name)[scheme]), 4.5, (name, scheme))
            self.assertGreaterEqual(contrast(steel, raised), 3, scheme)
            # The steel is the mark's: #3a5a7a on light
            if scheme == 0:
                self.assertEqual(steel, (0x3A, 0x5A, 0x7A))

    def test_picture_in_picture(self):
        # The player is dark in both schemes: tokens.css's dark values, written out in surfaces.css
        text = css("surfaces.css")
        rule = block_after(text, ':root:not([lwtheme])[windowtype="Toolkit:PictureInPicture"] {')
        raised, light_text, focus = token("--sadim-raised")[1], token("--sadim-text")[1], token("--sadim-focus")[1]
        self.assertIn("background: #222328;", rule)
        self.assertIn("color: #ececee;", rule)
        self.assertIn("outline: 2px solid #899caf;", rule)
        self.assertEqual(raised, (0x22, 0x23, 0x28))
        self.assertEqual(light_text, (0xEC, 0xEC, 0xEE))
        self.assertEqual(focus, (0x89, 0x9C, 0xAF))
        self.assertGreaterEqual(contrast(light_text, raised), 4.5)
        # The corner buttons' white icon on the 60% scrim over black video, and the focus line on it
        scrim = mix((13, 13, 22), (0, 0, 0), 0.6)
        self.assertGreaterEqual(contrast(light_text, scrim), 4.5)
        self.assertGreaterEqual(contrast(focus, scrim), 3)


if __name__ == "__main__":
    unittest.main()
