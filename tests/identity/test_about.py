# This Source Code Form is subject to the terms of the Mozilla Public
# License, v. 2.0. If a copy of the MPL was not distributed with this
# file, You can obtain one at http://mozilla.org/MPL/2.0/.
"""Static checks for the About window (Help, About Sadim).

The window's sheet (branding/sadim/content/aboutDialog.css) draws it on Sadim's tokens; patches/0040 and
patches/0172 give it Sadim's links, the wordmark as text and a translated "Extended Support Release"; the overlays
in l10n/<locale>/browser/browser/ and Sadim's own sadim/aboutDialog.ftl hold its words. Repository only: no Firefox
source, no network, no build. Run with
  python3 -m unittest discover -s tests/identity -v
"""

import re
import unittest

from test_identity import REPO, SAQR_COLOURS, added_lines, arabic_scale, contrast, token

CSS = REPO / "branding/sadim/content/aboutDialog.css"
PATCH = REPO / "patches/0172-sadim-about-dialog.patch"
LINKS = REPO / "patches/0040-about-dialog-links.patch"
OVERLAY = "l10n/{}/browser/browser/aboutDialog.ftl"
SADIM_FTL = "l10n/{}/browser/browser/sadim/aboutDialog.ftl"

# Firefox's blues (Photon and the design system's accent), never in Sadim's window.
FIREFOX_BLUE = re.compile(r"0060df|0061e0|0250bb|00ddff|80ebff|AccentColor\b", re.IGNORECASE)


def removed_lines(patch):
    return [l[1:] for l in patch.read_text(encoding="utf-8").splitlines() if l.startswith("-") and not l.startswith("---")]


def messages(path):
    """Each message id in a Fluent file with its whole text (value, attributes and variants)."""
    found, current = {}, None
    for line in path.read_text(encoding="utf-8").splitlines():
        m = re.match(r"^(-?[A-Za-z][\w-]*)\s*=(.*)$", line)
        if m:
            current = m.group(1)
            found[current] = m.group(2)
        elif current and line[:1] in (" ", "\t"):
            found[current] += "\n" + line
        elif not line.strip() or line.startswith("#"):
            current = None if line.startswith("#") else current
    return found


class Surfaces(unittest.TestCase):
    """Text, muted text and links meet 4.5:1 on the page and the deck, in light and dark (WCAG 2.2 1.4.3)."""

    def test_the_sheet_uses_the_tokens(self):
        css = CSS.read_text(encoding="utf-8")
        for name in ("--sadim-page", "--sadim-deck", "--sadim-text", "--sadim-text-muted", "--sadim-accent",
                     "--sadim-focus", "--sadim-primary", "--sadim-on-primary", "--sadim-line"):
            self.assertIn(f"var({name})", css, name)

    def test_text_on_both_surfaces(self):
        for surface in ("--sadim-page", "--sadim-deck"):
            for fg in ("--sadim-text", "--sadim-text-muted", "--sadim-accent", "--sadim-accent-hover"):
                for scheme, (a, b) in zip(("light", "dark"), zip(token(fg), token(surface))):
                    self.assertGreaterEqual(contrast(a, b), 4.5, f"{fg} on {surface}, {scheme}")

    def test_button_focus_and_icon(self):
        for scheme in (0, 1):
            on, accent = token("--sadim-on-primary")[scheme], token("--sadim-primary")[scheme]
            self.assertGreaterEqual(contrast(on, accent), 4.5, f"button label, scheme {scheme}")
            for bg in ("--sadim-page", "--sadim-deck"):
                surface = token(bg)[scheme]
                self.assertGreaterEqual(contrast(token("--sadim-focus")[scheme], surface), 3, f"focus on {bg}")
                self.assertGreaterEqual(contrast(accent, surface), 3, f"button on {bg}")
                self.assertGreaterEqual(contrast(token("--sadim-success")[scheme], surface), 3, f"check on {bg}")

    def test_focus_is_a_2px_line(self):
        # Owner, 2026-12-15: focus is 2 px, as in Saqr Tech's other products
        css = CSS.read_text(encoding="utf-8")
        self.assertEqual(css.count("outline: 2px solid var(--sadim-focus);"), 2)
        self.assertNotRegex(css, r"outline: (1|[3-9])px")

    def test_colours_only_outside_high_contrast(self):
        css = CSS.read_text(encoding="utf-8")
        head, colours = css.split("@media not ((forced-colors) or (prefers-contrast)) {", 1)
        self.assertNotIn("var(--sadim-", head)
        self.assertIn(":root:not([lwtheme])", colours)

    def test_no_saqr_colour_or_firefox_blue(self):
        files = [CSS, PATCH, LINKS] + [REPO / p.format(l) for p in (OVERLAY, SADIM_FTL) for l in ("en-US", "ar")]
        for f in files:
            text = f.read_text(encoding="utf-8")
            self.assertIsNone(SAQR_COLOURS.search(text), f)
            self.assertIsNone(FIREFOX_BLUE.search(text), f)


class Identity(unittest.TestCase):
    """The gradient mark beside the wordmark as text (internal identity notes row I14); no wordmark image."""

    def test_mark_and_wordmark(self):
        css = CSS.read_text(encoding="utf-8")
        self.assertIn('url("chrome://branding/content/about-logo.svg")', css)
        self.assertNotIn("about-wordmark.svg", css)
        self.assertRegex(css, r"#rightBox \{\s*background: none;")
        self.assertRegex(css, r'#sadimWordmark \{[^}]*font-family: "Sora", "IBM Plex Sans Arabic"[^}]*font-weight: 600;')
        self.assertRegex(css, r":-moz-locale-dir\(rtl\) \{\s*font-weight: 700;")
        added = "\n".join(added_lines(PATCH))
        self.assertIn('<label id="sadimWordmark" data-l10n-id="sadim-about-wordmark"/>', added)
        for locale in ("en-US", "ar"):
            ftl = messages(REPO / SADIM_FTL.format(locale))
            self.assertEqual(ftl["sadim-about-wordmark"].strip(), "{ -brand-short-name }", locale)

    def test_css_is_logical(self):
        css = CSS.read_text(encoding="utf-8")
        self.assertNotRegex(css, r"(margin|padding|border)-(left|right)\b|\b(left|right):|text-align: (left|right)")


class Strings(unittest.TestCase):
    """Every word is translated, the release line too, and the channel is described in words."""

    def test_release_label_has_an_l10n_id(self):
        added, removed = "\n".join(added_lines(PATCH)), "\n".join(removed_lines(PATCH))
        self.assertIn('<label id="release" hidden="true" data-l10n-id="sadim-about-release-esr"/>', added)
        self.assertIn("Extended Support Release", removed)
        self.assertNotIn("Extended Support Release", added)
        self.assertIn('<html:link rel="localization" href="browser/sadim/aboutDialog.ftl"/>', added)
        en = messages(REPO / SADIM_FTL.format("en-US"))
        ar = messages(REPO / SADIM_FTL.format("ar"))
        self.assertEqual(en["sadim-about-release-esr"].strip(), "Extended Support Release")
        self.assertEqual(set(en), set(ar))
        self.assertNotRegex(ar["sadim-about-release-esr"], r"[A-Za-z]")

    def test_channel_in_words(self):
        for locale in ("en-US", "ar"):
            text = messages(REPO / OVERLAY.format(locale))["aboutdialog-channel-description"]
            for variant in ("[test]", "[beta]", "[nightly]", "*[other]"):
                self.assertIn(variant, text, locale)
            # The raw channel name never shows: no placeable of $channel inside a variant.
            self.assertEqual(text.count("$channel"), 1, locale)

    def test_arabic_has_no_latin_but_brands_and_numbers(self):
        allowed = re.compile(r"\bMozilla\b|\bFirefox\b")
        for path in (REPO / OVERLAY.format("ar"), REPO / SADIM_FTL.format("ar")):
            for ident, text in messages(path).items():
                words = re.sub(r"\{[^}]*\}|<[^>]*>|\[[a-z]+\]|\.(label|accesskey)\s*=", " ", text)
                words = allowed.sub(" ", words)
                self.assertNotRegex(words, r"[A-Za-z]", f"{path.name}: {ident}")

    def test_version_line_says_version(self):
        en = messages(REPO / OVERLAY.format("en-US"))
        ar = messages(REPO / OVERLAY.format("ar"))
        for ident in ("aboutDialog-version", "aboutDialog-version-nightly", "aboutdialog-version-arch",
                      "aboutdialog-version-arch-nightly"):
            self.assertTrue(en[ident].strip().startswith("Version { $version }"), ident)
            self.assertTrue(ar[ident].strip().startswith(f"الإصدار {FSI}{{ $version }}{PDI}"), ident)


FSI, PDI = "\u2068", "\u2069"
# Placeables whose value is Latin (or digits and dashes Firefox may join with Latin) in the About window.
LATIN_PLACEABLES = re.compile(r"\{\s*\$(version|arch|isodate|displayUrl|transfer)\s*\}")
# A Latin run: words and dotted numbers with the spaces, dots and dashes between them. Plain whole numbers such as
# "64" are not runs: Arabic text carries them in order.
LATIN_RUN = re.compile(r"[A-Za-z0-9\x00][A-Za-z0-9\x00 .\-]*[A-Za-z0-9\x00]|[A-Za-z\x00]")


def arabic_about_strings():
    """Every Arabic message the About window shows, with its file name."""
    for path in (REPO / OVERLAY.format("ar"), REPO / SADIM_FTL.format("ar")):
        for ident, text in messages(path).items():
            yield f"{path.name}: {ident}", text
    yield "brand.ftl: trademarkInfo", messages(REPO / "branding/sadim/locales/ar/brand.ftl")["trademarkInfo"]


def unisolated_latin(text):
    """The Latin runs in an Arabic message that are not between U+2068 and U+2069."""
    text = LATIN_PLACEABLES.sub("\x00", text)  # a Latin placeable counts as Latin text
    text = re.sub(r"\{[^{}]*->", " ", text)  # a selector's head
    text = re.sub(r"\{[^{}]*\}|<[^>]*>|\*?\[[a-z]+\]|^\s*\.[a-z]+\s*=", " ", text, flags=re.MULTILINE)
    bad = []
    for m in LATIN_RUN.finditer(text):
        run = m.group(0)
        if not re.search(r"[A-Za-z\x00]|\d\.\d", run):
            continue
        before, after = text[m.start() - 1 : m.start()], text[m.end() : m.end() + 1]
        if before != FSI or after != PDI:
            bad.append(run.replace("\x00", "{$...}"))
    return bad


class Version(unittest.TestCase):
    """The window shows Sadim's version without "esr" (owner, 2026-12-13); the build keeps it, so it stays an ESR build."""

    def test_the_window_drops_esr(self):
        added, removed = "\n".join(added_lines(PATCH)), "\n".join(removed_lines(PATCH))
        self.assertIn("version: AppConstants.MOZ_APP_VERSION_DISPLAY,", removed)
        self.assertIn('version: AppConstants.MOZ_APP_VERSION_DISPLAY.replace(/esr$/, ""),', added)
        for display, shown in (("153.9.0.1esr", "153.9.0.1"), ("153.9.0.1b2esr", "153.9.0.1b2"), ("153.9.0.1a0esr", "153.9.0.1a0")):
            self.assertEqual(re.sub(r"esr$", "", display), shown)

    def test_the_build_keeps_esr(self):
        script = (REPO / "scripts/sadim-version.py").read_text(encoding="utf-8")
        # The suffix is a named constant, so the display version cannot drift
        # away from "esr" by an edit somewhere else (release-names.json names
        # the version a reader sees; the build's display version still ends in
        # esr, which is what keeps MOZ_ESR on).
        self.assertIn('ESR_SUFFIX = "esr"', script)
        self.assertIn("return name + ESR_SUFFIX", script)
        self.assertIn('"display": display_version(version)', script)


class Bidi(unittest.TestCase):
    """Arabic lines keep their order and their room (owner's rule C, 2026-12-13)."""

    def test_every_latin_run_in_arabic_is_isolated(self):
        bad = [f"{where}: {run!r}" for where, text in arabic_about_strings() for run in unisolated_latin(text)]
        self.assertEqual(bad, [], "Latin runs without U+2068/U+2069 in the Arabic About window:\n" + "\n".join(bad))
        for where, text in arabic_about_strings():
            self.assertEqual(text.count(FSI), text.count(PDI), where)

    def test_the_check_finds_a_bare_run(self):
        self.assertEqual(unisolated_latin("برخصة Mozilla العامة 2.0"), ["Mozilla", "2.0"])
        self.assertEqual(unisolated_latin("الإصدار { $version } (64 بت)"), ["{$...}"])
        self.assertEqual(unisolated_latin(f"لـ {FSI}Mozilla Firefox{PDI} التي (64 بت)"), [])

    def test_no_access_key_underline_in_arabic(self):
        ar = messages(REPO / OVERLAY.format("ar"))
        for ident in ("update-checkForUpdatesButton", "update-updateButton"):
            self.assertIn(".label", ar[ident], ident)
            # Empty, not missing: the build drops a message that lacks an attribute the English has
            # (tests/identity/test_l10n.py).
            self.assertIn('.accesskey = { "" }', ar[ident], ident)

    def test_arabic_lines_have_room(self):
        css = CSS.read_text(encoding="utf-8")
        m = re.search(r"#aboutDialog:-moz-locale-dir\(rtl\)[^{]*\{\s*line-height: ([\d.]+);", css)
        self.assertIsNotNone(m)
        # Plex Arabic shows its letters at its size-adjust (tokens.css); the line is 1.6 to 1.8 of that.
        self.assertTrue(1.6 <= float(m.group(1)) / arabic_scale() <= 1.8, m.group(1))
        self.assertRegex(css, r"#aboutDialog \{\s*font-size: 13px;\s*line-height: 1\.5;")

    def test_no_emoji_or_dashes(self):
        emoji = re.compile("[\u2600-\u27bf\U0001f000-\U0001faff\ufe0f]")
        files = [CSS] + [REPO / p.format(l) for p in (OVERLAY, SADIM_FTL) for l in ("en-US", "ar")]
        for f in files:
            text = f.read_text(encoding="utf-8")
            self.assertIsNone(emoji.search(text), f)
            self.assertNotRegex(text, "[\u2013\u2014]", f)

    def test_status_icons_are_saqr_icons_and_still(self):
        css = CSS.read_text(encoding="utf-8")
        self.assertRegex(css, r'#updateIcon:is\(\.checkingForUpdates, \.downloading, \.applying, \.restarting\) \{\s*'
                              r'content: url\("chrome://global/skin/icons/reload\.svg"\);')
        self.assertNotIn('loading.svg")', css)
        for name in ("check", "reload"):
            self.assertIn("Saqr Icons", (REPO / f"theme/toolkit/themes/shared/icons/{name}.svg").read_text(encoding="utf-8"))


class Links(unittest.TestCase):
    """Sadim's links only: no Mozilla terms of use, and the licence and privacy links stay."""

    def test_no_mozilla_terms(self):
        for patch in (LINKS, PATCH):
            added = "\n".join(added_lines(patch))
            self.assertNotIn("mozilla.org/about/legal/terms", added, patch.name)
            self.assertNotIn("bottom-links-terms", added, patch.name)
        self.assertIn("https://www.mozilla.org/about/legal/terms/firefox/", "\n".join(removed_lines(LINKS)))

    def test_licence_privacy_and_trademark_stay(self):
        added = "\n".join(added_lines(LINKS))
        self.assertIn('href="about:preferences#privacy" data-l10n-id="bottom-links-privacy"', added)
        self.assertNotIn("about:license", "\n".join(removed_lines(LINKS) + removed_lines(PATCH)))
        for locale in ("en-US", "ar"):
            brand = messages(REPO / f"branding/sadim/locales/{locale}/brand.ftl")
            self.assertIn("Mozilla", brand["trademarkInfo"], locale)
        self.assertNotRegex(CSS.read_text(encoding="utf-8"), r"#(trademark|bottomBox|bottomLinks?)[^{]*\{[^}]*display: none")

    def test_the_source_link_is_there(self):
        # MPL 2.0 section 3.2: the About window has to say how to obtain the source (patches/0207).
        added = "\n".join(added_lines(REPO / "patches/0207-sadim-about-source.patch"))
        self.assertIn('data-l10n-id="sadim-about-source"', added)
        for locale in ("en-US", "ar"):
            strings = messages(REPO / f"l10n/{locale}/browser/browser/sadim/aboutDialog.ftl")
            self.assertIn("sadim-about-source", strings, locale)

    def test_help_link_to_mozilla_support_is_hidden(self):
        # Firefox's help link opens app.support.baseURL (support.mozilla.org); Sadim has no help site yet.
        self.assertRegex(CSS.read_text(encoding="utf-8"), r"#aboutDialogHelpLink \{\s*display: none;")


if __name__ == "__main__":
    unittest.main()
