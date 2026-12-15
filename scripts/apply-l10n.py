#!/usr/bin/env python3
# This Source Code Form is subject to the terms of the Mozilla Public
# License, v. 2.0. If a copy of the MPL was not distributed with this
# file, You can obtain one at http://mozilla.org/MPL/2.0/.
"""Apply Sadim's string overlays from l10n/<locale>/ onto Firefox's strings.

An overlay file has the path its original has in Mozilla's l10n repository
(firefox-l10n), for example l10n/en-US/browser/browser/aboutDialog.ftl. Each
message or term in it replaces the one with the same id in the original; the
rest of the original stays. A missing original file or id is an error, so a
rebase that renames a string fails here instead of shipping Firefox's words.
One exception: a message Mozilla's translators have not translated yet, which
Firefox would show in English, is added at the end of the file when en-US has
the same id.

Overlays are Fluent (.ftl) or, for the Windows installer, the browser's
load error dialogs (browser/chrome/overrides/appstrings.properties) and
DevTools, .properties files.
A .properties overlay may also add keys that start with SADIM_, Sadim's own
installer strings, and, like Fluent, keys not translated yet that en-US has;
any other new key is an error.

A file in a folder named sadim/ is Sadim's own, new in Firefox's tree, and is
copied whole. Firefox having a file there already is an error.

en-US lives in the source tree: firefox-l10n's browser/browser/x.ftl is
browser/locales/en-US/browser/x.ftl, and devtools/client/x.properties is
devtools/client/locales/en-US/x.properties. Other locales live in an l10n checkout
given with --l10n-root, laid out as <root>/<locale>/<path>.

For Arabic, every Mozilla string (Fluent and .properties) first gets Sadim's
word for a tab, «تبويب», in place of Mozilla's «لسان» (internal architecture notes
section 9; docs/DESIGN.md, Words). An unknown form of the word is an error, so
a new string is not shipped half converted. Then Sadim's words for trackers and
block (owner, 2026-12-15; docs/DESIGN.md, Words): «المتتبعات» for Mozilla's
«المتعقّبات» and «أدوات التتبع», «يحظر» for «يحجب», and the words docs/DESIGN.md's Words
table already gives: «السجل» for Mozilla's «التأريخ» (history) and «شريط العنوان» for
«شريط العناوين» (arabic_glossary). After the overlays, the Arabic
installer strings get right-to-left marks after their closing punctuation
(rtl_marks).

Usage: apply-l10n.py <firefox-source> [--l10n-root DIR] [--locale LOCALE ...]
"""

import argparse
import re
import sys
from pathlib import Path

REPO = Path(__file__).resolve().parent.parent
ENTRY = re.compile(r"^(-?[A-Za-z][A-Za-z0-9_-]*)[ \t]*=")
PROPERTY = re.compile(r"^([A-Za-z0-9_.-]+)[ \t]*=")


def entries(lines):
    """Map each message or term id to its (start, end) line range."""
    found = {}
    i = 0
    while i < len(lines):
        m = ENTRY.match(lines[i])
        if not m:
            i += 1
            continue
        end = i + 1
        # An entry continues over indented and blank lines.
        while end < len(lines) and (lines[end].strip() == "" or lines[end][0] in " \t"):
            end += 1
        while end > i + 1 and lines[end - 1].strip() == "":
            end -= 1
        found[m.group(1)] = (i, end)
        i = end
    return found


ATTRIBUTE = re.compile(r"^[ \t]+\.([A-Za-z][A-Za-z0-9_-]*)[ \t]*=")


def shape(lines, start, end):
    """(has a value, sorted attribute names) of the entry at lines[start:end]."""
    value = bool(lines[start].split("=", 1)[1].strip())
    attributes = []
    for line in lines[start + 1:end]:
        m = ATTRIBUTE.match(line)
        if m:
            attributes.append(m.group(1))
        elif line.strip() and not attributes:
            value = True
    return value, tuple(sorted(attributes))


# Arabic: «لسان» (tab) and its plural «ألسنة» become «تبويب» and «تبويبات». Both
# nouns are masculine in the singular and take feminine agreement in the
# plural, so the words around them stay right. A word is split into an
# optional conjunction, an optional preposition or article, the noun and an
# ending; only the endings listed here are converted.
TAB_WORD = re.compile(r"[\u0621-\u065F\u0670]*(?:لسان|ألسن)[\u0621-\u065F\u0670]*")
TAB_PARTS = re.compile(r"([وف]?)(بال|كال|لل|ال|[بكل])?(لسان|ألسن[ةت])([\u0621-\u065F\u0670]*)")
SINGULAR_ENDINGS = {"", "ًا", "ا", "ٍ", "ٌ", "ك", "ها", "ان", "ين"}
PLURAL_ENDINGS = {"", "ك", "ها", "ي", "كم", "هم"}
NOT_TAB = {"السانغو"}  # Sango, the language


def tab_word(word):
    if word in NOT_TAB:
        return word
    m = TAB_PARTS.fullmatch(word)
    if not m:
        return None
    conj, pre, noun, end = m.group(1), m.group(2) or "", m.group(3), m.group(4)
    if noun == "لسان":
        if end not in SINGULAR_ENDINGS:
            return None
        # «للسان» is ل with the article (one lam drops before a lam): «للتبويب».
        if pre == "ل":
            pre = "لل"
        return f"{conj}{pre}تبويب{end}"
    if noun == "ألسنة" and end in {"", "ً", "ٍ", "ٌ"}:
        return f"{conj}{pre}تبويبات{end}"
    if noun == "ألسنت" and end in PLURAL_ENDINGS - {""}:
        return f"{conj}{pre}تبويبات{end}"
    return None


# Mozilla's Arabic keeps some strings in .properties files (the new tab button's tooltip, the slow tab bar, Page
# Info's permissions), so those take the word too.
TAB_FILES = ("*.ftl", "*.properties")


def arabic_tabs(root):
    """Rewrite Mozilla's Arabic word for a tab in every file; return the count."""
    count, unknown = 0, set()
    for path in sorted(p for pattern in TAB_FILES for p in root.rglob(pattern)):
        text = path.read_text(encoding="utf-8")

        def swap(m):
            nonlocal count
            new = tab_word(m.group(0))
            if new is None:
                unknown.add(m.group(0))
                return m.group(0)
            count += new != m.group(0)
            return new

        new_text = TAB_WORD.sub(swap, text)
        if new_text != text:
            path.write_text(new_text, encoding="utf-8")
    if unknown:
        sys.exit("error: unknown Arabic forms of «لسان»: " + " ".join(sorted(unknown)))
    return count


# Arabic: trackers are «المتتبعات» and block is «يحظر» (owner, 2026-12-15). Mozilla writes trackers «المتعقّبات»
# (the form V participle of ع ق ب) or «أدوات التتبع», and block with the root ح ج ب. «متتبّع» is the same form of
# ت ب ع and «حظر» the same pattern as «حجب» (يحجب يحظر، محجوب محظور، احجب احظر), so a word keeps its prefixes,
# endings and agreement when only its root changes; vowel marks inside the root are dropped, as Sadim writes it.
# «التتبع» (tracking) and the verb «يتعقّب» (to track) are not trackers and stay.
MARKS = "[\u064B-\u0652]*"
TRACKER_ROOT = re.compile(f"م{MARKS}ت{MARKS}ع{MARKS}ق{MARKS}ب{MARKS}")
BLOCK_ROOT = re.compile(f"ح({MARKS})ج({MARKS})(و?)({MARKS})ب")
TRACKER_TOOLS = (
    ("لأدوات التتبع", "للمتتبعات"),
    ("أدوات التتبع", "المتتبعات"),
    ("أدوات تتبع", "متتبعات"),
    ("لأداة التتبع", "للمتتبع"),
    ("أداة التتبع", "المتتبع"),
    ("أداة تتبع", "متتبع"),
)


# History is «السجل» and the address bar «شريط العنوان» (docs/DESIGN.md, Words), as Sadim's own Arabic already
# says them (features.ftl, browser.ftl). Mozilla writes history «التأريخ», which reads as historiography, in the
# menu bar, the main menu, the Library, Settings and the address bar's @ keyword; it never means a date there
# (a date is «تاريخ», without the hamza, and stays). «تأريخ» and «سجل» are both masculine nouns, so a word keeps
# its prefixes (ال، و، ل), endings (ك، ي) and case marks (تأريخًا, سجلًا) and every adjective still agrees.
HISTORY_WORD = re.compile(f"ت{MARKS}أ{MARKS}ر{MARKS}ي{MARKS}خ")
ADDRESS_BAR = (("شريط العناوين", "شريط العنوان"),)


def glossary_text(text):
    """Sadim's Arabic words for trackers, block, history and the address bar in one string."""
    for old, new in TRACKER_TOOLS + ADDRESS_BAR:
        text = text.replace(old, new)
    text = TRACKER_ROOT.sub("متتبع", text)
    text = HISTORY_WORD.sub("سجل", text)
    return BLOCK_ROOT.sub(lambda m: f"ح{m.group(1)}ظ{m.group(2)}{m.group(3)}{m.group(4)}ر", text)


def arabic_glossary(root):
    """Rewrite Mozilla's Arabic words for trackers and block in every file; return the files changed."""
    count = 0
    for path in sorted(p for pattern in TAB_FILES for p in root.rglob(pattern)):
        text = path.read_text(encoding="utf-8")
        new_text = glossary_text(text)
        if new_text != text:
            path.write_text(new_text, encoding="utf-8")
            count += 1
    return count


# Right-to-left locales: their Windows installer strings get a right-to-left
# mark (U+200F) after each mark that ends a sentence, line or label. NSIS lays
# an RTL installer out mirrored and gives every control WS_EX_RTLREADING, so
# Windows draws each line right to left. Wine's static control ignores that
# style (Wine 9.0 dlls/comctl32/static.c) and draws each line left to right,
# which puts a closing full stop or colon at the right end, where an Arabic
# line starts. Followed by the mark, it sits between two right-to-left
# characters and stays at the end of the sentence; on Windows nothing moves.
RTL_LOCALES = {"ar"}
RLM = "\u200f"
END_MARK = re.compile(r'([.:!?؟،؛…])(?!' + RLM + r')(?=[ \t]|\\[rn]|"?$)')


def rtl_marks(root):
    """Add right-to-left marks to the installer's .properties values; return the count."""
    count = 0
    for path in sorted((root / "browser" / "installer").glob("*.properties")):
        lines = path.read_text(encoding="utf-8").splitlines()
        for i, line in enumerate(lines):
            if not PROPERTY.match(line):
                continue
            key, value = line.split("=", 1)
            value, n = END_MARK.subn(r"\1" + RLM, value.rstrip())
            if n:
                lines[i] = f"{key}={value}"
                count += n
        path.write_text("\n".join(lines) + "\n", encoding="utf-8")
    return count


def target_for(src, l10n_root, locale, rel):
    if locale == "en-US":
        # firefox-l10n's devtools/client/x is devtools/client/locales/en-US/x.
        depth = 2 if rel.parts[0] == "devtools" else 1
        top, rest = Path(*rel.parts[:depth]), Path(*rel.parts[depth:])
        return src / top / "locales" / "en-US" / rest
    if l10n_root is None:
        sys.exit(f"error: l10n/{locale} needs --l10n-root")
    return l10n_root / locale / rel


def properties(lines):
    """Map each key of a .properties file to its line number."""
    return {m.group(1): i for i, line in enumerate(lines) if (m := PROPERTY.match(line))}


def apply_properties(overlay, target, english=None):
    over = overlay.read_text(encoding="utf-8").splitlines()
    lines = target.read_text(encoding="utf-8").splitlines()
    have = properties(lines)
    english_keys = properties(english.read_text(encoding="utf-8").splitlines()) if english and english.is_file() else {}
    added = []
    for key, i in properties(over).items():
        if key in have:
            lines[have[key]] = over[i]
        elif key.startswith("SADIM_") or key in english_keys:
            added.append(over[i])
        else:
            sys.exit(f"error: {overlay.relative_to(REPO)}: '{key}' not in {target}")
    if added:
        lines += ["", "# Sadim's own strings (scripts/apply-l10n.py)."] + added
    target.write_text("\n".join(lines) + "\n", encoding="utf-8")
    return list(properties(over))


def apply_file(overlay, target, english=None):
    if "sadim" in overlay.relative_to(REPO).parts:
        if target.exists():
            sys.exit(f"error: {overlay.relative_to(REPO)} would replace Firefox's {target}")
        target.parent.mkdir(parents=True, exist_ok=True)
        target.write_text(overlay.read_text(encoding="utf-8"), encoding="utf-8")
        return ["new file"]
    if not target.is_file():
        sys.exit(f"error: {overlay.relative_to(REPO)}: no original at {target}")
    if overlay.suffix == ".properties":
        return apply_properties(overlay, target, english)
    over = overlay.read_text(encoding="utf-8").splitlines()
    lines = target.read_text(encoding="utf-8").splitlines()
    have = entries(lines)
    english_lines = english.read_text(encoding="utf-8").splitlines() if english and english.is_file() else []
    english_ids = entries(english_lines)
    # The build merges a locale against en-US and drops a message that lacks the
    # value or an attribute the English has, which shows the English instead.
    # An access key a locale leaves out stays as an empty one: `{ "" }`.
    for ident, (start, end) in entries(over).items():
        if ident in english_ids:
            mine, theirs = shape(over, start, end), shape(english_lines, *english_ids[ident])
            if mine != theirs:
                sys.exit(f"error: {overlay.relative_to(REPO)}: '{ident}' has {mine}, en-US has {theirs}; "
                         "the build would drop it")
    # Replace from the bottom up so earlier ranges stay valid.
    replacements = []
    added = []
    for ident, (start, end) in entries(over).items():
        if ident in have:
            replacements.append((have[ident], over[start:end], ident))
        elif ident in english_ids:
            added.append((over[start:end], ident + " (added)"))
        else:
            sys.exit(f"error: {overlay.relative_to(REPO)}: '{ident}' not in {target}")
    for (start, end), new, ident in sorted(replacements, key=lambda r: r[0][0], reverse=True):
        lines[start:end] = new
    for new, ident in added:
        lines += [""] + new
    target.write_text("\n".join(lines) + "\n", encoding="utf-8")
    return [r[2] for r in replacements] + [a[1] for a in added]


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("src", type=Path)
    parser.add_argument("--l10n-root", type=Path)
    parser.add_argument("--locale", action="append")
    args = parser.parse_args()

    base = REPO / "l10n"
    locales = args.locale or sorted(p.name for p in base.iterdir() if p.is_dir())
    for locale in locales:
        if locale == "ar" and args.l10n_root:
            print(f"ar: «تبويب» for «لسان» in {arabic_tabs(args.l10n_root / locale)} words")
            print(f"ar: «المتتبعات», «يحظر», «السجل» and «شريط العنوان» in {arabic_glossary(args.l10n_root / locale)} files")
        overlays = [p for p in (base / locale).rglob("*") if p.suffix in (".ftl", ".properties")]
        for overlay in sorted(overlays):
            rel = overlay.relative_to(base / locale)
            target = target_for(args.src, args.l10n_root, locale, rel)
            english = target_for(args.src, None, "en-US", rel) if locale != "en-US" else None
            ids = apply_file(overlay, target, english)
            print(f"{locale}: {rel}: {', '.join(ids)}")
        if locale in RTL_LOCALES and args.l10n_root:
            print(f"{locale}: right-to-left marks in the installer: {rtl_marks(args.l10n_root / locale)}")


if __name__ == "__main__":
    main()
