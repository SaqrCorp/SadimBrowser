# This Source Code Form is subject to the terms of the Mozilla Public
# License, v. 2.0. If a copy of the MPL was not distributed with this
# file, You can obtain one at http://mozilla.org/MPL/2.0/.
"""Static checks for the requirements in docs/SECURITY.md.

Each test names the requirement it checks (R1, R2, ...). They read the
repository only: no Firefox source, no network, no build. Run them with
  python3 -m unittest discover -s tests/security -v
"""

import html
import re
import subprocess
import unittest
from pathlib import Path

REPO = Path(__file__).resolve().parents[2]
PREF = re.compile(r'^\s*pref\(\s*"([^"]+)"\s*,\s*(.+?)\s*(?:,\s*(locked|sticky)\s*)?\)\s*;\s*$')


def prefs(path):
    """{name: (value, attr)} for every pref() line; later lines win, as in Firefox."""
    found = {}
    for line in (REPO / path).read_text(encoding="utf-8").splitlines():
        if line.lstrip().startswith("pref("):
            m = PREF.match(line)
            assert m, f"{path}: cannot parse {line!r}"
            found[m.group(1)] = (m.group(2), m.group(3))
    return found


def write_grants(text):
    """Permission scopes granted write, in order; a trailing # comment is ignored."""
    return re.findall(r"(?m)^\s+([a-z-]+): write$", re.sub(r"(?m)[ \t]+#.*$", "", text))


def job_permissions(text):
    """{job: {scope: level}} for the jobs block, read from the YAML's own indentation.

    write_grants() answers "how many write grants, in what order", which cannot
    say which job holds one: a count goes stale the first time a job is added
    and passes just as happily when the grant moves to the wrong job. This reads
    each job's own permissions block instead.
    """
    jobs = {}
    current = None
    in_jobs = in_permissions = False
    for line in text.splitlines():
        if re.match(r"^jobs:\s*$", line):
            in_jobs = True
            continue
        if not in_jobs:
            continue
        if re.match(r"^\S", line):
            break
        job = re.match(r"^  ([A-Za-z0-9_-]+):\s*$", line)
        if job:
            current = job.group(1)
            jobs[current] = {}
            in_permissions = False
            continue
        if current and re.match(r"^    permissions:\s*$", line):
            in_permissions = True
            continue
        if in_permissions:
            scope = re.match(r"^      ([a-z-]+):\s*(\S+)$", line)
            if scope:
                jobs[current][scope.group(1)] = scope.group(2)
            elif not re.match(r"^      ", line):
                in_permissions = False
    return jobs


BUILD_GATE = """      (github.event_name != 'pull_request' ||
      (contains(github.event.pull_request.labels.*.name, 'build') &&
      (github.event.action != 'labeled' || github.event.label.name == 'build'))) &&
"""

FORK_GATE = """      (github.event_name != 'pull_request' ||
      github.event.pull_request.head.repo.full_name == github.repository)
"""


def label_gate_problems(text):
    """Why a build workflow would build a pull request push without the "build" label or from a fork, or cancel a
    running build."""
    problems = []
    if "    types: [opened, synchronize, reopened, labeled]\n" not in text:
        problems.append("pull_request must also run on labeled, so adding the label starts a build")
    build = text.split("\n  build:\n", 1)[-1].split("\n    runs-on:", 1)[0]
    gate = build.split("    if: >-\n", 1)[-1].split("\n    #", 1)[0] + "\n"
    if BUILD_GATE not in gate:
        problems.append("the build job must carry the label gate")
    if FORK_GATE not in gate:
        problems.append("the build job must never run for a pull request from a fork")
    if "format('-idle-{0}', github.run_id)" not in text.split("\nconcurrency:\n", 1)[-1].split("\n\n", 1)[0]:
        problems.append("a run that will not build needs a concurrency group of its own")
    return problems


def added_lines(patch):
    return [l[1:] for l in patch.read_text(encoding="utf-8").splitlines() if l.startswith("+") and not l.startswith("+++")]


class LockedPrefs(unittest.TestCase):
    """R1, R3, R4: the locks that protect the user exist and hold their values."""

    REQUIRED = {
        # R3: add-on signing
        "xpinstall.signatures.required": "true",
        "extensions.langpacks.signatures.required": "true",
        "extensions.experiments.enabled": "false",
        "extensions.blocklist.enabled": "true",
        # R4: no data upload, no studies, no remote code from Mozilla's update service
        "datareporting.policy.dataSubmissionEnabled": "false",
        "datareporting.healthreport.uploadEnabled": "false",
        "datareporting.usage.uploadEnabled": "false",
        "app.shield.optoutstudies.enabled": "false",
        "app.normandy.enabled": "false",
        "nimbus.rollouts.enabled": "false",
        "extensions.systemAddon.update.enabled": "false",
        # R4.5: a crash report never carries the page address or a heap, and
        # Mozilla's Remote Settings cannot ask for reports
        "browser.tabs.crashReporting.includeURL": "false",
        "toolkit.crashreporter.include_context_heap": "false",
        "browser.crashReports.onDemand": "false",
        # R1: attach-only, Firefox's chatbot sidebar sends no page by itself
        "browser.ml.chat.page": "false",
        "browser.ml.chat.menu": "false",
        "browser.ml.chat.shortcuts": "false",
        "browser.ml.chat.shortcuts.smartwindow": "false",
        "browser.ml.pageAssist.enabled": "false",
        "browser.smartwindow.enabled": "false",
    }

    def setUp(self):
        self.locked = prefs("settings/locked-prefs.js")
        self.defaults = prefs("settings/prefs.js")

    def test_every_line_is_locked(self):
        for name, (_, attr) in self.locked.items():
            self.assertEqual(attr, "locked", f"{name} in settings/locked-prefs.js is not locked")

    def test_required_locks(self):
        for name, value in self.REQUIRED.items():
            self.assertIn(name, self.locked, f"{name} must be locked")
            self.assertEqual(self.locked[name][0], value, f"{name} must be locked to {value}")

    def test_defaults_do_not_contradict_locks(self):
        for name, (value, _) in self.defaults.items():
            if name in self.locked:
                self.assertEqual(value, self.locked[name][0], f"settings/prefs.js sets {name} unlike its lock")

    def test_defaults_lock_nothing(self):
        for name, (_, attr) in self.defaults.items():
            # sticky only keeps a user value that equals the default; it locks nothing.
            self.assertNotEqual(attr, "locked", f"{name}: locks belong in settings/locked-prefs.js")

    def test_apply_appends_locks(self):
        apply = (REPO / "scripts/apply.sh").read_text(encoding="utf-8")
        self.assertIn('cat "$repo/settings/locked-prefs.js"', apply)
        self.assertIn("scripts/check-prefs.py", apply)

    def test_no_autoconfig_or_shipped_policies(self):
        # Autoconfig runs a script with the browser's rights; a shipped
        # policies.json would make Settings say the browser is managed.
        for path in ["settings/prefs.js", "settings/locked-prefs.js"]:
            self.assertNotIn("general.config", (REPO / path).read_text(encoding="utf-8"), path)
        shipped = [p for p in REPO.rglob("policies.json") if ".git" not in p.parts]
        self.assertEqual(shipped, [], "Sadim ships no policies.json (docs/SECURITY.md, Locked defaults)")


class AssistantBoundary(unittest.TestCase):
    """R1 attach-only and R2 no page to chrome, as far as the repository can show them."""

    # Added-line patterns that would open a path from a web page into the
    # browser's privileged code. A patch that needs one must be listed in
    # ALLOWED with its reason and a test, and docs/SECURITY.md updated.
    FORBIDDEN = {
        "contentaccessible": "makes a chrome package loadable by web pages",
        "registerWindowActor": "a window actor can receive messages from content",
        "addMessageListener": "a message listener can answer a page",
        "RPMAddMessageListener": "an about: page message listener",
        "exportFunction": "exposes a privileged function to page script",
        "wrappedJSObject": "reaches into page objects from privileged code",
        "experiment_apis": "privileged Experiment API",
        "URI_SAFE_FOR_UNTRUSTED_CONTENT": "lets web content load an about: page",
        "externally_connectable": "lets a web page message an add-on",
        "runtime.onMessageExternal": "an add-on answering other senders",
    }
    ALLOWED = {
        # {(patch name or repository path, pattern): reason}
        ("homepage/lib/SadimHome.mjs", "RPMAddMessageListener"):
            "about:newtab's own page hears its feed's SADIM_HOME_STATE; the page is privileged and loads no web content",
        ("extensions/wasl/extension/manifest.json", "experiment_apis"):
            "window.SadimWasl and the Saqr ID hook in the parent: chrome code asks the built-in add-on, which "
            "tells the frame a name and an email, never the token; no page reaches either (docs/SECURITY.md R2.6)",
        ("components/sadimshield/SadimShield.sys.mjs", "registerWindowActor"):
            "SShield's actors: the cosmetic parent answers only its own child, read-only, for the frame's own document "
            "address, names clipped to 1,000 of at most 256 characters; the look-alike child sends a bare message and "
            "its parent reads the address itself (docs/SECURITY.md R8.4)",
        ("features/SadimLayout.sys.mjs", "registerWindowActor"):
            "Retype in Arabic and English: the parent has no receiveMessage and answers nothing; only the browser "
            "asks, when the user opens the context menu or picks the item, and the child's reply is clipped to "
            "1,000 characters (docs/SECURITY.md R2.5)",
        ("features/SadimReadLater.sys.mjs", "registerWindowActor"):
            "Read later: the parent has no receiveMessage and answers nothing; only the browser asks, when the user "
            "picks Save, and checks the article again with cleanArticle under the address it reads itself "
            "(docs/SECURITY.md R2.7)",
    }
    # Sadim's own code copied into the tree by scripts/apply.sh, beside the patches.
    CODE = ("arcimport", "components", "extensions", "features", "homepage", "international", "privacy",
            "sponsored", "tabs", "vpn")
    CODE_SUFFIXES = {".mjs", ".js", ".json", ".manifest", ".mn", ".build", ".html", ".xhtml"}

    def test_patches_open_no_page_to_chrome_path(self):
        for patch in sorted((REPO / "patches").glob("*.patch")):
            for line in added_lines(patch):
                for pattern, why in self.FORBIDDEN.items():
                    if pattern in line and (patch.name, pattern) not in self.ALLOWED:
                        self.fail(f"{patch.name} adds {pattern} ({why}): {line.strip()}")

    def test_sadim_code_opens_no_page_to_chrome_path(self):
        # The same rule for the files apply.sh copies in whole, which no patch
        # shows (internal audit notes S9). Comments may name a pattern.
        seen = set()
        for folder in self.CODE:
            for path in sorted((REPO / folder).rglob("*")):
                if path.suffix not in self.CODE_SUFFIXES or "tests" in path.parts or not path.is_file():
                    continue
                rel = path.relative_to(REPO).as_posix()
                for line in path.read_text(encoding="utf-8").splitlines():
                    if line.lstrip().startswith(("//", "*", "/*", "#")):
                        continue
                    for pattern, why in self.FORBIDDEN.items():
                        if pattern in line:
                            self.assertIn((rel, pattern), self.ALLOWED, f"{rel} uses {pattern} ({why}): {line.strip()}")
                            seen.add((rel, pattern))
        stale = {k for k in self.ALLOWED if not k[0].endswith(".patch")} - seen
        self.assertEqual(stale, set(), "ALLOWED names a use that is gone; remove it")

    def test_layout_actor_answers_no_page(self):
        # R2.5: the page can send the browser side nothing it acts on, and the
        # text read back is bounded.
        parent = (REPO / "features/SadimLayoutParent.sys.mjs").read_text(encoding="utf-8")
        child = (REPO / "features/SadimLayoutChild.sys.mjs").read_text(encoding="utf-8")
        self.assertNotIn("receiveMessage", parent)
        self.assertNotIn("sendAsyncMessage", child)
        self.assertNotIn("sendQuery", child)
        self.assertIn("export const READ_LIMIT = 1000;", child)
        self.assertIn("text: field.text.slice(0, READ_LIMIT)", child)

    def test_read_later_actor_answers_no_page(self):
        # R2.7: the page can send the browser side nothing it acts on; the
        # browser checks the article again and uses its own address for it.
        parent = (REPO / "features/SadimReadLaterParent.sys.mjs").read_text(encoding="utf-8")
        child = (REPO / "features/SadimReadLaterChild.sys.mjs").read_text(encoding="utf-8")
        module = (REPO / "features/SadimReadLater.sys.mjs").read_text(encoding="utf-8")
        patch = (REPO / "patches/0097-sadim-read-later.patch").read_text(encoding="utf-8")
        self.assertNotIn("receiveMessage", parent)
        self.assertNotIn("sendAsyncMessage", child)
        self.assertNotIn("sendQuery", child)
        self.assertIn("return cleanArticle(reply?.article, url);", module)
        self.assertIn("actor.manager?.documentURI?.spec", module)
        self.assertIn("isPrivate(win)", module)
        self.assertIn("lazy.SadimReadLater.articleFor(this)", patch)

    def test_shield_parent_bounds_what_a_frame_sends(self):
        # R8.4: the page picks its class names and ids, and SShield's parent in
        # the browser's process hashes every one; each list goes through
        # clipNames (SadimShieldGeneric.sys.mjs: count and length) before the engine.
        parent = (REPO / "components/sadimshield/SadimShieldParent.sys.mjs").read_text(encoding="utf-8")
        generic = parent.split('if (name == "Generic") {', 1)[1].split("\n    }", 1)[0]
        for field in ("classes", "ids", "exceptions"):
            self.assertRegex(generic, rf"clipNames\(data\?\.{field}\b", field)
        self.assertEqual(generic.count("data?."), 3, "every field from the frame is clipped")
        self.assertIn("this.manager.documentURI", parent, "the address comes from the actor's manager")

    def test_wasl_address_is_https_and_the_chatbot_is_off(self):
        # R2.2: the one assistant is the Wasl add-on, whose default address is HTTPS; Firefox's chatbot sidebar is
        # off and names no provider, so no second assistant page loads in the sidebar.
        address = (REPO / "extensions/wasl/extension/lib/address.js").read_text(encoding="utf-8")
        server = re.search(r"export const DEFAULT_SERVER = '([^']+)';", address).group(1)
        self.assertTrue(server.startswith("https://"), server)
        # R2.6: Saqr ID, where Sadim signs in, is HTTPS too.
        saqr_id = re.search(r"export const SAQR_ID_ORIGIN = '([^']+)';", address).group(1)
        self.assertTrue(saqr_id.startswith("https://"), saqr_id)
        defaults = prefs("settings/prefs.js")
        self.assertEqual(defaults["browser.ml.chat.enabled"][0], "false")
        self.assertNotIn("browser.ml.chat.provider", defaults)
        self.assertNotIn("browser.ml.chat.providers", defaults)
        self.assertFalse((REPO / "patches/0003-wasl-provider.patch").exists())


class BuildInputs(unittest.TestCase):
    """R5: every download is checked; scripts fail closed."""

    def test_shell_scripts_fail_closed(self):
        for script in sorted((REPO / "scripts").glob("*.sh")):
            head = script.read_text(encoding="utf-8").splitlines()[:30]
            self.assertIn("set -euo pipefail", head, f"{script.name} lacks set -euo pipefail")

    def test_nothing_pipes_the_network_into_a_shell(self):
        pattern = re.compile(r"(curl|wget)[^\n|]*\|\s*(sudo\s+)?(ba|z)?sh\b")
        files = list((REPO / "scripts").glob("*")) + list((REPO / ".github/workflows").glob("*.yml"))
        for path in files:
            if path.is_file():
                text = path.read_text(encoding="utf-8")
                # Join continued lines so "curl ... \\\n | sh" is caught.
                self.assertIsNone(pattern.search(text.replace("\\\n", " ")), f"{path.name} pipes a download into a shell")

    def test_python_requirements_are_hashed(self):
        files = sorted((REPO / "scripts").glob("requirements*.txt"))
        self.assertGreaterEqual(len(files), 2)
        for path in files:
            lines = path.read_text(encoding="utf-8").replace("\\\n", " ").splitlines()
            reqs = [l for l in lines if l.strip() and not l.lstrip().startswith("#")]
            self.assertTrue(reqs, path.name)
            for req in reqs:
                self.assertRegex(req, r"^[A-Za-z0-9_.-]+==[0-9][^ ]* ", f"{path.name}: {req}")
                self.assertIn("--hash=sha256:", req, f"{path.name}: {req}")

    def test_update_tools_install_only_hashed_wheels(self):
        # S3: the signing job runs these packages next to the MAR key.
        for wf in sorted((REPO / ".github/workflows").glob("*.yml")):
            for line in wf.read_text(encoding="utf-8").splitlines():
                if "requirements-updates.txt" in line and "pip" in line and "install" in line:
                    for flag in ("--require-hashes", "--no-deps", "--only-binary=:all:"):
                        self.assertIn(flag, line, f"{wf.name}: {line.strip()}")

    def test_user_agent_keeps_firefox_compat_token(self):
        # M8: the user agent has to keep Firefox's token, because sites that look
        # for Firefox - addons.mozilla.org among them - otherwise treat Sadim as an
        # unknown browser and hide the install button. It asserts containment and
        # Gecko's shape, not equality: on 2026-12-21 the owner chose to add a
        # trailing Sadim/<version> token, knowing that a token of our own does
        # identify Sadim's users. What M8 protects is the install button, and a
        # trailing token does not take it away; Firefox's token stays, and stays
        # first, because that is what the site reads.
        # Configure takes MOZ_APP_UA_NAME only from the project, so a patch sets it.
        patch = (REPO / "patches/0010-ua-name.patch").read_text(encoding="utf-8")
        self.assertIn('+imply_option("MOZ_APP_UA_NAME", "Sadim")', patch)
        prefs = (REPO / "settings/prefs.js").read_text(encoding="utf-8")
        self.assertIn('pref("general.useragent.compatMode.firefox", true);', prefs)

        # The UA those two produce, as documented beside the pref, so the shape is
        # checked and not just the mechanism. version.txt is the one place the
        # major comes from.
        lines = prefs.splitlines()
        start = next(i for i, line in enumerate(lines) if "Mozilla/5.0" in line)
        block = []
        for line in lines[start:]:
            if not line.lstrip().startswith("//"):
                break
            block.append(line.lstrip()[2:].strip())
        documented = " ".join(block)
        quoted = re.search(r'"([^"]*Mozilla/5\.0[^"]*)"', documented)
        self.assertIsNotNone(quoted, "settings/prefs.js no longer documents the UA it builds")
        ua = quoted.group(1)
        major = (REPO / "version.txt").read_text(encoding="utf-8").strip().split(".")[0]
        self.assertRegex(ua, r"^Mozilla/5\.0 \([^)]*rv:\d+\.\d+\) Gecko/\d{8} ")
        self.assertIn(f"Firefox/{major}", ua)
        self.assertIn(f"Sadim/{major}", ua)
        self.assertLess(
            ua.index(f"Firefox/{major}"),
            ua.index(f"Sadim/{major}"),
            "Firefox's token has to come before Sadim's: the site reads the first one",
        )

    def test_source_and_tool_pins(self):
        fetch = (REPO / "scripts/fetch-source.sh").read_text(encoding="utf-8")
        self.assertIn('mozilla_fpr="14F26682D0916CDD81E37B6D61B7B526D98F0353"', fetch)
        self.assertEqual(fetch.count('verify "$work/'), 2, "both the tarball and SHA256SUMS are verified")
        icons = (REPO / "scripts/sync-icons.mjs").read_text(encoding="utf-8")
        self.assertRegex(icons, r"const COMMIT = '[0-9a-f]{40}';")
        rustup = (REPO / "scripts/install-rustup.sh").read_text(encoding="utf-8")
        self.assertRegex(rustup, r'sha256="[0-9a-f]{64}"')
        self.assertIn("sha256sum --check", rustup)

    def test_no_dns_lookup_before_the_proxy_loads(self):
        # The profile lock resolves the computer's name unless this option is set (internal tor-window notes 8).
        common = (REPO / "mozconfigs/common").read_text(encoding="utf-8")
        self.assertRegex(common, r"(?m)^ac_add_options --enable-proxy-bypass-protection$")


class NoUploadDuplicates(unittest.TestCase):
    """A second upload of an existing file stages "name (2).ext", and the copy
    is committed by the next person who touches the folder. Two of them once
    asked for write access in a workflow the security tests allow to read, and
    one sat in 22 branches because it was carried forward from a single
    mistake. The browser's number is never a filename we want."""

    def test_no_duplicate_upload_names(self):
        pattern = re.compile(r" \([0-9]+\)\.[A-Za-z0-9]+$")
        found = []
        for folder in (".github", "patches"):
            for path in sorted((REPO / folder).rglob("*")):
                if path.is_file() and pattern.search(path.name):
                    found.append(str(path.relative_to(REPO)))
        self.assertEqual(found, [], "a duplicate upload was committed: " + ", ".join(found))


class Workflows(unittest.TestCase):
    """R6: least privilege, pinned actions, no untrusted input in scripts."""

    def setUp(self):
        self.files = sorted((REPO / ".github/workflows").glob("*.yml"))
        self.assertTrue(self.files)

    def test_step_outputs_are_written(self):
        # An output nobody writes is an empty string, not an error: the Linux
        # build's update file once read steps.package.outputs.file while the
        # Package step wrote only files (run 48743279321). Every
        # steps.<id>.outputs.<name> a workflow reads must be written by a run
        # step with that id; outputs of a uses: step come from its action.
        for wf in self.files:
            text = wf.read_text(encoding="utf-8")
            steps = {}
            for block in re.split(r"(?m)^(?=\s+- (?:name|uses|id|run):)", text):
                m = re.search(r"(?m)^\s+(?:- )?id:\s*([\w-]+)\s*$", block)
                if not m:
                    continue
                if re.search(r"(?m)^\s+(?:- )?uses:", block):
                    steps[m.group(1)] = None
                elif "GITHUB_OUTPUT" in block:
                    steps[m.group(1)] = set(re.findall(r"""(?:echo |print\(f?)["']([A-Za-z_][\w-]*)=""", block))
                else:
                    steps[m.group(1)] = set()
            for sid, name in set(re.findall(r"steps\.([\w-]+)\.outputs\.([\w-]+)", text)):
                self.assertIn(sid, steps, f"{wf.name}: no step has id {sid}")
                if steps[sid] is not None:
                    self.assertIn(name, steps[sid], f"{wf.name}: step {sid} never writes output {name}")

    def test_actions_pinned_by_commit(self):
        for wf in self.files:
            for uses in re.findall(r"^\s*(?:-\s+)?uses:\s*(\S+)", wf.read_text(encoding="utf-8"), re.M):
                if uses.startswith("./"):
                    continue
                self.assertRegex(uses, r"^[\w.-]+/[\w./-]+@[0-9a-f]{40}$", f"{wf.name}: {uses} is not pinned by commit")

    def test_sshield_tests_run_on_any_push_that_touches_the_copy(self):
        # It ran for pull requests only, so a branch nobody opened a pull
        # request from was invisible until it reached main - which is how the
        # copy sat seven files behind on dev2 with nothing saying so.
        text = (REPO / ".github" / "workflows" / "shield-tests.yml").read_text(encoding="utf-8")
        triggers = text.split("\non:", 1)[1].split("\npermissions:", 1)[0]
        self.assertRegex(triggers, r"(?m)^  push:\n    paths:\n")
        # No branch filter: a push to any branch is what a guard has to see.
        self.assertNotRegex(triggers, r"(?m)^    branches:")
        for path in ("components/sadimshield/**", "shield/**", "extensions/wasl/**"):
            self.assertIn(f"      - {path}", triggers)

    def test_the_pin_drift_report_cannot_fail_a_run(self):
        # Reporting that the pin is behind upstream is useful; making it a gate
        # means someone else's commit can block this repository's work, and the
        # check gets removed the first time that happens.
        text = (REPO / ".github" / "workflows" / "shield-tests.yml").read_text(encoding="utf-8")
        drift = text.split("\n  drift:\n", 1)[1]
        self.assertRegex(drift, r"(?m)^    if: github\.event_name == 'push'$")
        self.assertIn("continue-on-error: true", drift)
        self.assertIn("::warning::", drift)
        self.assertNotIn(": write", drift.split("steps:", 1)[0])

    def test_top_level_permissions_are_empty(self):
        for wf in self.files:
            self.assertRegex(wf.read_text(encoding="utf-8"), r"(?m)^permissions: \{\}$", f"{wf.name}: set permissions: {{}} at the top")

    def test_write_access_only_in_publish(self):
        for wf in self.files:
            text = wf.read_text(encoding="utf-8")
            self.assertNotIn("write-all", text, wf.name)
            writes = write_grants(text)
            if wf.name in ("publish-draft.yml", "stage-release.yml"):
                self.assertEqual(writes, ["contents"], wf.name)
            elif wf.name == "delete-draft.yml":
                # actions: write only to delete the closed pull request's own
                # caches, in the one job that checks out nothing.
                self.assertEqual(writes, ["contents", "actions"], wf.name)
                self.assertEqual(text.count("actions/caches"), 2, wf.name)
            elif wf.name.startswith("build-"):
                # The calls to publish-draft.yml (test builds) and
                # stage-release.yml (release.yml's builds) grant what those
                # jobs need; the build job itself only reads.
                self.assertEqual(writes, ["contents", "contents"], wf.name)
            elif wf.name == "release.yml":
                # Started by hand on main only (the plan job refuses another
                # ref): the two build calls (their publish job is skipped for
                # release channels), the call that stages the partial updates
                # (stage-release.yml, which runs no build code) and the signing
                # job, which stages the release behind the protected release
                # environment. The partials job itself only reads.
                self.assertRegex(text, r"(?m)^on:\n  workflow_dispatch:\n")
                self.assertNotRegex(text, r"(?m)^  (push|pull_request|schedule):")
                self.assertIn('if [ "$GITHUB_REF" != refs/heads/main ]; then', text)
                # Write access belongs to these jobs and no others, named here
                # so a new job that asks for it fails until someone says why it
                # needs it, and so a test job can never hold one.
                grants = {
                    job: scopes
                    for job, scopes in job_permissions(text).items()
                    if "write" in scopes.values()
                }
                self.assertEqual(
                    grants,
                    {
                        # The two builds call publish-draft.yml and
                        # stage-release.yml, whose own jobs write.
                        "windows": {"contents": "write", "pull-requests": "read"},
                        "linux": {"contents": "write", "pull-requests": "read"},
                        # The call that stages the partial updates.
                        "stage-partials": {"contents": "write"},
                        # The signing job, behind the protected environment.
                        "sign": {"contents": "write"},
                        # Publishing what was signed: the release, its update
                        # files, and the pull request that records the channel.
                        "publish": {"contents": "write", "pull-requests": "write"},
                    },
                    wf.name,
                )
                self.assertIn("    environment: release\n    permissions:\n      contents: write\n", text)
            elif wf.name == "upstream-check.yml":
                # The propose job pushes the rebase branch and opens its pull request
                # and issue; it never runs for a pull request and checks out nothing.
                self.assertIn("if: github.event_name != 'pull_request' && needs.check.outputs.newer == 'true'", text)
                self.assertEqual(writes, ["contents", "pull-requests", "issues"], wf.name)
            elif wf.name == "publish-updates.yml":
                # Uploads update files made from updates/channels.json on main
                # (a reviewed pull request) to the `updates` prerelease, or
                # empties a channel by hand. It runs no pull request code.
                self.assertRegex(text, r"(?m)^on:\n  push:\n    branches: \[main\]\n")
                self.assertNotRegex(text, r"(?m)^  (pull_request|schedule):")
                self.assertIn('if [ "$GITHUB_REF" != refs/heads/main ]; then', text)
                self.assertEqual(writes, ["contents"], wf.name)
            elif wf.name == "crash-summary.yml":
                # Daily or by hand: commits the public crash record to the
                # crash-data branch, from main's scripts only.
                self.assertRegex(text, r"(?m)^on:\n  schedule:\n")
                self.assertNotRegex(text, r"(?m)^  (push|pull_request):")
                self.assertIn("ref: main", text)
                self.assertIn("git push --quiet origin crash-data", text)
                self.assertEqual(text.count("git push"), 1)
                self.assertEqual(writes, ["contents"], wf.name)
            elif wf.name == "bench-esr.yml":
                # The bench reads the branch's draft release, and a draft is
                # invisible to a read-only token: with contents: read the
                # release list came back without the draft that was there and
                # the first step failed on it (run 50762175827, 2026-12-21).
                # The job holds the smallest token that can see a draft, and it
                # is by hand only, so no pull request's code ever runs with it.
                # It writes nothing: no release, no push, no artifact beyond
                # the run's own upload.
                self.assertRegex(text, r"(?m)^on:\n  workflow_dispatch:\n")
                self.assertNotRegex(text, r"(?m)^  (push|pull_request|schedule):")
                self.assertEqual(writes, ["contents"], wf.name)
                self.assertNotIn("git push", text, wf.name)
                self.assertNotIn("gh release create", text, wf.name)
                self.assertNotIn("gh release upload", text, wf.name)
                self.assertNotIn("gh release edit", text, wf.name)
            elif wf.name == "deploy-site.yml":
                # The relay job only starts this workflow on main for a published
                # release; the deploy job keeps a read-only token.
                self.assertEqual(writes, ["actions"], wf.name)
                self.assertIn("    permissions:\n      actions: write\n    steps:\n      - name: Start the deploy on main\n", text)
                self.assertIn('run: gh workflow run deploy-site.yml --ref main -R "$GITHUB_REPOSITORY"\n', text)
                self.assertEqual(text.count("actions: write"), 1)
            else:
                self.assertEqual(writes, [], f"{wf.name} asks for write access")

    def test_commented_write_grant_is_counted(self):
        text = "    permissions:\n      contents: write # a reason\n      issues: write\n      pull-requests: read\n"
        self.assertEqual(write_grants(text), ["contents", "issues"])

    def test_no_privileged_triggers(self):
        for wf in self.files:
            text = wf.read_text(encoding="utf-8")
            self.assertNotIn("workflow_run", text, f"{wf.name} uses workflow_run")
            self.assertNotIn("pull_request_target", text, f"{wf.name} uses pull_request_target")

    def test_delete_draft_runs_no_pull_request_code(self):
        # delete-draft.yml (R6.3): closed events only, this repository's
        # branches only, no checkout, no action at all, and it deletes only
        # drafts with the branch's exact name.
        text = (REPO / ".github/workflows/delete-draft.yml").read_text(encoding="utf-8")
        self.assertRegex(text, r"(?m)^  pull_request:\n    types: \[closed\]$")
        self.assertIn("if: github.event.pull_request.head.repo.full_name == github.repository", text)
        self.assertNotRegex(text, r"(?m)^\s*(-\s+)?uses:", "delete-draft.yml must use no action")
        self.assertNotIn("checkout", text.replace("checks out nothing", ""))
        # The branch reaches the script only through env:, and the filter still
        # reads it from the environment rather than from its own text. It grew a
        # second arm on 2026-12-24, when a draft started being named for its
        # commit: "Test build: <sha> (<branch>)".
        self.assertIn("select(.draft and (.name == env.RELEASE_NAME", text)
        self.assertIn("endswith(env.BRANCH_SUFFIX)", text)
        self.assertIn('RELEASE_NAME="Test build: $BRANCH"', text)
        # Its caches step deletes only the closed pull request's own caches.
        self.assertIn('ref="refs/pull/$PR_NUMBER/merge"', text)
        self.assertIn('[[ "$PR_NUMBER" =~ ^[0-9]+$ ]]', text)
        self.assertIn('actions/caches?ref=$ref&per_page=100', text)

    def test_builds_trigger_on_every_code_folder(self):
        # A list of included paths misses every new top-level folder; builds
        # and security checks exclude documentation instead.
        for name in ("build-linux.yml", "build-windows.yml", "security.yml"):
            text = (REPO / ".github/workflows" / name).read_text(encoding="utf-8")
            block = text.split("  pull_request:\n", 1)[1].split("  workflow_dispatch:", 1)[0]
            self.assertIn("      - '**'\n", block, name)
            for line in re.findall(r"(?m)^      - (.+)$", block):
                ok = line in ("'**'", "docs/design/Branding.svg", "brand/sadim/**") or line.startswith("'!")
                self.assertTrue(ok, f"{name}: {line} narrows the trigger")

    def test_publish_stops_for_closed_pull_requests(self):
        text = (REPO / ".github/workflows/publish-draft.yml").read_text(encoding="utf-8")
        # On its own line, so set -e stops the job when gh api fails.
        self.assertIn('\n            state="$(gh api "repos/$GH_REPO/pulls/$PR_NUMBER" --jq .state)"\n', text)
        self.assertIn('if [ "$state" != "open" ]; then', text)

    def test_caches_are_scoped_to_their_branch(self):
        # Owner's decision, 2026-12-10 (R6.6): every cache key and restore-key
        # starts with the branch's hash, so no build falls back to a cache
        # another branch saved. The package handoff key is unique to its run.
        run_unique = (
            "steps.handoff.outputs.key",
            "steps.toolchains.outputs.cache-primary-key",
            "inputs.cache-key",
            # release.yml's own run's update test files and partial updates.
            "${{ github.run_id }}",
            # release.yml's partials job reads the builds' handoff to their
            # stage jobs, saved under the run-unique key above.
            "needs.windows.outputs.cache-key",
            "needs.linux.outputs.cache-key",
            # The update tests restore the sign job's run-unique key above.
            "needs.sign.outputs.update-test-key",
        )
        for wf in self.files:
            text = wf.read_text(encoding="utf-8")
            for field, value in re.findall(r"(?m)^\s+(key|restore-keys):\s*(.+)$", text):
                if field == "key" and any(k in value for k in run_unique):
                    continue
                self.assertRegex(value, r"^[a-z0-9-]+-\$\{\{ env\.CACHE_SCOPE \}\}-", f"{wf.name}: {field}: {value}")
            if "CACHE_SCOPE" in text:
                self.assertIn("BRANCH: ${{ github.head_ref || github.ref_name }}", text, wf.name)
                self.assertIn("sha256sum | cut -c1-16", text, wf.name)

    def test_checkout_keeps_no_token(self):
        for wf in self.files:
            lines = wf.read_text(encoding="utf-8").splitlines()
            for i, line in enumerate(lines):
                if "actions/checkout@" in line:
                    block = "\n".join(lines[i : i + 6])
                    self.assertIn("persist-credentials: false", block, f"{wf.name}:{i + 1}")

    def test_jobs_have_timeouts(self):
        for wf in self.files:
            text = wf.read_text(encoding="utf-8")
            jobs = re.split(r"(?m)^  ([\w-]+):\n", text.split("\njobs:\n", 1)[1])[1:]
            for name, body in zip(jobs[::2], jobs[1::2]):
                if re.search(r"(?m)^    uses: ", body):
                    continue  # a reusable workflow call; the called job has its own
                self.assertRegex(body, r"(?m)^    timeout-minutes: \d+$", f"{wf.name}: job {name} has no timeout")

    def test_no_untrusted_expressions_in_scripts(self):
        # ${{ }} inside run: is pasted into the script before it runs, so
        # anything a pull request author controls must go through env: instead.
        risky = re.compile(r"\$\{\{[^}]*(github\.event\.|github\.head_ref|github\.ref_name|inputs\.|needs\.[^}]*outputs)")
        for wf in self.files:
            in_run, indent = False, 0
            for n, line in enumerate(wf.read_text(encoding="utf-8").splitlines(), 1):
                stripped = line.lstrip()
                cur = len(line) - len(stripped)
                if in_run and stripped and cur <= indent:
                    in_run = False
                m = re.match(r"^(\s*)(?:-\s+)?run:\s*(.*)$", line)
                if m:
                    indent = len(m.group(1))
                    in_run = m.group(2).startswith(("|", ">"))
                    self.assertIsNone(risky.search(m.group(2)), f"{wf.name}:{n}")
                    continue
                if in_run:
                    self.assertIsNone(risky.search(line), f"{wf.name}:{n}: {line.strip()}")

    def test_builds_wait_for_the_build_label(self):
        # Builds were $67.89 of the repository's $68.77 on Blacksmith in the 30 days to 2026-12-11, nearly all from
        # pull request pushes (internal architecture notes section 11): a pull request builds only while labelled "build",
        # and a pull request from a fork never builds (the repository is public since 2026-12-11).
        for name in ("build-linux.yml", "build-windows.yml"):
            text = (REPO / ".github/workflows" / name).read_text(encoding="utf-8")
            self.assertEqual(label_gate_problems(text), [], name)
            self.assertIn("  push:\n    branches: [main]\n", text, name)

    def test_a_missing_label_gate_is_caught(self):
        text = (REPO / ".github/workflows/build-linux.yml").read_text(encoding="utf-8")
        self.assertEqual(len(label_gate_problems(text.replace(BUILD_GATE, ""))), 1)
        self.assertEqual(len(label_gate_problems(text.replace(FORK_GATE, ""))), 1)
        self.assertEqual(len(label_gate_problems(text.replace("head.repo.full_name == github.repository)\n    #",
                                                              "head.repo.full_name != '')\n    #"))), 1)
        self.assertEqual(len(label_gate_problems(text.replace(", labeled]", "]"))), 1)
        self.assertEqual(len(label_gate_problems(text.replace("-idle-", "-"))), 1)

    def test_cheap_checks_run_without_the_label(self):
        # The branding art and Saqr Icons checks are their own 2 vCPU job, outside the gate.
        text = (REPO / ".github/workflows/build-windows.yml").read_text(encoding="utf-8")
        generated = text.split("\n  generated:\n", 1)[1].split("\n  build:\n", 1)[0]
        self.assertIn("runs-on: ubuntu-24.04", generated)
        self.assertNotIn("if:", generated)
        for step in ("- name: Branding art", "- name: Saqr Icons"):
            self.assertIn(step, generated)
        self.assertIn("    needs: generated\n", text)
    def test_safe_browsing_key_only_in_release(self):
        # H1: a repository secret is readable by any workflow that names it, so
        # only release.yml may, and pull request builds never get the key.
        # check-setup.yml, run by hand, passes the secret to one step that
        # prints whether it is set and never its value.
        for wf in self.files:
            if wf.name not in ("release.yml", "check-setup.yml"):
                # (SADIM_SAFEBROWSING_KEYFILE, the path the builds write, is not the secret)
                self.assertNotRegex(wf.read_text(encoding="utf-8"), r"SADIM_SAFEBROWSING_KEY\b", wf.name)

    def test_shield_signing_key_only_in_shield_publish(self):
        # The key that signs SShield's lists lives in the shield environment
        # (main only) and one workflow reads it. Any other workflow naming it
        # could sign a bundle, and a signed bundle reaches every install.
        for wf in self.files:
            if wf.name != "shield-publish.yml":
                self.assertNotRegex(wf.read_text(encoding="utf-8"), r"SADIM_SHIELD_SIGNING_KEY", wf.name)
        text = (REPO / ".github/workflows/shield-publish.yml").read_text(encoding="utf-8")

        def job(name):
            body = text.split(f"\n  {name}:\n", 1)[1]
            return re.split(r"(?m)^  [\w-]+:\n", body, maxsplit=1)[0]

        self.assertEqual(text.count("secrets.SADIM_SHIELD_SIGNING_KEY"), 1)
        publish = job("publish")
        # The job with the key and the Cloudflare token is the one in the
        # environment, on main; the job before it holds no secret at all.
        self.assertIn("    environment: shield\n", publish)
        self.assertIn("if: github.ref == 'refs/heads/main'", publish)
        self.assertNotIn("secrets.", job("build"))
        self.assertIn("github.ref == 'refs/heads/main'", job("build"))
        self.assertRegex(text, r"(?m)^on:\n  schedule:\n")
        self.assertNotRegex(text, r"(?m)^  (push|pull_request):")
        # The key file is private, never printed, and removed even on failure.
        self.assertIn("(umask 077; printf '%s\\n' \"$KEY\" > \"$key\")", publish)
        self.assertIn("trap 'rm -f \"$key\"' EXIT", publish)
        self.assertIn("      - name: Remove the key file\n        if: always()\n", publish)
        self.assertNotRegex(publish, r"echo[^\n]*\$KEY")
        # Nothing is deployed before the signed bundle passes the browser's and the gate's checks.
        order = [publish.index(s) for s in ("sign.mjs sign", "sign.mjs verify", "check-protection.mjs --manifest", "wrangler@4.173.1 deploy")]
        self.assertEqual(order, sorted(order))

    # The workflows that may hold the Cloudflare API token. Each one deploys a
    # Worker of its own, which is the only thing the token is for; anything else
    # naming it is a mistake. A new name needs a reason on its line.
    CLOUDFLARE_DEPLOYS = (
        "deploy-site.yml",  # the site and its crash intake
        "shield-publish.yml",  # the signed SShield list
        "shield-crawler-deploy.yml",  # the SShield crawler
        # The sync storage server: its own Worker (sadim-sync) and D1 database,
        # deployed from sync/ by this repository's workflow, in the same
        # `production` environment as the site because it is the same account
        # and the same token.
        "sync-tests.yml",
    )

    def test_cloudflare_token_only_in_deploys(self):
        for wf in self.files:
            if wf.name not in self.CLOUDFLARE_DEPLOYS:
                self.assertNotRegex(wf.read_text(encoding="utf-8"), r"CLOUDFLARE_API_TOKEN", wf.name)

    def test_crawler_worker_deploy_holds_no_signing_key(self):
        # The crawler Worker only finds and judges sites; the list is signed by
        # shield-publish.yml. Its deploy and feed workflows run in the same
        # `shield` environment as the signing key, so neither may name it.
        for name in ("shield-crawler-deploy.yml", "shield-crawler-feed.yml"):
            text = (REPO / ".github/workflows" / name).read_text(encoding="utf-8")
            self.assertNotIn("SADIM_SHIELD_SIGNING_KEY", text, name)
            self.assertNotIn("sign.mjs", text, name)

    # Every secret a workflow names: the workflows that may name it, and the
    # environments a job naming it must run in (None: a repository secret,
    # with the reason). A new secret needs a row here.
    SECRET_HOMES = {
        # Signs what every install runs: only behind the release environment's
        # required reviewer (R6.7, H3).
        "SADIM_MAR_KEY_PRIMARY": ({"release.yml", "check-setup.yml"}, {"release"}),
        "SADIM_SHIELD_SIGNING_KEY": ({"shield-publish.yml"}, {"shield"}),
        # Every deployment above, in one of the two environments that hold the
        # token. sync-tests.yml deploys in `production`, like deploy-site.yml.
        "CLOUDFLARE_API_TOKEN": (set(CLOUDFLARE_DEPLOYS), {"production", "shield"}),
        "SHIELD_CRAWLER_TOKEN": ({"shield-publish.yml", "shield-crawler-deploy.yml", "shield-crawler-feed.yml"},
                                 {"shield"}),
        "TURNSTILE_SECRET_KEY": ({"shield-crawler-deploy.yml"}, {"shield"}),
        # Ships inside the browser; the builds that compile it run outside any
        # environment (docs/SECURITY.md section 6, step 5).
        "SADIM_SAFEBROWSING_KEY": ({"release.yml", "check-setup.yml"}, None),
        "safebrowsing_key": ({"build-linux.yml", "build-windows.yml"}, None),
        # Reads the day's crash counts only (docs/SECURITY.md, Workflows).
        "CRASH_READ_TOKEN": ({"crash-summary.yml"}, None),
    }

    def test_secrets_only_in_their_jobs(self):
        for wf in self.files:
            text = wf.read_text(encoding="utf-8")
            self.assertNotRegex(text, r"secrets:\s*inherit", f"{wf.name} hands every secret on")
            jobs = re.split(r"(?m)^  ([\w-]+):\n", text.split("\njobs:\n", 1)[1])[1:]
            for name, body in zip(jobs[::2], jobs[1::2]):
                env = re.search(r"(?m)^    environment: *(\S+)\s*$", body)
                for secret in set(re.findall(r"secrets\.([A-Za-z_][\w]*)", body)):
                    self.assertIn(secret, self.SECRET_HOMES, f"{wf.name}: job {name} names {secret}, which has no row")
                    workflows, environments = self.SECRET_HOMES[secret]
                    self.assertIn(wf.name, workflows, f"{wf.name}: job {name} may not name {secret}")
                    if environments is not None:
                        self.assertIsNotNone(env, f"{wf.name}: job {name} names {secret} outside an environment")
                        self.assertIn(env.group(1), environments, f"{wf.name}: job {name} names {secret} in {env.group(1)}")

    def test_publish_skips_forks(self):
        for name in ("build-linux.yml", "build-windows.yml"):
            text = (REPO / ".github/workflows" / name).read_text(encoding="utf-8")
            self.assertIn("github.event.pull_request.head.repo.full_name == github.repository", text, name)


class GpgStatus(unittest.TestCase):
    """R5: a signature counts only if gpg calls it good and it is the pinned key's (S6)."""

    FPR = "14F26682D0916CDD81E37B6D61B7B526D98F0353"
    # gpg 2.4's status lines for Mozilla's signature on 153.9.0esr's SHA256SUMS (2026-12-11).
    GOOD = (
        "[GNUPG:] NEWSIG\n"
        "[GNUPG:] KEYEXPIRED 1684354261\n"
        "[GNUPG:] KEY_CONSIDERED 14F26682D0916CDD81E37B6D61B7B526D98F0353 0\n"
        "[GNUPG:] GOODSIG 678E455D76767AA3 Mozilla Software Releases <release@mozilla.com>\n"
        "[GNUPG:] VALIDSIG 827E658608679618CD349F93678E455D76767AA3 2026-12-02 1796217197 0 4 0 1 10 00 "
        "14F26682D0916CDD81E37B6D61B7B526D98F0353\n"
        "[GNUPG:] TRUST_UNDEFINED 0 pgp\n"
    )

    def signed_by(self, status, fpr=FPR):
        script = 'source "$1"; signed_by "$2" "$3"'
        run = subprocess.run(["bash", "-c", script, "_", str(REPO / "scripts/gpg-status.sh"), status, fpr])
        return run.returncode == 0

    def test_good_signature_by_the_pinned_key(self):
        self.assertTrue(self.signed_by(self.GOOD))

    def test_expired_unused_subkeys_do_not_matter(self):
        self.assertIn("KEYEXPIRED", self.GOOD)
        self.assertTrue(self.signed_by(self.GOOD))

    def test_revoked_or_expired_signing_key_is_refused(self):
        for word in ("REVKEYSIG", "EXPKEYSIG", "EXPSIG", "BADSIG"):
            self.assertFalse(self.signed_by(self.GOOD.replace("GOODSIG", word)), word)

    def test_validsig_alone_is_refused(self):
        self.assertFalse(self.signed_by(self.GOOD.replace("[GNUPG:] GOODSIG", "[GNUPG:] NOTE")))

    def test_a_second_bad_signature_is_refused(self):
        self.assertFalse(self.signed_by(self.GOOD + "[GNUPG:] ERRSIG 0000000000000000 1 10 00 1796217197 9 -\n"))

    def test_another_key_is_refused(self):
        self.assertFalse(self.signed_by(self.GOOD, "EF6E286DDA85EA2A4BA7DE684E2C6E8793298290"))

    def test_empty_status_is_refused(self):
        self.assertFalse(self.signed_by(""))

    def test_every_download_uses_it(self):
        for name in ("fetch-source.sh", "fetch-tor.sh", "check-tor.sh"):
            text = (REPO / "scripts" / name).read_text(encoding="utf-8")
            self.assertIn('source "$repo/scripts/gpg-status.sh"', text, name)
            self.assertIn("signed_by ", text, name)
            self.assertNotIn("VALIDSIG", text, f"{name} checks VALIDSIG itself")


class ReleaseChain(unittest.TestCase):
    """R5, R6: what reaches a signed release (internal audit notes S1, S2, S4)."""

    def wf(self, name):
        return (REPO / ".github/workflows" / name).read_text(encoding="utf-8")

    def job(self, text, name):
        body = text.split(f"\n  {name}:\n", 1)[1]
        return re.split(r"(?m)^  [\w-]+:\n", body, maxsplit=1)[0]

    def test_signing_in_ci_is_off_until_the_environment_is_protected(self):
        # S1: with no protected environment the MAR key would be readable by
        # any workflow a writer pushes. Only the owner turns it on, by setting
        # an admin-only repository variable once `release` has a reviewer.
        sign = self.job(self.wf("release.yml"), "sign")
        cond = re.search(r"(?m)^    if: (.+)$", sign).group(1)
        # Every way through the condition needs the variable: an `&&` chain only.
        self.assertNotIn("||", cond)
        self.assertIn("vars.SADIM_RELEASE_ENV_PROTECTED == 'true'", cond.split(" && "))
        self.assertIn("environment: release", sign)
        self.assertIn("internal audit notes S1", sign)

    def test_release_builds_use_no_cache(self):
        # S2: a build for release.yml (dev, beta or release; the only builds
        # with a version) compiles from nothing, so no branch can plant an
        # object or a toolchain in a signed package.
        for name in ("build-linux.yml", "build-windows.yml"):
            lines = self.wf(name).splitlines()
            steps = [i for i, l in enumerate(lines) if re.match(r"^      - (name|uses):", l)]
            for start, end in zip(steps, steps[1:] + [len(lines)]):
                block = "\n".join(lines[start:end])
                caches_build = ("SCCACHE_DIR" in block or "MOZBUILD_STATE_PATH" in block) and "actions/cache/" in block
                if caches_build or "SADIM_SCCACHE=1" in block or "--stop-server" in block:
                    self.assertIn("inputs.version == ''", block, f"{name}: {lines[start].strip()}")

    def step(self, text, name):
        return text.split(f"      - name: {name}\n", 1)[1].split("\n      - ", 1)[0]

    def test_sign_job_restores_no_package_from_the_actions_cache(self):
        # Release run 49032482592: the Actions cache evicted the Windows
        # packages while the sign job waited for approval. The sign job takes
        # them from the run's staging draft and checks each against the sha256
        # its build job printed, which reaches it through the run.
        release = self.wf("release.yml")
        sign = self.job(release, "sign")
        self.assertNotIn("actions/cache/restore", sign)
        self.assertNotIn("outputs.cache-key", sign)
        download = self.step(sign, "Download the builds from the staging draft")
        self.assertIn("WIN_SHA256: ${{ needs.windows.outputs.sha256 }}", download)
        self.assertIn("LINUX_SHA256: ${{ needs.linux.outputs.sha256 }}", download)
        # The partial updates come the same way, checked against the sha256
        # the partials job printed.
        self.assertIn("      PARTIAL_SHA256: ${{ needs.partials.outputs.sha256 }}\n", sign)
        self.assertIn("for pair in $WIN_SHA256 $LINUX_SHA256 $PARTIAL_SHA256; do", download)
        self.assertIn('export RELEASE_NAME="Staging: run $GITHUB_RUN_ID"', download)
        self.assertIn("select(.draft and .name == env.RELEASE_NAME)", download)
        self.assertIn('(cd out && sha256sum --check --strict "$sums")', download)
        # Every file the signing step reads has a printed sha256.
        self.assertIn("for f in $WIN_FILES $WIN_MAR $LINUX_FILE $LINUX_MAR $WIN_SYMBOLS $LINUX_SYMBOLS; do", download)
        self.assertLess(sign.index("Download the builds from the staging draft"), sign.index("- name: Sign, verify"))

    def test_partials_job_holds_no_key_and_cannot_write(self):
        # The partials job compiles Mozilla's update tools and runs them on the
        # builds, so it gets a read-only token, no secret and no environment;
        # it checks the builds and the release it starts from before using them.
        # stage-partials, which runs no build code, uploads what it made, and
        # only the sign job signs it.
        release = self.wf("release.yml")
        partials = self.job(release, "partials")
        self.assertIn("    permissions:\n      contents: read\n", partials)
        self.assertEqual(write_grants(partials), [])
        self.assertNotIn("secrets.", partials)
        self.assertNotIn("environment:", partials)
        self.assertIn('(cd out && sha256sum --check --strict "$sums")', partials)
        self.assertIn('sha512sum --check --strict', partials)
        self.assertIn("scripts/fetch-source.sh", partials)
        stage = self.job(release, "stage-partials")
        self.assertIn("    needs: partials\n", stage)
        self.assertIn("    uses: ./.github/workflows/stage-release.yml\n", stage)
        self.assertIn("      sha256: ${{ needs.partials.outputs.sha256 }}\n", stage)
        sign = self.job(release, "sign")
        self.assertIn("    needs: [check, windows, linux, partials, stage-partials]\n", sign)
        # Every partial is signed and verified like a complete MAR before
        # make-update-xml.py records it.
        signing = self.step(sign, "Sign, verify, write the update files")
        self.assertIn('scripts/sign-mar.sh verify "release/$name" updates/certs/release_primary.der', signing)
        self.assertLess(signing.index('scripts/sign-mar.sh verify "release/$name"'), signing.index("make-update-xml.py add-partial"))

    def test_staging_draft_is_kept_for_a_rerun_until_signed(self):
        # The sign job deletes this run's staging draft last, and only when
        # every step before it passed, so a rerun of that job alone finds it.
        sign = self.job(self.wf("release.yml"), "sign")
        delete = self.step(sign, "Delete the staging draft")
        self.assertIn("        if: steps.key.outputs.present == 'true'\n", delete)
        self.assertNotRegex(delete, r"always\(\)|failure\(\)|cancelled\(\)|continue-on-error")
        self.assertIn('export RELEASE_NAME="Staging: run $GITHUB_RUN_ID"', delete)
        self.assertIn("select(.draft and .name == env.RELEASE_NAME)", delete)
        self.assertEqual(sign.rstrip().rsplit("\n      - name: ", 1)[1].split("\n", 1)[0], "Delete the staging draft")
        # A rerun replaces only the draft an earlier attempt of the same run made.
        staged = self.step(sign, "Stage a draft release")
        self.assertIn('RUN_MARK="(release run $GITHUB_RUN_ID)"', staged)
        self.assertIn("contains(env.RUN_MARK)", staged)

    def test_release_builds_stage_their_files(self):
        # Each release build hands its files to stage-release.yml as soon as it
        # ends; the build job keeps a read-only token and prints the sha256.
        for name in ("build-linux.yml", "build-windows.yml"):
            text = self.wf(name)
            build = self.job(text, "build")
            self.assertIn("    permissions:\n      contents: read\n    outputs:\n", build, name)
            self.assertIn("      sha256: ${{ steps.sums.outputs.sha256 }}\n", build, name)
            self.assertIn('echo "sha256=${pairs% }" >> "$GITHUB_OUTPUT"', self.step(build, "Checksums"), name)
            stage = self.job(text, "stage")
            self.assertIn("    needs: build\n", stage, name)
            self.assertIn("    if: inputs.version != ''\n", stage, name)
            self.assertIn("    uses: ./.github/workflows/stage-release.yml\n", stage, name)
            self.assertIn("      sha256: ${{ needs.build.outputs.sha256 }}\n", stage, name)
            self.assertIn("        value: ${{ jobs.build.outputs.sha256 }}\n", text, name)

    def test_stage_job_runs_no_build_code(self):
        # stage-release.yml writes, so it checks out nothing, runs only the
        # cache restore, checks every file and name, and never publishes.
        text = self.wf("stage-release.yml")
        self.assertRegex(text, r"(?m)^on:\n  workflow_call:\n")
        self.assertNotRegex(text, r"(?m)^  (push|pull_request|schedule|workflow_dispatch):")
        self.assertNotIn("checkout", text)
        uses = re.findall(r"(?m)^\s*(?:-\s+)?uses:\s*(\S+)", text)
        self.assertEqual(uses, ["actions/cache/restore@55cc8345863c7cc4c66a329aec7e433d2d1c52a9"])
        self.assertEqual(re.findall(r"(?m)^  ([\w-]+):\n", text.split("\njobs:\n", 1)[1]), ["stage"])
        self.assertIn('(cd out && sha256sum --check --strict "$sums")', text)
        self.assertIn(r'[[ "$name" =~ ^sadim-[A-Za-z0-9._-]+\.(zip|tar\.xz|installer\.exe|mar)$ ]]', text)
        self.assertIn('export RELEASE_NAME="Staging: run $GITHUB_RUN_ID"', text)
        self.assertIn("-F draft=true", text)
        self.assertNotRegex(text, r"draft=false|gh release (edit|create)|-X PATCH")

    def test_release_needs_dangerous_site_protection(self):
        # H1: no release without dangerous-site protection,
        # SShield's own list or Google Safe Browsing. The first job runs the
        # gate before anything is built, and the gate passes only on one of them.
        release = self.wf("release.yml")
        check = self.job(release, "check")
        step = check.split("      - name: Dangerous-site protection\n", 1)[1].split("\n      - name:", 1)[0]
        self.assertIn("SAFEBROWSING_KEY: ${{ secrets.SADIM_SAFEBROWSING_KEY }}", step)
        self.assertIn("run: node scripts/check-protection.mjs", step)
        self.assertLess(check.index("Dangerous-site protection"), check.index("- name: Plan"))
        self.assertNotIn("continue-on-error", step)
        gate = (REPO / "scripts/check-protection.mjs").read_text(encoding="utf-8")
        # S4: a set secret that the build never reads ships Safe Browsing off.
        self.assertIn('mozconfig.includes("--with-google-safebrowsing-api-keyfile")', gate)
        self.assertIn('readFileSync("mozconfigs/common", "utf8")', gate)
        # SShield's list counts only when signed by a pinned key, fresh and not empty.
        for needle in ("PINNED_KEYS", "verifyEnvelope(", "parseManifest(manifest, { now })",
                       "MAX_LIST_AGE_DAYS", 'l.category == "dangerous" && l.rules > 0', "list.sha256",
                       "process.exit(1)"):
            self.assertIn(needle, gate)
        # Each pass and failure is run in tests/shield/protection.test.mjs.
        self.assertTrue((REPO / "tests/shield/protection.test.mjs").exists())
        # ...and the build does read it: release.yml hands the secret to both
        # builds, which write it to the file mozconfigs/common passes on.
        for job in ("windows", "linux"):
            self.assertIn("    secrets:\n      safebrowsing_key: ${{ secrets.SADIM_SAFEBROWSING_KEY }}\n",
                          self.job(release, job), job)
        common = (REPO / "mozconfigs/common").read_text(encoding="utf-8")
        self.assertIn('if [ -n "$SADIM_SAFEBROWSING_KEYFILE" ]; then\n'
                      '  ac_add_options --with-google-safebrowsing-api-keyfile="$SADIM_SAFEBROWSING_KEYFILE"\nfi', common)
        apply = (REPO / "scripts/apply.sh").read_text(encoding="utf-8")
        self.assertIn('pref("browser.safebrowsing.phishing.enabled", true);', apply)
        for name in ("build-linux.yml", "build-windows.yml"):
            text = self.wf(name)
            step = text.split("      - name: Safe Browsing key\n", 1)[1].split("\n      - name:", 1)[0]
            self.assertIn("if: inputs.version != ''", step, name)
            self.assertIn("KEY: ${{ secrets.safebrowsing_key }}", step, name)
            self.assertIn("SADIM_SAFEBROWSING_KEYFILE=", step, name)


class AboutLicense(unittest.TestCase):
    """about:license credits what Sadim adds."""

    PAGE = "licenses/sadim-licenses.html"

    def page(self):
        return (REPO / self.PAGE).read_text(encoding="utf-8")

    def test_every_included_notice_is_copied_and_no_line_is_a_directive(self):
        page = self.page()
        apply = (REPO / "scripts/apply.sh").read_text(encoding="utf-8")
        names = re.findall(r"(?m)^#include sadim-licenses/(\S+)$", page)
        # The preprocessor reads any other line that starts with a hash.
        self.assertEqual([l for l in page.splitlines() if l.startswith("#")], [f"#include sadim-licenses/{n}" for n in names])
        self.assertEqual(
            sorted(names),
            sorted(["NOTICE", "LICENSE-CC-BY-4.0", "LICENSE-LUCIDE", "Sora-OFL.txt", "IBMPlexSansArabic-OFL.txt", "adhan-LICENSE.txt"]),
        )
        sources = {
            "NOTICE": "theme/NOTICE",
            "LICENSE-CC-BY-4.0": "theme/LICENSE-CC-BY-4.0",
            "LICENSE-LUCIDE": "theme/LICENSE-LUCIDE",
            "Sora-OFL.txt": "theme/toolkit/themes/shared/sadim/fonts/Sora-OFL.txt",
            "IBMPlexSansArabic-OFL.txt": "theme/toolkit/themes/shared/sadim/fonts/IBMPlexSansArabic-OFL.txt",
            "adhan-LICENSE.txt": "homepage/lib/adhan-LICENSE.txt",
        }
        for name, path in sources.items():
            text = (REPO / path).read_text(encoding="utf-8")
            self.assertEqual([l for l in text.splitlines() if l.startswith("#")], [], path)
            self.assertNotIn("<", text, path)
        self.assertIn('cp "$repo"/theme/LICENSE-* "$repo/theme/NOTICE"', apply)
        self.assertIn("fonts/*-OFL.txt", apply)
        self.assertIn('"$repo/homepage/lib/adhan-LICENSE.txt" "$licdir/sadim-licenses/"', apply)
        # wireproxy's notice names an address in angle brackets, which a <pre> would read as a tag, so the page
        # carries it escaped instead of including the file.
        wireproxy = (REPO / "vpn/bin/LICENSE-wireproxy").read_text(encoding="utf-8").strip()
        self.assertIn(wireproxy, html.unescape(page))
        self.assertIn('cp "$repo/licenses/sadim-licenses.html" "$licdir/sadim-licenses.html"', apply)

    def test_about_license_lists_the_page(self):
        patch = (REPO / "patches/0162-sadim-licenses.patch").read_text(encoding="utf-8")
        self.assertIn("+#include sadim-licenses.html", patch)
        self.assertIn('+      <li><a href="about:license#sadim-additions">Sadim additions</a>', patch)
        self.assertIn('<a id="sadim-additions">', self.page())
        self.assertIn("0162-sadim-licenses.patch", (REPO / "patches/README.md").read_text(encoding="utf-8"))

    def test_every_addition_is_credited(self):
        page = self.page()
        for text in (
            "Saqr Icons", "CC BY 4.0", "Lucide", "ISC", "Feather", "Sora", "IBM Plex Sans Arabic",
            "SIL Open Font License", "wireproxy", "wireguard-go", "gVisor", "golang.org/x", "go-socks5",
            "tor", "lyrebird", "OpenSSL", "libevent", "adhan", "GeoNames",
        ):
            self.assertIn(text, page)

    def test_every_filter_list_is_credited_with_its_licence(self):
        import json

        page = self.page()
        for source in json.loads((REPO / "shield/sources.json").read_text(encoding="utf-8"))["lists"]:
            for key in ("title", "source", "licence", "licenceUrl"):
                self.assertIn(source[key], page, f"{source['id']} {key}")


class VpnBridge(unittest.TestCase):
    """The VPN never keeps or logs the bridge's output, which names every host it resolves (S17)."""

    def test_bridge_output_is_drained_not_kept(self):
        text = (REPO / "vpn/SadimVPNBridge.sys.mjs").read_text(encoding="utf-8")
        self.assertIn("while (await pipe.readString())", text)
        self.assertNotRegex(text, r"=\s*await\s+pipe\.readString\(")


if __name__ == "__main__":
    unittest.main()
