# This Source Code Form is subject to the terms of the Mozilla Public
# License, v. 2.0. If a copy of the MPL was not distributed with this
# file, You can obtain one at http://mozilla.org/MPL/2.0/.
"""The private window's Arabic is written, not translated (row ف6).

Owner, 2026-12-21: "the private window's Arabic copy is machine-translated: «الكعكات» for cookies, and «كل نوافذ
الخاصة» is not grammatical. It is the first thing a reader sees in private mode and it tells them the product is
translated rather than written."

Mozilla's Arabic for these strings is a word-for-word pass, and `l10n/ar/browser/browser/aboutPrivateBrowsing.ftl`
overlays it. These tests read the repository only: they hold the words, the one-term-per-concept rule, and the fact
that an id in the overlay is an id the page shows. Whether each id still exists in Mozilla's file is not something
this can know without the l10n checkout - `scripts/apply-l10n.py` fails the build on a renamed id, and
`upstream-check.yml` runs that daily against the pinned source, so a rebase that renames one is caught there rather
than here.
  python3 -m unittest discover -s tests/identity -v
"""

import re
import unittest

from test_identity import REPO

OVERLAY = REPO / "l10n/ar/browser/browser/aboutPrivateBrowsing.ftl"
ENTRY = re.compile(r"^(-?[a-zA-Z][\w-]*)\s*=\s*(.*)$")

# The ids a private window shows, and the only ones this overlay may name: the info section (both the current Nova
# copy and the felt-privacy one behind the older flag), the "not a private window" line, the search banner that names
# the engine, the redesign's subheader, the two Focus promo lines, and the four search-handoff strings this file
# already carried.
IDS = {
    "about-private-browsing-handoff",
    "about-private-browsing-handoff-no-engine",
    "about-private-browsing-handoff-text",
    "about-private-browsing-handoff-text-no-engine",
    "about-private-browsing-not-private",
    "about-private-browsing-nova-info-header",
    "about-private-browsing-nova-info-subheader2",
    "about-private-browsing-nova-info-body",
    "about-private-browsing-nova-info-link",
    "about-private-browsing-felt-privacy-v1-info-header",
    "about-private-browsing-felt-privacy-v1-info-body",
    "about-private-browsing-felt-privacy-v1-info-link",
    "about-private-browsing-private-window-redesign-subheader",
    "about-private-browsing-search-banner-title",
    "about-private-browsing-focus-promo-text",
    "about-private-browsing-focus-promo-text-c",
}

# Mozilla's Arabic, or a calque of the English, that this window may not say.
FORBIDDEN = [
    "الكعكات",  # cookies, by a machine; the tree's word is ملفات تعريف الارتباط
    "بيانات الولوج",  # "sign-in data", a calque of "log-in data"
    "خارج نطاق التسجيل",  # "you're off the record", translated word for word
    "كل نوافذ الخاصة",  # the ungrammatical phrase he quoted
    "المتعقّبات",  # docs/DESIGN.md, Words: المتتبعات
    "أدوات التتبع",
    "التأريخ",  # docs/DESIGN.md, Words: السجل
    "التصفح المتخفي",  # "incognito"; the product's word is نافذة خاصة
]

# One term per concept, as the Words table fixes them.
REQUIRED = {
    "about-private-browsing-nova-info-body": ["ملفات تعريف الارتباط", "سجل التصفح"],
    "about-private-browsing-felt-privacy-v1-info-body": ["ملفات تعريف الارتباط", "السجل"],
    "about-private-browsing-nova-info-subheader2": ["المتتبعات", "نوافذ التصفح الخاص"],
    "about-private-browsing-not-private": ["نافذة خاصة"],
}


def messages():
    """{id: value} for every message in the overlay, its attributes ignored."""
    found = {}
    for line in OVERLAY.read_text(encoding="utf-8").splitlines():
        if not line.strip() or line.startswith("#") or line.startswith(" "):
            continue
        entry = ENTRY.match(line)
        if entry:
            found[entry.group(1)] = entry.group(2)
    return found


class PrivateWindowCopy(unittest.TestCase):
    def test_the_overlay_is_there(self):
        self.assertTrue(OVERLAY.is_file(), f"{OVERLAY} is missing")

    def test_it_names_only_ids_the_page_shows(self):
        self.assertEqual(sorted(set(messages()) - IDS), [], "an id that is not the private window's")

    def test_every_id_it_promises_is_in_it(self):
        self.assertEqual(sorted(IDS - set(messages())), [], "an id dropped from the overlay")

    def test_no_machine_translation_survives(self):
        problems = []
        for key, value in messages().items():
            for word in FORBIDDEN:
                if word in value:
                    problems.append(f"{key}: {word}")
        self.assertEqual(problems, [], "\n".join(problems))

    def test_the_words_are_the_trees_words(self):
        found = messages()
        for key, words in REQUIRED.items():
            for word in words:
                self.assertIn(word, found.get(key, ""), f"{key} does not say {word}")

    def test_the_handoff_strings_stay(self):
        # The search box's own line, which this file already carried before this row: it is the one thing in a
        # private window that must match the new tab and the address bar word for word.
        text = OVERLAY.read_text(encoding="utf-8")
        for key in ("about-private-browsing-handoff", "about-private-browsing-handoff-text"):
            self.assertIn(key, messages(), f"{key} left the overlay")
            line = text[text.index(key + " =") :].splitlines()[0]
            if not line.split("=", 1)[1].strip():
                line = text[text.index(key + " =") :].splitlines()[1]
            self.assertIn("أدخل عنوانًا", line, key)

    def test_every_message_is_one_line(self):
        # A Fluent value that wrapped would end at the first line and the rest would be read as an attribute.
        for key, value in messages().items():
            self.assertNotIn("\n", value, key)
        # The four handoff strings carry an attribute and no value (a search field's .title), so an empty value is
        # only allowed where the next line is one.
        text = OVERLAY.read_text(encoding="utf-8").splitlines()
        for index, line in enumerate(text):
            entry = ENTRY.match(line)
            if entry and not entry.group(2).strip():
                self.assertTrue(
                    index + 1 < len(text) and text[index + 1].lstrip().startswith("."),
                    f"{entry.group(1)} has no value and no attribute",
                )


if __name__ == "__main__":
    unittest.main()
