# This Source Code Form is subject to the terms of the Mozilla Public
# License, v. 2.0. If a copy of the MPL was not distributed with this
# file, You can obtain one at http://mozilla.org/MPL/2.0/.
"""Static checks for the connection and certificate error pages (about:neterror, about:certerror), the VPN kill
switch's page among them: the error-page block of theme/toolkit/themes/shared/sadim/content.css and the neterror
string overlays. They read the repository only. Run them with
  python3 -m unittest discover -s tests/identity -v
"""

import re
import unittest

from test_identity import REPO, SAQR_COLOURS, contrast, token

CSS = REPO / "theme/toolkit/themes/shared/sadim/content.css"
PAGE = ':root:not([lwtheme]):has(link[href="chrome://global/skin/aboutNetError.css"])'
FTL = ("toolkit/toolkit/neterror/netError.ftl", "toolkit/toolkit/neterror/certError.ftl")
ENTRY = re.compile(r"^(-?[A-Za-z][A-Za-z0-9_-]*)[ \t]*=", re.MULTILINE)


def block():
    """The error-page block of content.css, from its comment to the end of its media query."""
    css = CSS.read_text(encoding="utf-8")
    start = css.index(" * The connection and certificate error pages")
    end = css.index(":host(net-error-card) #certificateErrorDebugInformation", start)
    return css[start : css.index("\n}\n", end) + 3]


def pair(name):
    """A --sadim-errpage-* colour's light and dark values, as (r, g, b) tuples; var(--sadim-x) reads tokens.css."""
    whole = re.search(rf"{name}: var\((--sadim-[a-z-]+)\);", block())
    if whole:
        return token(whole.group(1))
    found = re.search(rf"{name}: light-dark\((#[0-9a-f]{{6}}), (#[0-9a-f]{{6}})\);", block())
    if not found:
        raise AssertionError(f"{name} is not a light-dark() pair of hex colours")
    return tuple(tuple(int(c[i : i + 2], 16) for i in (1, 3, 5)) for c in found.groups())


def declared(css, prop):
    found = re.search(rf"^\s*{re.escape(prop)}: ([^;]+);", css, re.MULTILINE)
    return found and found.group(1)


class ErrorPageColours(unittest.TestCase):
    """Text 4.5:1 and controls 3:1, in light and dark, on the card the page draws."""

    def setUp(self):
        self.css = block()
        self.card = pair("--sadim-errpage-card")
        self.canvas = pair("--sadim-errpage-canvas")
        self.row = pair("--sadim-errpage-row")

    def test_the_page_uses_these_colours(self):
        self.assertIn(PAGE, self.css)
        self.assertEqual(declared(self.css, "--background-color-canvas"), "var(--sadim-errpage-canvas)")
        self.assertEqual(declared(self.css, "background-color"), "var(--sadim-errpage-canvas)")
        self.assertEqual(declared(self.css, "--button-background-color-primary"), "var(--sadim-primary)")
        self.assertEqual(declared(self.css, "--button-text-color-primary"), "var(--sadim-on-primary)")
        self.assertEqual(declared(self.css, "--button-background-color"), "var(--sadim-muted)")
        self.assertEqual(declared(self.css, "--button-border-color"), "var(--sadim-line-strong)")
        self.assertEqual(declared(self.css, "--link-color"), "var(--sadim-accent)")
        self.assertEqual(declared(self.css, "--focus-outline-color"), "var(--sadim-focus)")
        self.assertIn("background-color: var(--sadim-errpage-card);", self.css)
        self.assertIn("background-color: var(--sadim-errpage-row);", self.css)

    def test_card_text_and_muted_text(self):
        for scheme in (0, 1):
            for surface in (self.card[scheme], self.row[scheme]):
                self.assertGreaterEqual(contrast(token("--sadim-text")[scheme], surface), 4.5, scheme)
                self.assertGreaterEqual(contrast(token("--sadim-text-muted")[scheme], surface), 4.5, scheme)
                # Links are text in the accent
                self.assertGreaterEqual(contrast(token("--sadim-accent")[scheme], surface), 4.5, scheme)

    def test_primary_button_words_on_steel(self):
        for scheme in (0, 1):
            for fill in ("--sadim-primary", "--sadim-primary-hover", "--sadim-primary-active"):
                self.assertGreaterEqual(contrast(token("--sadim-on-primary")[scheme], token(fill)[scheme]), 4.5, (fill, scheme))
            # The steel fill is the primary button's edge
            for surface in (self.card[scheme], self.row[scheme]):
                self.assertGreaterEqual(contrast(token("--sadim-primary")[scheme], surface), 3, scheme)

    def test_secondary_button_words_and_edge(self):
        for scheme in (0, 1):
            muted = token("--sadim-muted")[scheme]
            self.assertGreaterEqual(contrast(token("--sadim-text")[scheme], muted), 4.5, scheme)
            # The muted fill alone is about 1.1:1 on the card, so the 1 px control line is the edge
            self.assertLess(contrast(muted, self.card[scheme]), 3, scheme)
            for surface in (self.card[scheme], self.row[scheme], muted):
                self.assertGreaterEqual(contrast(token("--sadim-line-strong")[scheme], surface), 3, scheme)
        self.assertIn("border: 1px solid var(--sadim-line-strong);", self.css)

    def test_card_edge(self):
        # The card is one tone off the canvas (about 1.1:1) with no line, as Settings' cards: the title and words on it
        # show where it is, so its edge is not the only cue and 3:1 does not apply (WCAG 2.2 1.4.11). Keep it a tone
        # step: no line, no shadow, and never the canvas's own colour.
        for scheme in (0, 1):
            self.assertGreater(contrast(self.card[scheme], self.canvas[scheme]), 1.05, scheme)
            self.assertGreaterEqual(contrast(token("--sadim-text")[scheme], self.canvas[scheme]), 4.5, scheme)
        self.assertNotIn("box-shadow: 0", self.css)

    def test_focus_is_a_2px_steel_line(self):
        # Owner, 2026-12-15: focus is 2 px, as in Saqr Tech's other products
        self.assertEqual(declared(self.css, "--focus-outline-width"), "2px")
        for scheme in (0, 1):
            for surface in (self.card[scheme], self.row[scheme], self.canvas[scheme]):
                self.assertGreaterEqual(contrast(token("--sadim-focus")[scheme], surface), 3, scheme)


class ErrorPageShapes(unittest.TestCase):
    """One card, at most 640 px, 24 px radius, buttons in Firefox's shape: the round 3 page card (PR #41)."""

    def test_card(self):
        css = block()
        card = css[css.index("& net-error-card {") :].split("}", 1)[0]
        self.assertIn("inline-size: min(100%, 640px);", card)
        self.assertIn("border-radius: 24px;", card)
        self.assertNotIn("box-shadow", card)
        self.assertNotIn("border:", card)
        # Firefox's --button-border-radius (8 px), never a pill
        self.assertIsNone(declared(css, "--button-border-radius"))
        self.assertNotIn("999px", css)

    def test_the_shadow_dom_is_styled(self):
        css = block()
        # net-error-card's shadow root links aboutNetError.css, which imports this file through tokens-brand.css
        for rule in (":host(net-error-card) .img-container {", ":host(net-error-card) .advanced-container {"):
            self.assertIn(rule, css)
        # Sadim's illustration (docs/design/ILLUSTRATIONS.md) shows above the words, at the scenes' size
        self.assertIn("display: block;", css.split(":host(net-error-card) .img-container {", 1)[1].split("}", 1)[0])
        image = css.split(":host(net-error-card) .img-container > img {", 1)[1].split("}", 1)[0]
        self.assertIn("inline-size: 112px;", image)
        self.assertIn(":host(net-error-card) .img-container > img.no-connection {", css)

    def test_rules_keep_high_contrast_and_themes(self):
        # Every rule sits in one media query, which closes at the block's end; the page's rules also need no lwtheme
        rules = block().split("*/", 1)[1].strip()
        self.assertTrue(rules.startswith("@media not ((forced-colors) or (prefers-contrast)) {"))
        depth = 0
        for i, ch in enumerate(rules):
            depth += {"{": 1, "}": -1}.get(ch, 0)
            if depth == 0 and ch == "}":
                self.assertEqual(i, len(rules) - 1)
        self.assertNotIn(":root:has(", rules)

    def test_arabic_has_room(self):
        # Rule C: Arabic lines and button labels at 1.6 to 1.8 of the letters' size. IBM Plex Sans Arabic is drawn at
        # size-adjust 130% (tokens.css), so a line-height of N font sizes is N / 1.3 letter sizes.
        css = block()
        tokens = (REPO / "theme/toolkit/themes/shared/sadim/tokens.css").read_text(encoding="utf-8")
        self.assertIn("size-adjust: 130%;", tokens)
        text = re.search(r":host\(net-error-card\) h1:dir\(rtl\) \{\s*line-height: ([\d.]+);", css)
        button = re.search(r":host\(net-error-card\) moz-button:dir\(rtl\) \{\s*--button-padding: (\d+)px 16px;\s*line-height: ([\d.]+);", css)
        self.assertTrue(text and button)
        self.assertIn(":host(net-error-card) .container:dir(rtl),", css)
        for value in (float(text.group(1)), float(button.group(2))):
            self.assertGreaterEqual(value / 1.3, 1.6)
            self.assertLessEqual(value / 1.3, 1.8)
        self.assertGreaterEqual(int(button.group(1)), 6)

    def test_logical_properties_only(self):
        physical = re.compile(r"(?<![-\w])(?:margin|padding|border)-(?:left|right|top|bottom)\b|(?<![-\w])(?:left|right|width|height):")
        for line in block().split("*/", 1)[1].splitlines():
            self.assertIsNone(physical.search(line), line)


class ErrorPageArtwork(unittest.TestCase):
    """No Firefox illustration named in the CSS (the card shows Sadim's drawings, put over Firefox's files by
    branding/firefox-art.tsv) and no Saqr Tech colour; the older page keeps Sadim's plain mark."""

    def test_no_firefox_illustration(self):
        css = block()
        for name in ("illustrations/", "no-connection.svg", "security-error.svg", "kit-", "error-malformed-url.svg"):
            self.assertNotIn(name, css)

    def test_the_plain_mark_in_both_schemes(self):
        css = block()
        self.assertIn('url("chrome://global/skin/sadim/sadim-mark.svg")', css)
        self.assertIn('url("chrome://global/skin/sadim/sadim-mark-dark.svg")', css)
        for name in ("sadim-mark.svg", "sadim-mark-dark.svg"):
            self.assertTrue((REPO / "brand/sadim" / name).is_file(), name)

    def test_no_saqr_colour(self):
        self.assertIsNone(SAQR_COLOURS.search(block()))
        for locale in ("en-US", "ar"):
            for path in FTL:
                self.assertIsNone(SAQR_COLOURS.search((REPO / "l10n" / locale / path).read_text(encoding="utf-8")))

    def test_no_dashes(self):
        for text in [block()] + [(REPO / "l10n" / loc / p).read_text(encoding="utf-8") for loc in ("en-US", "ar") for p in FTL]:
            self.assertNotRegex(text, "[\u2013\u2014]")


class ErrorPageWords(unittest.TestCase):
    """The rewritten strings exist in both languages and keep Firefox's placeholders and access keys."""

    def messages(self, locale, path):
        text = (REPO / "l10n" / locale / path).read_text(encoding="utf-8")
        found = {}
        for m in ENTRY.finditer(text):
            rest = text[m.end() :]
            nxt = ENTRY.search(rest)
            found[m.group(1)] = rest[: nxt.start() if nxt else len(rest)]
        return found

    def test_same_ids_in_both_languages(self):
        for path in FTL:
            en, ar = self.messages("en-US", path), self.messages("ar", path)
            # The English button label changes case only; Arabic keeps Mozilla's
            missing = set(en) - set(ar) - {"neterror-try-again-button-2", "fp-cert-error-code"}
            self.assertEqual(missing, set(), path)
            self.assertEqual(set(ar) - set(en), set(), path)

    def test_placeholders_and_access_keys_kept(self):
        for locale in ("en-US", "ar"):
            for path in FTL:
                for ident, body in self.messages(locale, path).items():
                    if ident.startswith(("fp-neterror-offline-intro", "fp-neterror-net-timeout", "fp-certerror-intro")):
                        self.assertIn("<strong>{ $hostname }</strong>", body, (locale, ident))
                    if ident == "fp-certerror-override-exception-button-2":
                        self.assertIn("{ $hostname }", body, (locale, ident))
                    if ident.endswith("-button-2"):
                        self.assertIn(".accesskey =", body, (locale, ident))

    def test_latin_runs_in_arabic_are_isolated(self):
        # A literal Latin word in an Arabic message (VPN, Mozilla) sits between U+2068 and U+2069, so the sentence
        # keeps its order (BRIEF rule C). Placeables such as { $hostname } and { -brand-short-name } are isolated by
        # Fluent itself, and markup such as <strong> is not text.
        latin = re.compile(r"[A-Za-z][A-Za-z0-9]*(?: [A-Za-z][A-Za-z0-9]*)*")
        for path in FTL:
            for ident, body in self.messages("ar", path).items():
                text = re.sub(r"\{[^}]*\}|<[^>]*>|^\s*\.[a-z]+ =.*$|^#.*$", "", body, flags=re.MULTILINE)
                for m in latin.finditer(text):
                    before, after = text[m.start() - 1 : m.start()], text[m.end() : m.end() + 1]
                    self.assertEqual((before, after), ("\u2068", "\u2069"), (path, ident, m.group()))
        self.assertIn("\u2068VPN\u2069", self.messages("ar", FTL[0])["fp-neterror-vpn-error-title"])
        # Isolates come in pairs
        for path in FTL:
            text = (REPO / "l10n/ar" / path).read_text(encoding="utf-8")
            self.assertEqual(text.count("\u2068"), text.count("\u2069"), path)

    def test_arabic_says_tab_not_lisan(self):
        for path in FTL:
            text = (REPO / "l10n/ar" / path).read_text(encoding="utf-8")
            self.assertNotIn("لسان", text)

    def test_kill_switch_page_says_what_happened_and_what_to_do(self):
        en = self.messages("en-US", FTL[0])["fp-neterror-vpn-error-description"]
        ar = self.messages("ar", FTL[0])["fp-neterror-vpn-error-description"]
        self.assertIn("own network", en)
        self.assertIn("Try again", en)
        self.assertIn("شبكتك", ar)
        self.assertIn("حاول مجددًا", ar)


if __name__ == "__main__":
    unittest.main()
