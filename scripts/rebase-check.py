#!/usr/bin/env python3
# This Source Code Form is subject to the terms of the Mozilla Public
# License, v. 2.0. If a copy of the MPL was not distributed with this
# file, You can obtain one at http://mozilla.org/MPL/2.0/.
"""Check that Sadim's files still fit an extracted Firefox source tree.

scripts/rebase.sh runs this after fetching a new ESR version. scripts/apply.sh
stops at the first problem; this collects every problem first, so one run
lists all the work a rebase needs:

1. patches/README.md has a reason for every patch (scripts/check-patches.py).
2. Every patch applies exactly, in name order, on a copy of the files it
   touches. Fuzz is off here, as in scripts/apply.sh: a hunk whose context no
   longer matches is a failure, not a patch that landed a few lines off.
3. Every theme/ icon replaces a file Firefox still has, and no theme/**/sadim/
   file collides with a new Firefox file (both whole-file copies).
4. Every l10n/ overlay file has its original, every message id in it still
   exists, and Mozilla's Arabic has no unknown form of «لسان». A file under a
   sadim/ folder is Sadim's own and has no original. An Arabic message may be
   one Mozilla's Arabic has not translated yet: it is fine when the en-US
   original has it, after Sadim's patches (scripts/apply-l10n.py adds it the
   same way).
5. Every preference name Sadim sets or locks is still read, by Firefox's
   source or by Sadim's own code: settings/prefs.js, settings/locked-prefs.js
   and the Tor window's own prefs. A name nothing reads is a failure, not a
   warning: a renamed pref does nothing, and a lock on a renamed pref protects
   nothing, both without a word.
6. Mozilla's unofficial branding, the base of Sadim's, still exists; the files
   in it that Sadim does not replace are listed.
7. scripts/apply.sh itself runs on the tree (the authority; it changes the
   tree, so it runs last). It leaves a marker, and a second run on the same
   tree stops before the checks: every patch then reads "already applied",
   which looks like the patches stopped applying rather than like a tree
   that has been patched once already.
8. After it, every file a jar.mn marks preprocessed (*) still has a directive:
   Mozilla's preprocessor fails a file with none, and the build stops with no
   message an hour in (a whole-file copy such as settings/default-bookmarks.html
   can drop Firefox's first line).

Usage: rebase-check.py <firefox-source> [--report FILE] [--title TEXT]
       [--platform linux-x86_64]
Exit status: 0 when nothing failed (warnings allowed), 1 otherwise,
2 when the tree has already been patched by an earlier run.
"""

import argparse
import datetime
import importlib.util
import json
import re
import shutil
import subprocess
import sys
import tempfile
from pathlib import Path

REPO = Path(__file__).resolve().parent.parent

# Written into the tree once scripts/apply.sh has run on it. apply.sh patches in
# place, so a second check on the same tree would find every patch already
# there and report it as a failure of the patches. The marker makes that a
# message about the tree instead.
MARKER = ".sadim-rebase-check.json"


def marker_path(src):
    return src / MARKER


def write_marker(src, state, detail=""):
    """Record that this tree has been patched. A tree that cannot take the
    marker (read-only, or a path that is not a directory) still gets its check;
    the note says what a second run will then report."""
    data = {
        "tool": "scripts/rebase-check.py",
        "written_at": datetime.datetime.now(datetime.timezone.utc).isoformat(timespec="seconds"),
        "state": state,
        "detail": detail,
        "patches": len(sorted((REPO / "patches").glob("*.patch"))),
    }
    try:
        marker_path(src).write_text(json.dumps(data, indent=2) + "\n", encoding="utf-8")
    except OSError as e:
        print(f"note: could not write {MARKER} in {src} ({e}); a second run on this tree will report "
              f"every patch as already applied. Unpack a fresh tree for the next check.")


def earlier_run(src):
    """What an earlier run left in this tree, or None when it is untouched."""
    path = marker_path(src)
    if not path.is_file():
        return None
    try:
        return json.loads(path.read_text(encoding="utf-8"))
    except ValueError:
        return {"state": "unreadable"}


def plural(n, word):
    return f"{n} {word}" if n == 1 else f"{n} {word}s"


def shown(path):
    """A file's path from the repository's root, or its name outside it."""
    path = Path(path)
    try:
        return str(path.resolve().relative_to(REPO))
    except ValueError:
        return path.name


def load(name):
    """Import one of the dash-named scripts next to this one."""
    spec = importlib.util.spec_from_file_location(name.replace("-", "_"), REPO / "scripts" / f"{name}.py")
    module = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(module)
    return module


class Report:
    def __init__(self):
        self.rows = []  # (check, status, detail)
        self.notes = []  # (title, text) shown below the table

    def add(self, check, status, detail="", note=None):
        self.rows.append((check, status, detail))
        if note:
            self.notes.append((check, note.strip()))

    def count(self, status):
        return sum(1 for r in self.rows if r[1] == status)

    def markdown(self, title):
        failed, warned, passed = self.count("fail"), self.count("warn"), self.count("pass")
        if failed:
            verdict = f"**{failed} failed**, {plural(warned, 'warning')}, {passed} passed."
        elif warned:
            verdict = f"**Applies**, with {plural(warned, 'warning')}; {passed} passed."
        else:
            verdict = f"**Applies cleanly**: all {passed} checks passed."
        out = [f"## {title}", "", verdict, "", "| Check | Result | Detail |", "| --- | --- | --- |"]
        label = {"pass": "pass", "warn": "warning", "fail": "FAIL", "info": "info"}
        for check, status, detail in self.rows:
            out.append(f"| {check} | {label[status]} | {detail.replace('|', '/')} |")
        for check, text in self.notes:
            out += ["", f"<details><summary>{check}</summary>", "", "```text", text, "```", "", "</details>"]
        return "\n".join(out) + "\n"


def check_readme(report):
    found, files = load("check-patches").problems()
    if found:
        report.add("patches/README.md", "fail", plural(len(found), "problem"), "\n".join(found))
    else:
        report.add("patches/README.md", "pass", f"a reason for each of {len(files)} patches")


def patch_targets(text):
    paths = set()
    for line in text.splitlines():
        m = re.match(r"^(?:---|\+\+\+) (?:a|b)/(\S+)", line)
        if m:
            paths.add(m.group(1))
    return paths


def check_patches(src, report, scratch):
    """Apply every patch in order on a scratch copy of the files it touches.

    The scratch copy stays for check_l10n: patches add en-US strings."""
    patches = sorted((REPO / "patches").glob("*.patch"))
    for p in patches:
        for rel in patch_targets(p.read_text(encoding="utf-8", errors="replace")):
            if (src / rel).is_file():
                (scratch / rel).parent.mkdir(parents=True, exist_ok=True)
                shutil.copy2(src / rel, scratch / rel)
    for p in patches:
        # --fuzz=0, as scripts/apply.sh runs patch: what would apply with fuzz
        # here fails here, so a rebase reports it before a build does.
        run = subprocess.run(
            ["patch", "--directory", str(scratch), "--strip=1", "--forward", "--batch", "--fuzz=0",
             "--input", str(p)],
            capture_output=True, text=True)
        out = (run.stdout + run.stderr).strip()
        fuzz = re.findall(r"with fuzz (\d+)", out)
        offsets = re.findall(r"offset (-?\d+) lines?", out)
        name = f"`patches/{p.name}`"
        if run.returncode != 0:
            failed = re.findall(r"Hunk #\d+ FAILED at \d+", out)
            missing = re.findall(r"can't find file to patch", out)
            if "Reversed (or previously applied)" in out:
                detail = "already applied: is this tree patched?"
            else:
                detail = ", ".join(failed) or ("a file it patches is gone" if missing else "does not apply")
            report.add(name, "fail", detail, out)
        elif fuzz:
            # --fuzz=0 should make this impossible; if GNU patch still reports
            # fuzz, it is the failure it would be in scripts/apply.sh.
            report.add(name, "fail", f"applied with fuzz {max(map(int, fuzz))}", out)
        elif offsets:
            report.add(name, "pass", f"applies, {plural(len(offsets), 'hunk')} moved")
        else:
            report.add(name, "pass", "applies")


def check_theme(src, report):
    theme = REPO / "theme"
    icons = sorted(f for f in theme.rglob("*.svg") if "sadim" not in f.relative_to(theme).parts)
    own = sorted(f for f in theme.rglob("*") if f.is_file() and "sadim" in f.relative_to(theme).parts)
    gone = [str(f.relative_to(theme)) for f in icons if not (src / f.relative_to(theme)).is_file()]
    if gone:
        report.add("`theme/` icons", "fail", f"{len(gone)} of {len(icons)} target files are gone",
                   "Firefox renamed or removed these; find the new path and update scripts/sync-icons.mjs:\n"
                   + "\n".join(gone))
    else:
        report.add("`theme/` icons", "pass", f"all {len(icons)} replace a file Firefox still has")
    taken = [str(f.relative_to(theme)) for f in own if (src / f.relative_to(theme)).exists()]
    if taken:
        report.add("`theme/**/sadim/`", "fail", f"{plural(len(taken), 'file')} would overwrite a new Firefox file", "\n".join(taken))
    else:
        report.add("`theme/**/sadim/`", "pass", f"{len(own)} new files, none taken by Firefox")


def check_l10n(src, report, scratch, base=REPO / "l10n"):
    tool = load("apply-l10n")
    l10n_root = src / "l10n-base"

    def ids_of(path):
        if not path.is_file():
            return {}
        read = tool.properties if path.suffix == ".properties" else tool.entries
        return read(path.read_text(encoding="utf-8").splitlines())

    def english(rel):
        """The en-US original after Sadim's patches: the scratch copy when a patch touched it."""
        path = tool.target_for(src, l10n_root, "en-US", rel)
        patched = scratch / path.relative_to(src)
        return patched if patched.is_file() else path

    def shown(path):
        return str(path.relative_to(scratch if path.is_relative_to(scratch) else src))

    for locale_dir in sorted(p for p in base.iterdir() if p.is_dir()):
        locale = locale_dir.name
        problems, ids = [], 0
        if locale != "en-US" and not (l10n_root / locale).is_dir():
            report.add(f"`l10n/{locale}/`", "fail", "Mozilla's translation was not fetched",
                       f"run scripts/fetch-l10n.sh <source> {locale}")
            continue
        own = 0
        for overlay in sorted(p for p in locale_dir.rglob("*") if p.suffix in (".ftl", ".properties")):
            rel = overlay.relative_to(locale_dir)
            if "sadim" in rel.parts:
                own += 1  # Sadim's own file, copied whole (scripts/apply-l10n.py)
                continue
            target = tool.target_for(src, l10n_root, locale, rel)
            en = english(rel)
            # en-US: the patched original. Another locale: its translation, or
            # the en-US original for a message not translated yet.
            originals = [en] if locale == "en-US" else [target, en]
            if not any(o.is_file() for o in originals):
                problems.append(f"{rel}: no original at {target.relative_to(src)}")
                continue
            have = {ident for o in originals for ident in ids_of(o)}
            for ident in ids_of(overlay):
                ids += 1
                # SADIM_ keys are Sadim's own installer strings (scripts/apply-l10n.py)
                if ident not in have and not ident.startswith("SADIM_"):
                    problems.append(f"{rel}: '{ident}' is no longer in {' or '.join(shown(o) for o in originals)}")
        if problems:
            report.add(f"`l10n/{locale}/`", "fail", f"{plural(len(problems), 'original')} gone",
                       "Mozilla renamed or removed these strings; move the overlay to the new id:\n"
                       + "\n".join(problems))
        else:
            mine = f", and {plural(own, 'file')} of Sadim's own" if own else ""
            report.add(f"`l10n/{locale}/`", "pass", f"{ids} messages, each still in Firefox{mine}")
        if locale == "ar":
            unknown = set()
            for path in sorted(p for pattern in tool.TAB_FILES for p in (l10n_root / locale).rglob(pattern)):
                for word in tool.TAB_WORD.findall(path.read_text(encoding="utf-8")):
                    if tool.tab_word(word) is None:
                        unknown.add(word)
            if unknown:
                report.add("Arabic «تبويب»", "fail", f"{plural(len(unknown), 'unknown form')} of «لسان»",
                           "Add each form to scripts/apply-l10n.py after a native reading:\n"
                           + " ".join(sorted(unknown)))
            else:
                report.add("Arabic «تبويب»", "pass", "every form of «لسان» is known")


# Every file of Sadim's that sets or locks a preference: the defaults, the locks
# scripts/apply.sh appends after them, and the Tor window's own profile, which
# TorWindow.sys.mjs writes as user.js. A file left out of this list loses its
# check without a word (docs/AUDIT-2026-12.md U7).
PREF_FILES = ("settings/prefs.js", "settings/locked-prefs.js",
              "components/tor/profile/tor-window-prefs.js")
# pref("name", value[, locked]) and user_pref("name", value), the form the Tor
# window's file uses.
PREF_LINE = re.compile(r'^\s*(?:user_)?pref\(\s*"([^"]+)"', re.M)

# Sadim's own code, which reads Sadim's prefs. settings/ only sets them.
OWN_CODE = ("arcimport", "components", "extensions", "features", "homepage", "international", "newtab",
            "packaging", "patches", "privacy", "search", "sponsored", "tabs", "theme", "updates", "vpn")
# Prefs Firefox reads by a name it builds: the name matches when the template is in the source.
BUILT_NAMES = {r"browser\.migrate\.[\w-]+\.enabled": "browser.migrate.${key}.enabled"}
CODE_FILES = ("js", "mjs", "jsm", "yaml", "cpp", "h", "rs", "py", "toml", "json", "xhtml", "html", "inc", "css",
              "patch")


def grep_names(names, roots, excludes=()):
    roots = [str(r) for r in roots if r.exists()]
    if not names or not roots:
        return set()
    with tempfile.NamedTemporaryFile("w", suffix=".txt") as pattern:
        pattern.write("\n".join(names) + "\n")
        pattern.flush()
        run = subprocess.run(["grep", "-rhoF", *[f"--include=*.{ext}" for ext in CODE_FILES],
                              *[f"--exclude-dir={d}" for d in excludes], "-f", pattern.name, *roots],
                             capture_output=True, text=True)
    return set(run.stdout.split())


def check_prefs(src, report, prefs=None, own=None):
    files = [Path(p) for p in ([prefs] if isinstance(prefs, (str, Path)) else
                               (prefs if prefs is not None else [REPO / f for f in PREF_FILES]))]
    by_file = {}
    for path in files:
        if not path.is_file():
            # A file that moved or went is a failure: its names are then
            # checked by nothing, and every lock in it protects nothing.
            report.add(f"`{shown(path)}`", "fail", "the file is gone, so nothing checks its preferences")
            continue
        by_file[path] = sorted(set(PREF_LINE.findall(path.read_text(encoding="utf-8"))))
    names = sorted({n for file_names in by_file.values() for n in file_names})
    if not names:
        return
    templates = sorted(set(BUILT_NAMES.values()))
    firefox = grep_names(names + templates, [src], ("l10n-base", "obj-sadim", "sadim"))
    for name_re, template in BUILT_NAMES.items():
        if template in firefox:
            firefox |= {n for n in names if re.fullmatch(name_re, n)}
    # A system colour pref ("ui.accentcolor") has a dark-scheme twin with ".dark"
    # appended, which nsXPLookAndFeel GetColorFromPref builds at run time.
    firefox |= {n for n in names if n.startswith("ui.") and n.endswith(".dark") and n[: -len(".dark")] in firefox}
    rest = [n for n in names if n not in firefox]
    sadim = grep_names(rest, own if own is not None else [REPO / d for d in OWN_CODE])
    for path, file_names in by_file.items():
        missing = [n for n in file_names if n not in firefox and n not in sadim]
        label = f"`{shown(path)}`"
        if missing:
            report.add(label, "fail", f"{len(missing)} of {len(file_names)} names read nowhere",
                       "A pref nothing reads does nothing, and a lock on it protects nothing. Rename it to the "
                       "name this Firefox source or Sadim's own code reads, or remove it:\n" + "\n".join(missing))
        else:
            report.add(label, "pass", f"all {len(file_names)} names are read")


def check_branding(src, report):
    unofficial = src / "browser/branding/unofficial"
    if not unofficial.is_dir():
        report.add("Branding base", "fail", "browser/branding/unofficial is gone; scripts/apply.sh copies it")
        return
    ours = REPO / "branding/sadim"
    # Build files stay Mozilla's; the prefs file is written from settings/prefs.js.
    build_files = {"moz.build", "jar.mn", "Makefile.in", "firefox-branding.js"}
    kept = sorted(str(f.relative_to(unofficial)) for f in unofficial.rglob("*")
                  if f.is_file() and f.name not in build_files and not (ours / f.relative_to(unofficial)).exists())
    if kept:
        report.add("Branding base", "info", f"{plural(len(kept), 'file')} of Mozilla's unofficial branding kept as is",
                   "Check none of these is new artwork or a Mozilla name:\n" + "\n".join(kept))
    else:
        report.add("Branding base", "pass", "Sadim replaces every file")


def run_apply(src, platform, report):
    run = subprocess.run([str(REPO / "scripts/apply.sh"), str(src), platform], capture_output=True, text=True)
    out = (run.stdout + run.stderr).strip()
    tail = "\n".join(out.splitlines()[-25:])
    if run.returncode == 0:
        report.add("`scripts/apply.sh`", "pass", f"ran on the tree ({platform})")
        return True
    else:
        errors = [l for l in out.splitlines() if l.startswith("error") or "FAILED" in l or "Reversed" in l]
        report.add("`scripts/apply.sh`", "fail", errors[0] if errors else f"exit status {run.returncode}", tail)
        return False


DIRECTIVE = re.compile(r"(filter|unfilter|define|undef|if|ifdef|ifndef|elif|elifdef|elifndef|else|endif"
                       r"|include|includesubst|expand|literal|error)\b")
JAR_ENTRY = re.compile(r"\*\+?\s+(?P<output>[\w.\-/+@]+)\s*(\((?P<locale>%?)(?P<source>[\w.\-/@*]+)\))?\s*$")


def preprocessed_without_directive(src):
    """Files a jar.mn marks preprocessed (*) that hold no directive, as
    mozbuild/jar.py reads them: the source in parentheses, else the output's
    name, beside the jar.mn or from the top with a leading slash; CSS files
    take % as the marker. Locale and wildcard entries are skipped."""
    bad = []
    for mn in sorted(src.rglob("jar.mn")):
        rel = mn.relative_to(src)
        if rel.parts[0].startswith("obj") or "tests" in rel.parts:
            continue
        for line in mn.read_text(encoding="utf-8", errors="replace").splitlines():
            m = JAR_ENTRY.match(line.strip())
            if not m or m.group("locale"):
                continue
            name = m.group("source") or Path(m.group("output")).name
            if "*" in name:
                continue
            path = src / name[1:] if name.startswith("/") else mn.parent / name
            if not path.is_file():
                continue
            marker = "%" if name.endswith(".css") else "#"
            lines = path.read_text(encoding="utf-8", errors="replace").splitlines()
            if not any(l.startswith(marker) and DIRECTIVE.match(l[1:]) for l in lines):
                bad.append(f"{rel}: {path.relative_to(src)}")
    return bad


def check_preprocessed(src, report):
    bad = preprocessed_without_directive(src)
    if bad:
        report.add("Preprocessed files", "fail", f"{plural(len(bad), 'file')} with no directive",
                   "Mozilla's preprocessor fails these; keep a directive such as #filter substitution:\n"
                   + "\n".join(bad))
    else:
        report.add("Preprocessed files", "pass", "every file a jar.mn preprocesses has a directive")


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("src", type=Path)
    ap.add_argument("--report", type=Path)
    ap.add_argument("--title", default="Rebase check")
    ap.add_argument("--platform", default="linux-x86_64")
    a = ap.parse_args()
    src = a.src.resolve()
    earlier = earlier_run(src)
    if earlier is not None:
        print(f"{src} has already been through this check: {MARKER} says {earlier.get('state')} "
              f"at {earlier.get('written_at')} ({earlier.get('patches', '?')} patches).")
        print("scripts/apply.sh patches in place, so a second run on this tree finds every patch already "
              "applied and exits 1, which reads like the patches stopped applying.")
        print("Unpack a fresh tree and run again. Deleting the marker does not make the tree fresh.")
        sys.exit(2)
    report = Report()
    check_readme(report)
    with tempfile.TemporaryDirectory() as scratch:
        scratch = Path(scratch)
        check_patches(src, report, scratch)
        check_theme(src, report)
        check_l10n(src, report, scratch)
    check_prefs(src, report)
    check_branding(src, report)
    write_marker(src, "applying")
    applied = run_apply(src, a.platform, report)
    write_marker(src, "applied" if applied else "failed", "scripts/apply.sh")
    if applied:
        check_preprocessed(src, report)
    text = report.markdown(a.title)
    if a.report:
        a.report.write_text(text, encoding="utf-8")
    print(text)
    sys.exit(1 if report.count("fail") else 0)


if __name__ == "__main__":
    main()
