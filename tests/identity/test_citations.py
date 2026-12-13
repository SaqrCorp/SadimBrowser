# This Source Code Form is subject to the terms of the Mozilla Public
# License, v. 2.0. If a copy of the MPL was not distributed with this
# file, You can obtain one at http://mozilla.org/MPL/2.0/.
"""Every docs/research/ citation points at a file that exists.

Most of Sadim's research lives in the private repository
SaqrCorp/SadimBrowser-internal; a citation of it is written
SadimBrowser-internal/docs/research/<name>.md. A bare docs/research/ path
must name a file in this repository (owner, 2026-12-13).
"""

import re
import subprocess
import unittest
from pathlib import Path

REPO = Path(__file__).resolve().parents[2]
CITE = re.compile(r"(?<![\w/-])docs/research/[A-Za-z0-9_./-]*[A-Za-z0-9]")


class Citations(unittest.TestCase):
    def test_every_local_research_citation_exists(self):
        files = subprocess.run(["git", "ls-files"], cwd=REPO, capture_output=True, text=True, check=True).stdout.split()
        broken = []
        for name in files:
            path = REPO / name
            if not path.is_file():
                continue
            try:
                text = path.read_text(encoding="utf-8")
            except (UnicodeDecodeError, OSError):
                continue
            for cite in set(CITE.findall(text)):
                target = cite.split("#")[0]
                if not (REPO / target).exists():
                    broken.append(f"{name}: {cite}")
        self.assertEqual(broken, [], "cite SadimBrowser-internal/docs/research/... or add the file")

    def test_markdown_links_to_research_resolve(self):
        files = subprocess.run(["git", "ls-files", "*.md"], cwd=REPO, capture_output=True, text=True, check=True).stdout.split()
        link = re.compile(r"\]\(((?:\.\./)*(?:docs/)?research/[^)#\s]+)")
        broken = []
        for name in files:
            path = REPO / name
            if not path.is_file():
                continue
            for target in link.findall(path.read_text(encoding="utf-8")):
                if not (path.parent / target).exists():
                    broken.append(f"{name}: {target}")
        self.assertEqual(broken, [], "a link to a research file this repository does not have")


if __name__ == "__main__":
    unittest.main()
