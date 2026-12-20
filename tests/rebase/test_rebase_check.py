# This Source Code Form is subject to the terms of the Mozilla Public
# License, v. 2.0. If a copy of the MPL was not distributed with this
# file, You can obtain one at http://mozilla.org/MPL/2.0/.
"""The rules scripts/rebase-check.py applies to l10n/ overlays and prefs.

Each test builds a small fake Firefox tree, so a rule that is too loose (a
gone string passes) or too strict (a string Sadim adds fails) shows here,
not on the next ESR rebase. Run: python3 -m unittest discover -s tests/rebase
"""

import contextlib
import importlib.util
import io
import sys
import tempfile
import unittest
from pathlib import Path
from unittest import mock

REPO = Path(__file__).resolve().parents[2]
spec = importlib.util.spec_from_file_location("rebase_check", REPO / "scripts/rebase-check.py")
rc = importlib.util.module_from_spec(spec)
spec.loader.exec_module(rc)

FTL = "browser/browser/migrationWizard.ftl"
EN = "browser/locales/en-US/browser/migrationWizard.ftl"
AR = "l10n-base/ar/browser/browser/migrationWizard.ftl"


def write(root, rel, text):
    path = root / rel
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(text, encoding="utf-8")


class Tree(unittest.TestCase):
    def setUp(self):
        tmp = tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        root = Path(tmp.name)
        self.src, self.scratch, self.l10n = root / "src", root / "scratch", root / "l10n"
        for d in (self.src, self.scratch, self.l10n):
            d.mkdir()
        write(self.src, EN, "wizard-title = Import\nwizard-done = Done\n")
        write(self.src, AR, "wizard-title = استيراد\n")

    def l10n_result(self):
        report = rc.Report()
        rc.check_l10n(self.src, report, self.scratch, base=self.l10n)
        return {check: (status, detail) for check, status, detail in report.rows}, report


class L10n(Tree):
    def test_arabic_message_mozilla_has_not_translated_passes(self):
        write(self.l10n, f"ar/{FTL}", "wizard-title = استيراد\nwizard-done = تم\n")
        rows, _ = self.l10n_result()
        self.assertEqual(rows["`l10n/ar/`"][0], "pass")

    def test_message_gone_from_both_fails(self):
        write(self.l10n, f"ar/{FTL}", "wizard-gone = قديم\n")
        rows, report = self.l10n_result()
        self.assertEqual(rows["`l10n/ar/`"][0], "fail")
        self.assertIn("wizard-gone", report.notes[0][1])

    def test_arabic_file_mozilla_has_not_translated_passes(self):
        write(self.src, "browser/locales/en-US/browser/new.ftl", "new-one = New\n")
        write(self.l10n, "ar/browser/browser/new.ftl", "new-one = جديد\n")
        rows, _ = self.l10n_result()
        self.assertEqual(rows["`l10n/ar/`"][0], "pass")

    def test_file_gone_from_both_fails(self):
        write(self.l10n, "ar/browser/browser/gone.ftl", "gone-one = قديم\n")
        rows, _ = self.l10n_result()
        self.assertEqual(rows["`l10n/ar/`"][0], "fail")

    def test_sadim_folder_is_sadims_own(self):
        write(self.l10n, "en-US/browser/browser/sadim/firstrun.ftl", "sadim-hello = Hello\n")
        write(self.l10n, "ar/browser/browser/sadim/firstrun.ftl", "sadim-hello = مرحبا\n")
        rows, _ = self.l10n_result()
        self.assertEqual(rows["`l10n/en-US/`"][0], "pass")
        self.assertEqual(rows["`l10n/ar/`"][0], "pass")
        self.assertIn("1 file of Sadim's own", rows["`l10n/ar/`"][1])

    def test_message_a_patch_adds_to_english_passes(self):
        write(self.scratch, EN, "wizard-title = Import\nwizard-done = Done\nwizard-arc = Arc\n")
        write(self.l10n, f"en-US/{FTL}", "wizard-arc = Arc browser\n")
        write(self.l10n, f"ar/{FTL}", "wizard-arc = متصفح Arc\n")
        rows, _ = self.l10n_result()
        self.assertEqual(rows["`l10n/en-US/`"][0], "pass")
        self.assertEqual(rows["`l10n/ar/`"][0], "pass")

    def test_english_message_no_patch_adds_fails(self):
        write(self.l10n, f"en-US/{FTL}", "wizard-arc = Arc browser\n")
        rows, _ = self.l10n_result()
        self.assertEqual(rows["`l10n/en-US/`"][0], "fail")


class Patches(Tree):
    """scripts/apply.sh runs patch with --fuzz=0, so a hunk whose context no
    longer matches fails here too, before a build finds it
    (docs/AUDIT-2026-12.md U4)."""

    def setUp(self):
        super().setUp()
        self.repo = self.src.parent / "repo"
        (self.repo / "patches").mkdir(parents=True)

    def result(self, patch_text):
        write(self.src, "a.txt", "one\ntwo\nthree\nfour\nfive\n")
        write(self.repo, "patches/0001-test.patch", patch_text)
        report = rc.Report()
        with mock.patch.object(rc, "REPO", self.repo):
            rc.check_patches(self.src, report, self.scratch)
        return report.rows[0]

    def test_exact_patch_passes(self):
        _, status, detail = self.result(
            "--- a/a.txt\n+++ b/a.txt\n@@ -1,5 +1,5 @@\n one\n two\n-three\n+THREE\n four\n five\n")
        self.assertEqual(status, "pass", detail)

    def test_fuzz_is_a_failure(self):
        # The first context line no longer matches. GNU patch's default fuzz
        # applies this a line off; scripts/apply.sh would too.
        _, status, detail = self.result(
            "--- a/a.txt\n+++ b/a.txt\n@@ -1,5 +1,5 @@\n WRONG\n two\n-three\n+THREE\n four\n five\n")
        self.assertEqual(status, "fail", detail)
        self.assertIn("FAILED", detail)


class Prefs(Tree):
    """Every file of Sadim's that sets or locks a preference is checked, and a
    name nothing reads fails (docs/AUDIT-2026-12.md U7)."""

    def setUp(self):
        super().setUp()
        write(self.src, "browser/components/migration/MigratorBase.sys.mjs",
              'getBoolPref(`browser.migrate.${key}.enabled`, false);\ngetBoolPref("browser.tabs.x");\n')
        write(self.scratch, "own/Feature.sys.mjs", 'getBoolPref("sadim.home.clock");\n')

    def result(self, files):
        paths = []
        for name, text in files.items():
            write(self.l10n, name, text)
            paths.append(self.l10n / name)
        report = rc.Report()
        rc.check_prefs(self.src, report, prefs=paths, own=[self.scratch / "own"])
        return {check: (status, detail) for check, status, detail in report.rows}, report

    def test_read_by_firefox_or_sadim_passes(self):
        rows, _ = self.result({"prefs.js": 'pref("browser.tabs.x", true);\npref("sadim.home.clock", true);\n'})
        self.assertEqual(rows["`prefs.js`"][0], "pass")
        self.assertIn("all 2 names are read", rows["`prefs.js`"][1])

    def test_built_name_passes(self):
        rows, _ = self.result({"prefs.js": 'pref("browser.migrate.arc.enabled", true);\n'})
        self.assertEqual(rows["`prefs.js`"][0], "pass")

    def test_read_nowhere_fails(self):
        # A warning would let a renamed pref, and a lock on it, go quiet.
        rows, report = self.result({"prefs.js": 'pref("browser.tabs.x", true);\npref("sadim.gone", true);\n'})
        self.assertEqual(rows["`prefs.js`"][0], "fail")
        self.assertIn("1 of 2 names read nowhere", rows["`prefs.js`"][1])
        self.assertIn("sadim.gone", report.notes[0][1])

    def test_a_lock_in_its_own_file_is_checked(self):
        rows, report = self.result({"prefs.js": 'pref("browser.tabs.x", true);\n',
                                    "locked-prefs.js": 'pref("sadim.locked.gone", true, locked);\n'})
        self.assertEqual(rows["`prefs.js`"][0], "pass")
        self.assertEqual(rows["`locked-prefs.js`"][0], "fail")
        self.assertIn("sadim.locked.gone", report.notes[0][1])

    def test_the_tor_windows_user_pref_lines_are_checked(self):
        write(self.src, "browser/components/sadimtor/TorWindow.sys.mjs", 'getIntPref("network.proxy.type");\n')
        rows, _ = self.result({"tor-window-prefs.js": 'user_pref("network.proxy.type", 1);\n'
                                                      'user_pref("sadim.tor.window.instance", true);\n'})
        self.assertEqual(rows["`tor-window-prefs.js`"][0], "fail")
        self.assertIn("1 of 2 names read nowhere", rows["`tor-window-prefs.js`"][1])

    def test_a_file_that_went_fails(self):
        rows, _ = self.result({"prefs.js": 'pref("browser.tabs.x", true);\n'})
        self.assertEqual(rows["`prefs.js`"][0], "pass")
        report = rc.Report()
        rc.check_prefs(self.src, report, prefs=[self.l10n / "locked-prefs.js"], own=[self.scratch / "own"])
        self.assertEqual(report.rows[0][1], "fail")


if __name__ == "__main__":
    unittest.main()


class Preprocessed(Tree):
    def test_file_without_directive_fails(self):
        write(self.src, "browser/base/jar.mn", "browser.jar:\n*  content/browser/bm.html (content/bm.html)\n")
        write(self.src, "browser/base/content/bm.html", "<!DOCTYPE NETSCAPE-Bookmark-file-1>\n")
        self.assertEqual(rc.preprocessed_without_directive(self.src),
                         ["browser/base/jar.mn: browser/base/content/bm.html"])

    def test_directive_or_css_marker_passes(self):
        write(self.src, "browser/base/jar.mn",
              "browser.jar:\n*  content/browser/bm.html (content/bm.html)\n*  skin/a.css (/toolkit/a.css)\n"
              "   content/browser/plain.html (content/plain.html)\n")
        write(self.src, "browser/base/content/bm.html", "#filter substitution\n<html>\n")
        write(self.src, "toolkit/a.css", "%include b.css\n")
        write(self.src, "browser/base/content/plain.html", "<html>\n")
        self.assertEqual(rc.preprocessed_without_directive(self.src), [])


al_spec = importlib.util.spec_from_file_location("apply_l10n", REPO / "scripts/apply-l10n.py")
al = importlib.util.module_from_spec(al_spec)
al_spec.loader.exec_module(al)


class ArabicGlossary(unittest.TestCase):
    """Mozilla's Arabic takes Sadim's words: «المتتبعات» for trackers, «يحظر» for block (owner, 2026-12-15), «السجل»
    for history and «شريط العنوان» for the address bar (docs/DESIGN.md, Words)."""

    def test_trackers(self):
        for old, new in (
            ("حُجب { $count } متعقِّبات على هذا الموقع", "حُظر { $count } متتبعات على هذا الموقع"),
            ("المُتعقّبات التي حجبها", "المتتبعات التي حظرها"),
            ("والمتعقّبات في النوافذ", "والمتتبعات في النوافذ"),
            ("تستعمل المواقع أدوات التتبع لتتبعك", "تستعمل المواقع المتتبعات لتتبعك"),
            ("قد تحتوي على أدوات تتبع.", "قد تحتوي على متتبعات."),
            ("لأدوات التتبع", "للمتتبعات"),
        ):
            self.assertEqual(al.glossary_text(old), new)

    def test_block(self):
        for old, new in (
            ("احجبه", "احظره"),
            ("الصفحة محجوبة", "الصفحة محظورة"),
            ("لم يُحجب شيء", "لم يُحظر شيء"),
            ("على قائمة الحجب", "على قائمة الحظر"),
        ):
            self.assertEqual(al.glossary_text(old), new)

    def test_history(self):
        for old, new in (
            ("التأريخ", "السجل"),
            ("امسح التأريخ الحالي…", "امسح السجل الحالي…"),
            ("زامن علاماتك وتأريخك", "زامن علاماتك وسجلك"),
            ("إعدادات مخصّصة لتأريخ التصفح", "إعدادات مخصّصة لسجل التصفح"),
            ("يحتوي تأريخًا", "يحتوي سجلًا"),
            ("لن يُحفظ التأريخ.", "لن يُحفظ السجل."),
        ):
            self.assertEqual(al.glossary_text(old), new)

    def test_address_bar(self):
        self.assertEqual(al.glossary_text("نتائج شريط العناوين"), "نتائج شريط العنوان")

    def test_tracking_and_other_words_stay(self):
        for text in ("الحماية من التتبع", "تتعقّبك هذه الكعكات", "الحجاب", "احتجب", "تاريخ الإضافة", "شريط عنوانك"):
            self.assertEqual(al.glossary_text(text), text)

    def test_every_file(self):
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp)
            write(root, "browser/browser/x.ftl", "a = احجب المتعقّبات\nb = الحماية من التتبع\n")
            write(root, "browser/chrome/y.properties", "c=محجوب\n")
            self.assertEqual(al.arabic_glossary(root), 2)
            self.assertEqual((root / "browser/browser/x.ftl").read_text(encoding="utf-8"), "a = احظر المتتبعات\nb = الحماية من التتبع\n")
            self.assertEqual(al.arabic_glossary(root), 0)


class AlreadyPatched(unittest.TestCase):
    """A tree that has been through apply.sh is not a fresh tree.

    scripts/apply.sh patches in place, so the second run finds every patch
    already there, reports it and exits 1: the failure of the patches it looks
    like is really the tree. The marker turns that into a message about the
    tree, before any check runs.
    """

    def test_clean_tree_has_no_marker(self):
        with tempfile.TemporaryDirectory() as tmp:
            self.assertIsNone(rc.earlier_run(Path(tmp)))

    def test_marker_round_trips(self):
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp)
            rc.write_marker(root, "applied")
            earlier = rc.earlier_run(root)
            self.assertEqual(earlier["state"], "applied")
            self.assertIn("written_at", earlier)
            self.assertGreater(earlier["patches"], 0)

    def test_unreadable_marker_still_stops(self):
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp)
            (root / rc.MARKER).write_text("not json", encoding="utf-8")
            self.assertEqual(rc.earlier_run(root), {"state": "unreadable"})

    def test_second_run_exits_two_before_any_check(self):
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp)
            rc.write_marker(root, "applied")
            argv = ["rebase-check.py", str(root)]
            out = io.StringIO()
            with mock.patch.object(sys, "argv", argv), contextlib.redirect_stdout(out):
                with self.assertRaises(SystemExit) as raised:
                    rc.main()
            self.assertEqual(raised.exception.code, 2)
            self.assertIn("already been through this check", out.getvalue())
            self.assertIn("fresh tree", out.getvalue())

    def test_a_tree_that_cannot_take_the_marker_still_gets_its_check(self):
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp)
            out = io.StringIO()
            with mock.patch.object(Path, "write_text", side_effect=OSError("read-only")), \
                 contextlib.redirect_stdout(out):
                rc.write_marker(root, "applying")
            self.assertIn("could not write", out.getvalue())
            self.assertIn("fresh tree", out.getvalue())
