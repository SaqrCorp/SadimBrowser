#!/usr/bin/env python3
# This Source Code Form is subject to the terms of the Mozilla Public
# License, v. 2.0. If a copy of the MPL was not distributed with this
# file, You can obtain one at http://mozilla.org/MPL/2.0/.
"""Make Sadim's copy of Mozilla's 7-Zip self-extractor (7zSD.Win32.sfx).

The installer people download is this self-extractor with the package after
it. It is what Windows shows first: its icon on the file, and its small window
("Extracting", a bar, Cancel) while it unpacks setup.exe. Mozilla builds it
with Firefox's icon, "Mozilla" and "Firefox" in its file details, and English
words. This rewrites the program's resources, nothing else:

- the icon: Sadim's app icon, branding/sadim/firefox.ico, in place of
  Firefox's four images (61 KB, which UPX leaves uncompressed: it keeps the
  first icon group as is so Explorer can read it);
- the file details (version information): Saqr Tech and Sadim;
- the window's words and its errors, in English or Arabic, and for Arabic the
  window laid out right to left (WS_EX_LAYOUTRTL).

The resource section is the file's last, so it is rebuilt whole and the
headers that give its size are updated. Standard library only.

Usage: sadim-sfx.py <7zSD.Win32.sfx> <icon.ico> <locale> <out.sfx>
"""

import struct
import sys
from pathlib import Path

RT_ICON, RT_DIALOG, RT_STRING, RT_GROUP_ICON, RT_VERSION = 3, 5, 6, 14, 16
WS_EX_LAYOUTRTL = 0x00400000

# The string table's ids (other-licenses/7zstub/firefox/resource.rc and
# src/CPP/7zip/Bundles/SFXSetup/resource.h). The window's title is the
# progress, a space and IDS_PROGRESS_EXTRACTING, for example "42% Preparing the
# installer". "Are you sure you want to cancel?" is in the program's code and
# stays English.
STRINGS = {
    "en-US": {
        "brand": "Sadim",
        "description": "Sadim installer",
        "cancel": "Cancel",
        7: "The installer could not open",  # IDS_EXTRACTION_ERROR_TITLE
        8: "The installer file is damaged. Download it again.",  # IDS_EXTRACTION_ERROR_MESSAGE
        3003: "Could not create the folder {0}",  # IDS_CANNOT_CREATE_FOLDER
        3300: "Preparing the installer",  # IDS_PROGRESS_EXTRACTING
        70: "Sadim cannot be installed",  # IDS_MIN_OS_TITLE
        71: "Sadim needs a newer version of Windows.",  # IDS_MIN_OS_TEXT
    },
    "ar": {
        "brand": "سديم",
        "description": "مثبّت سديم",
        "cancel": "ألغِ",
        7: "تعذّر فتح المثبّت",
        8: "ملف المثبّت تالف. نزّله مجددًا.",
        3003: "تعذّر إنشاء المجلد {0}",
        3300: "جارٍ تجهيز المثبّت",
        70: "لا يمكن تثبيت سديم",
        71: "يحتاج سديم إلى إصدار أحدث من Windows.",
    },
}


def fail(message):
    sys.exit(f"error: sadim-sfx.py: {message}")


class Pe:
    def __init__(self, data):
        self.data = bytearray(data)
        if self.data[:2] != b"MZ":
            fail("not a Windows program")
        self.pe = struct.unpack_from("<I", self.data, 0x3C)[0]
        if self.data[self.pe : self.pe + 4] != b"PE\0\0":
            fail("no PE header")
        self.sections_count = struct.unpack_from("<H", self.data, self.pe + 6)[0]
        self.opt = self.pe + 24
        if struct.unpack_from("<H", self.data, self.opt)[0] != 0x10B:
            fail("not a 32-bit program")
        opt_size = struct.unpack_from("<H", self.data, self.pe + 20)[0]
        self.table = self.opt + opt_size
        self.section_align, self.file_align = struct.unpack_from("<II", self.data, self.opt + 32)
        self.rsrc_dir = self.opt + 96 + 2 * 8  # data directory 2, resources

    def section(self, i):
        at = self.table + 40 * i
        name, vsize, va, rsize, raw = struct.unpack_from("<8sIIII", self.data, at)
        return at, name.rstrip(b"\0"), vsize, va, rsize, raw

    def resources(self):
        last = self.section(self.sections_count - 1)
        at, name, vsize, va, rsize, raw = last
        rva = struct.unpack_from("<I", self.data, self.rsrc_dir)[0]
        if name != b".rsrc" or rva != va:
            fail("the resource section is not the last section")
        if raw + rsize != len(self.data):
            fail("data after the resource section")
        return last


def read_tree(data, base_rva):
    """{type: {name: {lang: (bytes, codepage)}}} with integer ids only."""

    def directory(offset, depth):
        named, ids = struct.unpack_from("<HH", data, offset + 12)
        out = {}
        for i in range(named + ids):
            name, target = struct.unpack_from("<II", data, offset + 16 + 8 * i)
            if name & 0x80000000:
                fail("named resources are not handled")
            if target & 0x80000000:
                out[name] = directory(target & 0x7FFFFFFF, depth + 1)
            else:
                rva, size, codepage, _ = struct.unpack_from("<IIII", data, target)
                start = rva - base_rva
                out[name] = (bytes(data[start : start + size]), codepage)
        return out

    return directory(0, 0)


def write_tree(tree, base_rva):
    """The resource section's bytes for a three-level tree of integer ids."""
    dirs, entries, leaves = [], [], []

    # Directory tables first, breadth first, then data entries, then the data.
    layout = []  # (kind, node)
    queue = [tree]
    while queue:
        node = queue.pop(0)
        layout.append(node)
        for key in sorted(node):
            if isinstance(node[key], dict):
                queue.append(node[key])
    offsets = {}
    pos = 0
    for node in layout:
        offsets[id(node)] = pos
        pos += 16 + 8 * len(node)
    leaf_list = []
    for node in layout:
        for key in sorted(node):
            if not isinstance(node[key], dict):
                leaf_list.append((id(node), key, node[key]))
    leaf_at = {}
    for owner, key, _ in leaf_list:
        leaf_at[(owner, key)] = pos
        pos += 16
    data_at = {}
    for owner, key, (blob, _) in leaf_list:
        pos = (pos + 7) & ~7
        data_at[(owner, key)] = pos
        pos += len(blob)
    out = bytearray(pos)
    for node in layout:
        at = offsets[id(node)]
        struct.pack_into("<IIHHHH", out, at, 0, 0, 0, 0, 0, len(node))
        for i, key in enumerate(sorted(node)):
            child = node[key]
            if isinstance(child, dict):
                target = 0x80000000 | offsets[id(child)]
            else:
                target = leaf_at[(id(node), key)]
            struct.pack_into("<II", out, at + 16 + 8 * i, key, target)
    for owner, key, (blob, codepage) in leaf_list:
        struct.pack_into("<IIII", out, leaf_at[(owner, key)], base_rva + data_at[(owner, key)], len(blob), codepage, 0)
        out[data_at[(owner, key)] : data_at[(owner, key)] + len(blob)] = blob
    return bytes(out)


def icon_resources(ico):
    """RT_ICON images and the RT_GROUP_ICON that lists them, from an .ico file."""
    reserved, kind, count = struct.unpack_from("<HHH", ico, 0)
    if reserved != 0 or kind != 1 or not count:
        fail("not an icon file")
    images, group = {}, bytearray(struct.pack("<HHH", 0, 1, count))
    for i in range(count):
        w, h, colors, _, planes, bits, size, offset = struct.unpack_from("<BBBBHHII", ico, 6 + 16 * i)
        images[i + 1] = ico[offset : offset + size]
        group += struct.pack("<BBBBHHIH", w, h, colors, 0, planes, bits, size, i + 1)
    return images, bytes(group)


def string_block(strings_by_id, block):
    """One RT_STRING block: 16 counted UTF-16 strings, ids (block - 1) * 16 to + 15."""
    out = bytearray()
    for i in range(16):
        text = strings_by_id.get((block - 1) * 16 + i, "")
        encoded = text.encode("utf-16-le")
        out += struct.pack("<H", len(encoded) // 2) + encoded
    return bytes(out)


def read_strings(tree):
    found = {}
    for block, langs in tree.get(RT_STRING, {}).items():
        for blob, _ in langs.values():
            pos = 0
            for i in range(16):
                (n,) = struct.unpack_from("<H", blob, pos)
                pos += 2
                if n:
                    found[(block - 1) * 16 + i] = blob[pos : pos + 2 * n].decode("utf-16-le")
                pos += 2 * n
    return found


def version_info(original, words):
    """VS_VERSIONINFO with Mozilla's numbers kept and Sadim's names."""
    fixed_at = 6 + len("VS_VERSION_INFO\0") * 2
    fixed_at = (fixed_at + 3) & ~3
    fixed = original[fixed_at : fixed_at + 52]
    if struct.unpack_from("<I", fixed, 0)[0] != 0xFEEF04BD:
        fail("unexpected version information")
    ms, ls = struct.unpack_from("<II", fixed, 8)
    number = f"{ms >> 16}.{ms & 0xFFFF:02d}"

    def node(key, value=b"", children=(), text=True):
        body = bytearray(struct.pack("<HHH", 0, 0, 0))
        body += (key + "\0").encode("utf-16-le")
        while len(body) % 4:
            body += b"\0"
        body += value
        for child in children:
            while len(body) % 4:
                body += b"\0"
            body += child
        length = len(value) // 2 if text else len(value)
        struct.pack_into("<HHH", body, 0, len(body), length, 1 if text else 0)
        return bytes(body)

    def string(key, value):
        return node(key, (value + "\0").encode("utf-16-le"))

    table = node(
        "040904B0",
        children=[
            string("CompanyName", "Saqr Tech"),
            string("FileDescription", words["description"]),
            string("FileVersion", number),
            string("InternalName", "7zSD.sfx"),
            string("LegalCopyright", "Saqr Tech"),
            string("OriginalFilename", "7zSD.sfx"),
            string("ProductName", words["brand"]),
            string("ProductVersion", number),
        ],
    )
    files = node("StringFileInfo", children=[table])
    translation = node("Translation", struct.pack("<HH", 0x0409, 1200), text=False)
    variables = node("VarFileInfo", children=[translation])
    return node("VS_VERSION_INFO", fixed, children=[files, variables], text=False)


def dialog(original, words, rtl):
    """The progress window: Cancel's word, and right to left for Arabic."""
    blob = bytearray(original)
    if struct.unpack_from("<HH", blob, 0) == (1, 0xFFFF):
        fail("an extended dialog was not expected")
    if rtl:
        (ex,) = struct.unpack_from("<I", blob, 4)
        struct.pack_into("<I", blob, 4, ex | WS_EX_LAYOUTRTL)
    old = "Cancel\0".encode("utf-16-le")
    at = blob.find(old)
    if at < 0 or at % 2:
        fail("no Cancel button in the progress window")
    new = (words["cancel"] + "\0").encode("utf-16-le")
    # After the text, a word counts the button's creation data (none); the next
    # control starts at the following 4-byte boundary.
    end = at + len(old)
    if struct.unpack_from("<H", blob, end)[0] != 0:
        fail("unexpected creation data on Cancel")
    tail = bytes(blob[(end + 2 + 3) & ~3 :])
    head = bytes(blob[:at]) + new + b"\0\0"
    while len(head) % 4:
        head += b"\0"
    return head + tail


def main():
    if len(sys.argv) != 5:
        fail("usage: sadim-sfx.py <7zSD.Win32.sfx> <icon.ico> <locale> <out.sfx>")
    source, icon, locale, out = Path(sys.argv[1]), Path(sys.argv[2]), sys.argv[3], Path(sys.argv[4])
    if locale not in STRINGS:
        fail(f"no words for {locale}; add them to STRINGS")
    words = STRINGS[locale]
    pe = Pe(source.read_bytes())
    at, _, vsize, va, rsize, raw = pe.resources()
    tree = read_tree(pe.data[raw : raw + rsize], va)

    lang = 1033
    images, group = icon_resources(icon.read_bytes())
    tree[RT_ICON] = {n: {lang: (blob, 0)} for n, blob in images.items()}
    if list(tree.get(RT_GROUP_ICON, {})) != [1]:
        fail("expected one icon group")
    tree[RT_GROUP_ICON] = {1: {lang: (group, 0)}}

    old_version = tree[RT_VERSION][1][lang][0]
    tree[RT_VERSION] = {1: {lang: (version_info(old_version, words), 0)}}

    strings = read_strings(tree)
    for key, text in words.items():
        if isinstance(key, int):
            if key not in strings:
                fail(f"string {key} is not in the program")
            strings[key] = text
    tree[RT_STRING] = {
        block: {lang: (string_block(strings, block), 0)} for block in sorted({k // 16 + 1 for k in strings})
    }

    (dialog_id,) = tree[RT_DIALOG]
    tree[RT_DIALOG][dialog_id][lang] = (dialog(tree[RT_DIALOG][dialog_id][lang][0], words, locale == "ar"), 0)

    section = write_tree(tree, va)
    raw_size = (len(section) + pe.file_align - 1) & ~(pe.file_align - 1)
    data = pe.data[:raw] + section + b"\0" * (raw_size - len(section))
    struct.pack_into("<II", data, at + 8, len(section), va)  # VirtualSize, VirtualAddress
    struct.pack_into("<I", data, at + 16, raw_size)  # SizeOfRawData
    image = (va + len(section) + pe.section_align - 1) & ~(pe.section_align - 1)
    struct.pack_into("<I", data, pe.opt + 56, image)  # SizeOfImage
    struct.pack_into("<II", data, pe.rsrc_dir, va, len(section))
    # SizeOfInitializedData stays an estimate Windows does not check; the
    # checksum is recomputed as Windows computes it.
    struct.pack_into("<I", data, pe.opt + 64, 0)
    total = 0
    for i in range(0, len(data) - len(data) % 2, 2):
        total += data[i] | data[i + 1] << 8
        total = (total & 0xFFFF) + (total >> 16)
    if len(data) % 2:
        total += data[-1]
    total = (total & 0xFFFF) + (total >> 16)
    total = (total + (total >> 16)) & 0xFFFF
    struct.pack_into("<I", data, pe.opt + 64, total + len(data))
    out.write_bytes(bytes(data))


if __name__ == "__main__":
    main()
