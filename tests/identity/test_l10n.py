# This Source Code Form is subject to the terms of the Mozilla Public
# License, v. 2.0. If a copy of the MPL was not distributed with this
# file, You can obtain one at http://mozilla.org/MPL/2.0/.
"""English and Arabic Fluent files carry the same message shapes.

The build merges each locale against en-US and drops a message whose Arabic
lacks the value or an attribute (an `.accesskey`, a `.label`) that the English
has, so the window shows the English message instead
(docs/AUDIT-STABILITY-2026-12.md S-L3). These tests read the repository only.
Run them with
  python3 -m unittest discover -s tests/identity -v
"""

import re
import unittest

from test_identity import REPO

ENTRY = re.compile(r"^(-?[a-zA-Z][\w-]*)\s*=\s*(.*)$")
ATTRIBUTE = re.compile(r"^\s+\.([a-zA-Z][\w-]*)\s*=")


def shapes(path):
    """{id: (has value, sorted attribute names)} for every message and term."""
    found = {}
    current = None
    value = False
    attributes = []

    def close():
        if current:
            found[current] = (value, tuple(sorted(attributes)))

    for line in path.read_text(encoding="utf-8").splitlines():
        if not line.strip() or line.startswith("#"):
            continue
        entry = ENTRY.match(line)
        if entry:
            close()
            current, value, attributes = entry.group(1), bool(entry.group(2).strip()), []
            continue
        if current is None:
            continue
        attribute = ATTRIBUTE.match(line)
        if attribute:
            attributes.append(attribute.group(1))
        elif line[0].isspace() and not attributes:
            value = True
    close()
    return found


def pairs():
    """Every English file with its Arabic file, by locale folder."""
    for english in sorted(REPO.glob("**/en-US/**/*.ftl")):
        rel = english.relative_to(REPO)
        if rel.parts[0] in ("engine", ".venv", "node_modules"):
            continue
        arabic = REPO / rel.as_posix().replace("/en-US/", "/ar/", 1)
        if not arabic.exists() and rel.parts[0] == "international":
            arabic = REPO / rel.as_posix().replace("browser/locales/en-US/", "l10n-base/ar/browser/", 1)
        if arabic.exists():
            yield english, arabic


class Shapes(unittest.TestCase):
    def test_pairs_found(self):
        found = {e.relative_to(REPO).as_posix() for e, _ in pairs()}
        for expected in ("tabs/locales/en-US/tabs.ftl", "l10n/en-US/browser/browser/tabbrowser.ftl",
                         "international/browser/locales/en-US/browser/sadim/international.ftl"):
            self.assertIn(expected, found)

    def test_same_value_and_attributes(self):
        problems = []
        for english, arabic in pairs():
            en, ar = shapes(english), shapes(arabic)
            for key in sorted(en.keys() & ar.keys()):
                if en[key] != ar[key]:
                    problems.append(f"{arabic.relative_to(REPO)}: {key} is {ar[key]}, English is {en[key]}")
        self.assertEqual(problems, [], "\n".join(problems))

    def test_sadim_files_have_every_message(self):
        # Sadim's own files have no Mozilla translation underneath them, so a
        # message missing from the Arabic shows in English.
        problems = []
        for english, arabic in pairs():
            # By the file's own path, not by the repository's name: Mozilla's l10n/en-US files are excluded here, and
            # reading the checkout's folder name made this test depend on what the clone is called ("sadim" is the
            # obvious name for it, and then the exclusion never matched)
            if english.relative_to(REPO).parts[0] == "l10n" and "sadim" not in english.relative_to(REPO).parts:
                continue
            missing = sorted(shapes(english).keys() - shapes(arabic).keys())
            if missing:
                problems.append(f"{arabic.relative_to(REPO)} lacks {', '.join(missing)}")
        self.assertEqual(problems, [], "\n".join(problems))

    def test_parser(self):
        import tempfile
        from pathlib import Path

        with tempfile.TemporaryDirectory() as tmp:
            sample = Path(tmp) / "a.ftl"
            sample.write_text(
                "# comment\n-brand = Sadim\none = One\n    .accesskey = O\n"
                "two =\n    .label = Two\nthree =\n    { $n ->\n        [one] x\n       *[other] y\n    }\n",
                encoding="utf-8",
            )
            self.assertEqual(
                shapes(sample),
                {"-brand": (True, ()), "one": (True, ("accesskey",)), "two": (False, ("label",)),
                 "three": (True, ())},
            )


if __name__ == "__main__":
    unittest.main()
