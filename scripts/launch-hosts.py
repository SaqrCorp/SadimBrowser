#!/usr/bin/env python3
# This Source Code Form is subject to the terms of the Mozilla Public
# License, v. 2.0. If a copy of the MPL was not distributed with this
# file, You can obtain one at http://mozilla.org/MPL/2.0/.
"""Sadim's public hosts, contact address and operator name, kept in launch/hosts.json.

  scripts/launch-hosts.py check
      Lists every literal use of each value in the tracked files. Exits 1 when a
      host or address under a "watch" suffix is not declared in the config, or
      when an operator place is missing.

  scripts/launch-hosts.py rewrite --to NEW.json [--dry-run]
      Domain day: replaces each old value with NEW's in every tracked file but
      the "skip" ones (sample hosts in tests, files that keep the old host on
      purpose, SShield's synced copy), then writes NEW as launch/hosts.json with
      the old values added to "allowed".

Hosts also match with their dots escaped once or twice (`a\\.b`, `a\\\\.b`), as
tests write them in regular expressions and in strings that build one. The
crash key matches only `<host>/crash`, so the crash intake can move apart from
the website. Standard library only; the steps are in docs/LAUNCH-RUNBOOK.md.
"""

import argparse
import fnmatch
import json
import re
import subprocess
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
CONFIG = "launch/hosts.json"
# Keys whose literals are the host followed by this path.
PATHS = {"crash": "/crash"}
CHAR = "A-Za-z0-9-"
BEFORE = r"(?<![A-Za-z0-9.@-])"
# Not followed by a host character, nor by a dot (plain or escaped) and more of a host.
AFTER = rf"(?![{CHAR}]|\\*\.[{CHAR}])"


def spellings(value):
    """The value as written, and with its dots escaped once and twice."""
    return [value, value.replace(".", "\\."), value.replace(".", "\\\\.")]


def values(config):
    """(name, literal) for every host and the contact address."""
    for key, host in config["hosts"].items():
        yield f"hosts.{key}", host + PATHS.get(key, "")
    yield "contact", config["contact"]


def operator_text(template, operator):
    return template.replace("{en}", operator["en"]).replace("{ar}", operator["ar"])


def tracked(root=ROOT):
    """Every tracked text file, as {path: text}, line endings as they are."""
    out = subprocess.run(["git", "ls-files", "-z"], cwd=root, check=True, capture_output=True).stdout
    files = {}
    for name in filter(None, out.decode("utf-8").split("\0")):
        try:
            with open(root / name, encoding="utf-8", newline="") as f:
                files[name] = f.read()
        except (OSError, UnicodeDecodeError):
            continue
    return files


def lines_with(pattern, text):
    return [n for n, line in enumerate(text.splitlines(), 1) if pattern.search(line)]


def check(config, files):
    """(report lines, problems) for the files {path: text}."""
    report, problems = [], []
    for name, value in values(config):
        forms = spellings(value)
        pattern = re.compile(BEFORE + "(?:" + "|".join(map(re.escape, forms)) + ")" + AFTER)
        hits = {}
        for path, text in files.items():
            if any(form in text for form in forms):
                found = lines_with(pattern, text)
                if found:
                    hits[path] = found
        report.append(f"{name} = {value}: {sum(map(len, hits.values()))} lines in {len(hits)} files")
        report += [f"  {path}:{','.join(map(str, found))}" for path, found in sorted(hits.items())]

    for place in config["operatorPlaces"]:
        text = operator_text(place["text"], config["operator"])
        if text in files.get(place["file"], ""):
            report.append(f"operator: {place['file']}: {text}")
        else:
            problems.append(f"{place['file']}: operator place {text!r} not found")

    declared = {value.lower() for _, value in values(config)}
    declared |= {host.lower() for host in config["hosts"].values()}
    declared |= {value.lower() for value in config["allowed"]}
    suffixes = "|".join(re.escape(s) for s in config["watch"])
    watch = re.compile(
        rf"(?<![A-Za-z0-9._%+-])[A-Za-z0-9._%+-]+@(?:[{CHAR}]+\.)*(?:{suffixes})(?![{CHAR}])"
        rf"|{BEFORE}(?:[{CHAR}]+\.)+(?:{suffixes})(?![{CHAR}])",
        re.IGNORECASE,
    )
    for path, text in sorted(files.items()):
        plain = re.sub(r"\\+\.", ".", text)
        if not any(s in plain for s in config["watch"]):
            continue
        for n, line in enumerate(plain.splitlines(), 1):
            for match in watch.finditer(line):
                if match.group(0).lower() not in declared:
                    problems.append(f"{path}:{n}: {match.group(0)} is not declared in {CONFIG}")
    return report, problems


def skipped(path, config):
    globs = [glob for group in config["skip"].values() for glob in group]
    return path == CONFIG or any(fnmatch.fnmatch(path, glob) for glob in globs)


def rewrite(old, new, files):
    """{path: new text} for every file whose text changes."""
    if set(old["hosts"]) != set(new["hosts"]):
        raise ValueError(f"the new config must have the same hosts keys: {sorted(old['hosts'])}")
    table = {}
    old_values, new_values = dict(values(old)), dict(values(new))
    pairs = [pair for name in old_values for pair in zip(spellings(old_values[name]), spellings(new_values[name]))]
    for before, after in pairs:
        if table.get(before, after) != after:
            raise ValueError(f"{before} would move to both {table[before]} and {after}")
        table[before] = after
    # Longest first, so <host>/crash is taken before <host>; unchanged values
    # stay in the table so a moved site does not drag an unmoved crash URL along.
    keys = sorted(table, key=len, reverse=True)
    pattern = re.compile(BEFORE + "(?:" + "|".join(map(re.escape, keys)) + ")" + AFTER)
    places = {}
    for place in old["operatorPlaces"]:
        before = operator_text(place["text"], old["operator"])
        after = operator_text(place["text"], new["operator"])
        if before != after:
            places.setdefault(place["file"], []).append((before, after))

    changed = {}
    for path, text in files.items():
        if skipped(path, old):
            continue
        result = pattern.sub(lambda m: table[m.group(0)], text)
        for before, after in places.get(path, []):
            result = result.replace(before, after)
        if result != text:
            changed[path] = result
    return changed


def next_config(old, new):
    """NEW, with every old value that moved added to "allowed" (kept files still name it)."""
    moved = [host for key, host in old["hosts"].items() if new["hosts"][key] != host]
    if new["contact"] != old["contact"]:
        moved.append(old["contact"])
    config = dict(new)
    config["allowed"] = list(dict.fromkeys(list(new["allowed"]) + moved))
    return config


def main(argv=None):
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    sub = parser.add_subparsers(dest="command", required=True)
    sub.add_parser("check")
    move = sub.add_parser("rewrite")
    move.add_argument("--to", required=True, help="the new config, a copy of launch/hosts.json with new values")
    move.add_argument("--dry-run", action="store_true")
    args = parser.parse_args(argv)

    config = json.loads((ROOT / CONFIG).read_text(encoding="utf-8"))
    files = tracked()
    if args.command == "check":
        report, problems = check(config, files)
        print("\n".join(report))
        for problem in problems:
            print(f"error: {problem}", file=sys.stderr)
        return 1 if problems else 0

    new = json.loads(Path(args.to).read_text(encoding="utf-8"))
    changed = rewrite(config, new, files)
    for path in sorted(changed):
        print(f"{'would change' if args.dry_run else 'changed'}: {path}")
    if not args.dry_run:
        for path, text in changed.items():
            with open(ROOT / path, "w", encoding="utf-8", newline="") as f:
                f.write(text)
        text = json.dumps(next_config(config, new), indent=2, ensure_ascii=False) + "\n"
        (ROOT / CONFIG).write_text(text, encoding="utf-8")
        print(f"wrote {CONFIG}; add the new domain to its \"watch\" list, then run check")
    return 0


if __name__ == "__main__":
    sys.exit(main())
