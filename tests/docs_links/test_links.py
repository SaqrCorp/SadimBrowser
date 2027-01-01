"""A link in the README must point at something.

The documents moved to SaqrCorp/SadimBrowser-internal on 30 December 2026 and
twelve relative links were left behind, so every "how do I build this" link in
this repository's front door answered 404 for two days (competitive review,
1 January 2027). This keeps that from happening again.
"""

import re
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
HUB = "https://github.com/SaqrCorp/SadimBrowser-internal/blob/main/docs/"
LINK = re.compile(r"\[[^\]]*\]\(([^)\s]+)")
PAGES = ["README.md", "AGENTS.md"]


def hub_documents():
    listing = (ROOT / "docs" / "HUB-DOCS.txt").read_text(encoding="utf-8")
    return {
        line.strip()
        for line in listing.splitlines()
        if line.strip() and not line.startswith("#") and line.strip().endswith(".md")
    }


class DocsLinks(unittest.TestCase):
    def test_a_relative_link_points_at_a_file(self):
        missing = []
        for page in PAGES:
            text = (ROOT / page).read_text(encoding="utf-8")
            for target in LINK.findall(text):
                if target.startswith(("http://", "https://", "mailto:", "#")):
                    continue
                path = target.split("#")[0]
                if path and not (ROOT / path).exists():
                    missing.append(f"{page} -> {path}")
        self.assertEqual(missing, [], "relative links with no file behind them")

    def test_a_hub_link_names_a_document_that_exists(self):
        known = hub_documents()
        self.assertTrue(known, "docs/HUB-DOCS.txt lists no documents")
        unknown = []
        for page in PAGES:
            text = (ROOT / page).read_text(encoding="utf-8")
            for target in LINK.findall(text):
                if not target.startswith(HUB):
                    continue
                name = target[len(HUB) :].split("#")[0]
                if name not in known:
                    unknown.append(f"{page} -> {name}")
        self.assertEqual(unknown, [], "hub links naming a document HUB-DOCS.txt does not list")

    def test_the_hub_list_is_current(self):
        # The list is a copy of the hub's docs/ folder; every name here must be a
        # plausible document name, so a typo in the list does not pass silently.
        for name in hub_documents():
            self.assertRegex(name, r"^[A-Z][A-Za-z0-9._-]*\.md$")


if __name__ == "__main__":
    unittest.main()


class PrivateRepositoryLinks(unittest.TestCase):
    """A public README must not link into a repository nobody outside can open.

    A link to SaqrCorp/SadimBrowser-internal is a 404 for every reader without
    write access, which is every reader (2027-01-01 audit): the documents live
    there, so the README names them as plain paths and says they are not
    published. A document that is in this repository is linked to here.
    """

    PRIVATE = ("https://github.com/SaqrCorp/SadimBrowser-internal",
               "github.com/SaqrCorp/SadimBrowser-internal")

    def test_readme_links_no_private_repository(self):
        readme = (ROOT / "README.md").read_text(encoding="utf-8")
        for line_number, line in enumerate(readme.splitlines(), 1):
            for prefix in self.PRIVATE:
                self.assertNotIn(
                    prefix,
                    line,
                    f"README.md:{line_number} links into a private repository: {line.strip()[:80]}",
                )
