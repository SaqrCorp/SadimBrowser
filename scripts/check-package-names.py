#!/usr/bin/env python3
# This Source Code Form is subject to the terms of the Mozilla Public
# License, v. 2.0. If a copy of the MPL was not distributed with this
# file, You can obtain one at http://mozilla.org/MPL/2.0/.
"""Fail a built package that still shows Firefox or Mozilla to its user.

Reads what a user can see in a Sadim package without running it:

- the version information of every Windows program and library (company,
  copyright, description, product, file names, trademarks, comments) and the
  name and description in its manifest;
- the settings files beside the programs (*.ini, *.manifest, *.xml, *.desktop),
  comments skipped;
- every string in the packages' Fluent, properties, DTD and add-on message files,
  in every language, with terms and message references resolved, markup,
  addresses and domains left out;
- every picture: one that is byte for byte a Firefox picture Sadim replaces
  (scripts/firefox-art.sha256, made from the pinned source by --make-known)
  fails, and so does one whose name says fox, Firefox, Kit or Mozilla and that
  is not one of Sadim's own files.

What may still name Mozilla or Firefox is in scripts/package-names-allow.toml,
each entry with its reason: Mozilla where Mozilla acts (add-on signing, the
certificate store), Firefox where a site or a phone means Firefox the browser,
and promos Sadim turns off.

Usage:
  check-package-names.py PACKAGE... [--allow FILE] [--summary FILE]
    PACKAGE is a .zip, a .tar.xz or .tar.bz2, a folder or a Windows program.
  check-package-names.py --make-known SOURCE
    Rewrites scripts/firefox-art.sha256 from an unpatched Firefox source tree.

Needs pefile for Windows programs (scripts/requirements-package-check.txt).
"""

import argparse
import fnmatch
import hashlib
import io
import json
import re
import sys
import tarfile
import tomllib
import zipfile
from pathlib import Path

REPO = Path(__file__).resolve().parent.parent
KNOWN = REPO / "scripts/firefox-art.sha256"
# A patch that applied with an offset leaves the file it replaced beside it, and the build copies it into the
# package (2026-12-21: AboutPreferences.sys.mjs.orig and TopSitesFeed.sys.mjs.orig shipped in 153.9.0.1a0).
# scripts/apply.sh passes --no-backup-if-mismatch now; this is the check that notices if one comes back.
BACKUPS = re.compile(r"\.(orig|rej|bak|swp)$|~$")
ALLOW = REPO / "scripts/package-names-allow.toml"

NAMES = re.compile(r"mozilla|firefox|موزيلا|موزيلّا|فايرفوكس|فَيرفُكس|فيرفكس", re.I)
# Sadim's copyright line in every program it builds (patches/0005): an honest
# credit of the source, not a claim to be Firefox.
COPYRIGHT = "\xa9 Saqr Tech. Based on Firefox source code from Mozilla, MPL 2.0."
PE_FIELDS = (
    "CompanyName",
    "LegalCopyright",
    "FileDescription",
    "ProductName",
    "InternalName",
    "OriginalFilename",
    "LegalTrademarks",
    "Comments",
)
IMAGES = (".svg", ".png", ".gif", ".webp", ".avif", ".jpg", ".jpeg", ".ico", ".bmp")
ART_NAME = re.compile(r"fox|firefox|mozilla|mascot|(^|[-_])kit([-_.]|$)", re.I)
ARCHIVES = (".ja", ".xpi", ".jar")
URL = re.compile(r"\b[a-z][a-z0-9+.-]*://\S+|\b(?:[\w-]+\.)+(?:mozilla|firefox)\.(?:org|com|net)\b\S*|\bmozilla\.org\b", re.I)
MARKUP = re.compile(r"<[^>]*>")

# Files Firefox's art was replaced in by scripts/apply.sh outside
# branding/firefox-art.tsv, kept in step with its "Firefox art" steps.
APPLY_ART = (
    "browser/base/content/logos/lockwise.svg",
    "browser/themes/shared/icons/window-firefox.svg",
    "browser/themes/shared/sidebar/firefox.svg",
    "browser/themes/shared/sidebar/foxy.svg",
    "toolkit/themes/shared/illustrations/kit-concerned.svg",
    "toolkit/themes/shared/illustrations/kit-happy.svg",
    "toolkit/themes/shared/illustrations/kit-in-circle.svg",
)


def art_paths():
    """Every Firefox source path whose picture Sadim replaces."""
    paths = set(APPLY_ART)
    for line in (REPO / "branding/firefox-art.tsv").read_text(encoding="utf-8").splitlines():
        if line and not line.startswith("#"):
            paths.add(line.split("\t")[0])
    sync = (REPO / "scripts/sync-icons.mjs").read_text(encoding="utf-8")
    block = re.search(r"const ILLUSTRATIONS = \{(.*?)\n\};", sync, re.S)
    paths.update(re.findall(r"^\s*'([^']+)': \[", block.group(1), re.M))
    return sorted(paths)


def make_known(src):
    lines = ["# sha256 of each Firefox picture Sadim replaces, from the pinned source",
             f"# ({(REPO / 'upstream.txt').read_text().strip()}). Made by scripts/check-package-names.py --make-known;",
             "# rerun it with every ESR bump and every change to branding/firefox-art.tsv or ILLUSTRATIONS."]
    for rel in art_paths():
        f = src / rel
        if not f.is_file():
            sys.exit(f"error: {rel} is not in {src}")
        lines.append(f"{hashlib.sha256(f.read_bytes()).hexdigest()}  {rel}")
    KNOWN.write_text("\n".join(lines) + "\n", encoding="utf-8")
    print(f"wrote {len(lines) - 3} hashes to {KNOWN.relative_to(REPO)}")


def sadim_hashes():
    """Sadim's own pictures: the mark, the empty pictures and Saqr Icons."""
    found = set()
    for pattern in ("brand/sadim/*.svg", "branding/blank/*", "branding/sadim/**/*", "theme/**/*"):
        for f in REPO.glob(pattern):
            if f.is_file() and f.suffix.lower() in IMAGES:
                found.add(hashlib.sha256(f.read_bytes()).hexdigest())
    return found


class Allow:
    def __init__(self, path):
        data = tomllib.loads(path.read_text(encoding="utf-8"))
        self.rules = {}
        for kind in ("pe", "text", "string", "image"):
            entries = data.get(kind, [])
            for e in entries:
                if not e.get("reason"):
                    sys.exit(f"error: {path.name}: a [[{kind}]] entry has no reason: {e}")
            self.rules[kind] = entries
        self.used = set()

    def allows(self, kind, where):
        for i, e in enumerate(self.rules.get(kind, ())):
            if fnmatch.fnmatchcase(where, e["where"]):
                self.used.add((kind, i))
                return True
        return False

    def unused(self):
        return [(k, e["where"]) for k, es in self.rules.items() for i, e in enumerate(es) if (k, i) not in self.used]


# --- reading packages --------------------------------------------------------


def open_jar(data):
    """A zip, or a jar Mozilla's packager optimised: its central directory sits
    at the start, after a 4-byte read-ahead length, and the end record does not
    point at it. A copy of that directory at the end makes it a plain zip; the
    entries' offsets from the start of the file stay right."""
    try:
        return zipfile.ZipFile(io.BytesIO(data))
    except zipfile.BadZipFile:
        if data[:4] == b"PK\x03\x04":
            raise
    end = data.rfind(b"PK\x05\x06")
    if end < 0:
        raise zipfile.BadZipFile("no end of central directory")
    size = int.from_bytes(data[end + 12 : end + 16], "little")
    start = data.find(b"PK\x01\x02", 4)
    record = bytearray(data[end : end + 22])
    record[16:20] = len(data).to_bytes(4, "little")
    record[20:22] = b"\0\0"
    return zipfile.ZipFile(io.BytesIO(data + data[start : start + size] + bytes(record)))


def walk(name, data):
    """Yield (path, bytes) for a package and the archives inside it."""
    yield name, data
    low = name.lower()
    if low.endswith(ARCHIVES) or low.endswith("omni.ja"):
        try:
            z = open_jar(data)
        except zipfile.BadZipFile as e:
            raise SystemExit(f"error: {name} is not a readable jar ({e})") from e
        for info in z.infolist():
            if not info.is_dir():
                yield from walk(f"{name}!/{info.filename}", z.read(info))


def members(package):
    p = Path(package)
    if p.is_dir():
        for f in sorted(x for x in p.rglob("*") if x.is_file()):
            yield str(f.relative_to(p)), f.read_bytes()
    elif p.name.endswith((".tar.xz", ".tar.bz2", ".tar.gz")):
        with tarfile.open(p) as t:
            for m in t:
                if m.isfile():
                    yield m.name, t.extractfile(m).read()
    elif p.suffix == ".zip":
        with zipfile.ZipFile(p) as z:
            for info in z.infolist():
                if not info.is_dir():
                    yield info.filename, z.read(info)
    else:
        yield p.name, p.read_bytes()


def strip_root(path):
    # The archives' top folder (sadim/) is not part of a file's name.
    head, _, rest = path.partition("/")
    return rest if head == "sadim" and rest else path


# --- checks ------------------------------------------------------------------


def pe_strings(data):
    import pefile

    pe = pefile.PE(data=data, fast_load=True)
    pe.parse_data_directories(directories=[pefile.DIRECTORY_ENTRY["IMAGE_DIRECTORY_ENTRY_RESOURCE"]])
    info = {}
    for fi in getattr(pe, "FileInfo", None) or []:
        for entry in fi:
            if getattr(entry, "Key", b"") == b"StringFileInfo":
                for table in entry.StringTable:
                    for k, v in table.entries.items():
                        info[k.decode(errors="replace")] = v.decode(errors="replace")
    manifests = []
    for t in getattr(getattr(pe, "DIRECTORY_ENTRY_RESOURCE", None), "entries", []):
        if t.id == 24:  # RT_MANIFEST
            for n in t.directory.entries:
                for lang in n.directory.entries:
                    s = lang.data.struct
                    manifests.append(pe.get_data(s.OffsetToData, s.Size).decode("utf-8", "replace"))
    return info, manifests


def manifest_names(text):
    found = re.findall(r"<assemblyIdentity\b[^>]*\bname=\"([^\"]*)\"", text)
    found += re.findall(r"<description>([^<]*)</description>", text)
    return found


def text_lines(name, data):
    text = data.decode("utf-8", "replace")
    if name.endswith((".manifest", ".xml")):
        text = re.sub(r"<!--.*?-->", "", text, flags=re.S)
        for value in manifest_names(text):
            yield "manifest", value
        for m in re.finditer(r"\b(?:Square\w*Logo|DisplayName|Description)=\"([^\"]*)\"", text):
            yield "attribute", m.group(1)
        return
    for line in text.splitlines():
        line = line.strip()
        if not line or line.startswith(("#", ";", "[")):
            continue
        key, _, value = line.partition("=")
        yield key.strip(), value


FTL_ENTRY = re.compile(r"^(-?[A-Za-z][\w-]*)[ \t]*=[ \t]*(.*)$")
FTL_ATTR = re.compile(r"^[ \t]+\.([A-Za-z][\w-]*)[ \t]*=[ \t]*(.*)$")


def parse_ftl(text):
    entries, cur = [], None
    for line in text.splitlines():
        if line.startswith("#"):
            cur = None
            continue
        if not line.strip():
            continue
        if (m := FTL_ENTRY.match(line)) and not line[0].isspace():
            cur = [m.group(1), None, m.group(2)]
            entries.append(cur)
        elif (m := FTL_ATTR.match(line)) and cur is not None:
            cur = [cur[0], m.group(1), m.group(2)]
            entries.append(cur)
        elif cur is not None and line[0].isspace():
            cur[2] += "\n" + line.strip()
    return entries


def ftl_strings(files):
    """files: {path: text} of one language. Yields (path, id, resolved value)."""
    values, parsed = {}, []
    for path, text in files.items():
        for ident, attr, value in parse_ftl(text):
            key = ident if attr is None else f"{ident}.{attr}"
            values.setdefault(key, value)
            parsed.append((path, key, value))
    ref = re.compile(r"\{\s*(-?[A-Za-z][\w-]*)(\.[A-Za-z][\w-]*)?(?:\([^)]*\))?\s*\}")

    def resolve(value, depth=0):
        if depth > 6:
            return value
        return ref.sub(lambda m: resolve(values.get(m.group(1) + (m.group(2) or "") if not m.group(1).startswith("-") else m.group(1), ""), depth + 1), value)

    for path, key, value in parsed:
        if not key.startswith("-"):
            yield path, key, resolve(value)


def visible(value):
    # Markup first: a URL match would run on into a link's visible text.
    return NAMES.search(URL.sub(" ", MARKUP.sub(" ", value)))


def check(packages, allow, summary):
    known = {}
    for line in KNOWN.read_text(encoding="utf-8").splitlines():
        if line and not line.startswith("#"):
            h, rel = line.split(None, 1)
            known[h] = rel
    ours = sadim_hashes()
    failures = []
    counts = {"programs": 0, "settings files": 0, "strings": 0, "pictures": 0}

    def fail(kind, where, detail):
        if not allow.allows(kind, where):
            failures.append(f"{kind}: {where}: {detail}")

    for package in packages:
        ftl = {}  # locale -> {path: text}
        for top, data in members(package):
            for name, blob in walk(strip_root(top), data):
                low = name.lower()
                base = low.rsplit("/", 1)[-1]
                if BACKUPS.search(base):
                    fail("backup", name, "a patch's backup file is in the package")
                    continue
                if low.endswith((".exe", ".dll")) and "!/" not in name:
                    counts["programs"] += 1
                    try:
                        info, manifests = pe_strings(blob)
                    except Exception as e:  # noqa: BLE001 - a file pefile cannot read is reported, not skipped
                        failures.append(f"pe: {name}: unreadable ({e})")
                        continue
                    for field in PE_FIELDS:
                        value = info.get(field, "")
                        if NAMES.search(value) and not (field == "LegalCopyright" and value == COPYRIGHT):
                            fail("pe", f"{name}:{field}", value)
                    for m in manifests:
                        for value in manifest_names(m):
                            if NAMES.search(value):
                                fail("pe", f"{name}:manifest", value)
                elif "!/" not in name and low.endswith((".ini", ".manifest", ".xml", ".desktop")):
                    counts["settings files"] += 1
                    for key, value in text_lines(low, blob):
                        if visible(value):
                            fail("text", f"{name}:{key}", value.strip())
                elif low.endswith(".ftl") and "/localization/" in low:
                    locale, _, rel = name.split("/localization/", 1)[1].partition("/")
                    ftl.setdefault(locale, {})[rel] = blob.decode("utf-8", "replace")
                elif low.endswith(".properties") and "/locale/" in low:
                    for line in blob.decode("utf-8", "replace").splitlines():
                        if line.startswith(("#", "!")) or "=" not in line:
                            continue
                        key, _, value = line.partition("=")
                        counts["strings"] += 1
                        if visible(value):
                            fail("string", f"{name.split('/locale/', 1)[1]}:{key.strip()}", value.strip())
                elif low.endswith(".dtd") and "/locale/" in low:
                    for key, value in re.findall(r"<!ENTITY\s+(\S+)\s+\"([^\"]*)\"", blob.decode("utf-8", "replace")):
                        counts["strings"] += 1
                        if visible(value):
                            fail("string", f"{name.split('/locale/', 1)[1]}:{key}", value)
                elif base == "messages.json" and "/_locales/" in low:
                    for key, entry in json.loads(blob.decode("utf-8-sig")).items():
                        counts["strings"] += 1
                        if visible(entry.get("message", "")):
                            fail("string", f"{name}:{key}", entry["message"])
                if low.endswith(IMAGES):
                    counts["pictures"] += 1
                    h = hashlib.sha256(blob).hexdigest()
                    if h in known:
                        fail("image", name, f"Firefox's {known[h]}")
                    elif ART_NAME.search(base) and h not in ours:
                        fail("image", name, "a fox, Firefox or Mozilla picture that is not Sadim's")
        for locale, files in sorted(ftl.items()):
            for path, key, value in ftl_strings(files):
                counts["strings"] += 1
                if visible(value):
                    fail("string", f"{path}:{key}", f"[{locale}] {' '.join(value.split())[:160]}")

    lines = [f"{n} {k}" for k, n in counts.items()]
    print("Checked " + ", ".join(lines) + f" in {len(packages)} package(s)")
    stale = allow.unused()
    for kind, where in stale:
        print(f"note: allow-list entry [[{kind}]] {where} matched nothing")
    for f in failures:
        print(f"error: {f}", file=sys.stderr)
    if summary:
        with open(summary, "a", encoding="utf-8") as out:
            out.write("### Firefox and Mozilla names in the package\n\n")
            out.write(f"Checked {', '.join(lines)}. ")
            out.write(f"**{len(failures)} found.**\n\n" if failures else "None found outside the allow list.\n\n")
            for f in failures[:200]:
                out.write(f"- `{f[:300]}`\n")
    return 1 if failures else 0


def main():
    parser = argparse.ArgumentParser(description=__doc__.split("\n\n")[0])
    parser.add_argument("packages", nargs="*")
    parser.add_argument("--allow", type=Path, default=ALLOW)
    parser.add_argument("--summary")
    parser.add_argument("--make-known", type=Path, metavar="SOURCE")
    args = parser.parse_args()
    if args.make_known:
        make_known(args.make_known)
        return 0
    if not args.packages:
        parser.error("name at least one package")
    return check(args.packages, Allow(args.allow), args.summary)


if __name__ == "__main__":
    sys.exit(main())
