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

import unittest
from pathlib import Path

import yaml

REPO = Path(__file__).resolve().parents[2]
WORKFLOW = REPO / ".github" / "workflows" / "release.yml"


def jobs():
    return yaml.safe_load(WORKFLOW.read_text(encoding="utf-8"))["jobs"]


class Publish(unittest.TestCase):
    def test_publishing_waits_for_both_update_tests(self):
        publish = jobs()["publish"]
        self.assertIn("sign", publish["needs"])
        self.assertIn("update-test-linux", publish["needs"])
        self.assertIn("update-test-windows", publish["needs"])

    def test_nothing_publishes_what_was_not_signed(self):
        # A failed, cancelled or skipped signing job leaves signed != 'true',
        # and the condition is what keeps an unsigned build off the update
        # channel. It also keeps dev out: dev publishes itself in the sign job.
        condition = jobs()["publish"]["if"]
        self.assertIn("needs.sign.outputs.signed == 'true'", condition)
        self.assertIn("!cancelled()", condition)
        self.assertIn("!failure()", condition)
        self.assertIn("needs.check.outputs.channel != 'dev'", condition)

    def test_the_signing_gate_is_still_a_person(self):
        sign = jobs()["sign"]
        self.assertEqual(sign["environment"], "release")
        # Publishing does not get a second approval gate of its own: one person
        # saying yes to the signature is the whole human decision.
        self.assertNotIn("environment", jobs()["publish"])

    def test_publishing_serves_the_files_installed_builds_read(self):
        steps = [step.get("name", "") for step in jobs()["publish"]["steps"]]
        for name in (
            "Publish the draft",
            "Write the update files from what was published",
            "Serve them to installed builds",
            "Record the channel on main",
        ):
            self.assertIn(name, steps)


if __name__ == "__main__":
    unittest.main()
