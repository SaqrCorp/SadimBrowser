# This Source Code Form is subject to the terms of the Mozilla Public
# License, v. 2.0. If a copy of the MPL was not distributed with this
# file, You can obtain one at http://mozilla.org/MPL/2.0/.
"""The release workflow publishes what it signed, and nothing else.

One dispatch now takes a signed build to an update an installed browser picks
up (docs/RELEASING-UPDATES.md section 5). That is only safe while three things
stay true, so they are checked here rather than remembered: the signing gate is
still a protected environment with a person in it, publishing waits for both
update tests, and nothing publishes a build the signing job did not sign.

Run: python3 -m unittest discover -s tests/release
"""

import re
import unittest
from pathlib import Path

REPO = Path(__file__).resolve().parents[2]
WORKFLOW = REPO / ".github" / "workflows" / "release.yml"


def text():
    return WORKFLOW.read_text(encoding="utf-8")


def jobs():
    """The job names, in file order, from the jobs block's own indentation."""
    body = text().split("\njobs:\n", 1)[1]
    names = []
    for line in body.splitlines():
        if re.match(r"^\S", line):
            break
        job = re.match(r"^  ([A-Za-z0-9_-]+):\s*$", line)
        if job:
            names.append(job.group(1))
    return names


def job_block(name):
    """The lines of one job, from its key to the next job's."""
    body = text().split("\njobs:\n", 1)[1]
    out = []
    inside = False
    for line in body.splitlines():
        if re.match(r"^\S", line):
            break
        job = re.match(r"^  ([A-Za-z0-9_-]+):\s*$", line)
        if job:
            inside = job.group(1) == name
        if inside:
            out.append(line)
    return "\n".join(out)


class Publish(unittest.TestCase):
    def test_publishing_waits_for_both_update_tests(self):
        self.assertIn("publish", jobs())
        needs = re.search(r"(?m)^    needs: (.+)$", job_block("publish")).group(1)
        for job in ("sign", "update-test-linux", "update-test-windows"):
            self.assertIn(job, needs)

    def test_nothing_publishes_what_was_not_signed(self):
        # A failed, cancelled or skipped signing job leaves signed != 'true',
        # and the condition is what keeps an unsigned build off the update
        # channel. It also keeps dev out: dev publishes itself in the sign job.
        condition = job_block("publish")
        self.assertIn("needs.sign.outputs.signed == 'true'", condition)
        self.assertIn("!cancelled()", condition)
        self.assertIn("!failure()", condition)
        self.assertIn("needs.check.outputs.channel != 'dev'", condition)

    def test_the_signing_gate_is_still_a_person(self):
        self.assertRegex(job_block("sign"), r"(?m)^    environment: release$")
        # Publishing does not get a second approval gate of its own: one person
        # saying yes to the signature is the whole human decision.
        self.assertNotIn("environment:", job_block("publish"))

    def test_the_copy_gate_is_pin_only(self):
        # The copy must match the commit the pin names. It must not also require
        # that commit to be upstream's newest: a gate someone else's push can
        # block is a gate that gets switched off, and then the drift is back.
        check = job_block("check")
        self.assertIn("node scripts/sync-sshield.mjs --check --pin-only", check)

    def test_the_copy_is_checked_before_anything_is_built(self):
        # A release cut from a tree whose SShield copy is out of step ships a
        # product whose parts disagree - row 47's failure, at release scale.
        # The plan job is the one every other job needs, so the check there
        # stops the run before a build, a signature or a publish.
        self.assertIn("node scripts/sync-sshield.mjs --check", job_block("check"))
        for job in ("windows", "linux", "sign"):
            self.assertRegex(job_block(job), r"(?m)^    needs: .*\bcheck\b")

    def test_publishing_serves_the_files_installed_builds_read(self):
        steps = re.findall(r"(?m)^      - name: (.+)$", job_block("publish"))
        for name in (
            "Publish the draft",
            "Write the update files from what was published",
            "Serve them to installed builds",
            "Record the channel on main",
        ):
            self.assertIn(name, steps)


if __name__ == "__main__":
    unittest.main()
