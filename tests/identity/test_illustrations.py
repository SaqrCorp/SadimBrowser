# This Source Code Form is subject to the terms of the Mozilla Public
# License, v. 2.0. If a copy of the MPL was not distributed with this
# file, You can obtain one at http://mozilla.org/MPL/2.0/.
"""Every Sadim illustration follows docs/design/ILLUSTRATIONS.md: the two colours of the mark with their dark
lifts and nothing else, no gradient, no text, no outside reference, nothing mirrored, a viewBox, under the size cap;
and branding/firefox-art.tsv, scripts/sync-icons.mjs and settings/prefs.js agree on where they go. Standard library
only; reads the repository. Run with
  python3 -m unittest discover -s tests/identity -v
"""

import hashlib
import re
import unittest
import xml.etree.ElementTree as ET

from test_identity import REPO

FOLDER = REPO / "theme/toolkit/themes/shared/sadim/illustrations"
TSV = REPO / "branding/firefox-art.tsv"
SVG = "{http://www.w3.org/2000/svg}"
CAP = 4096
# Steel and violet, the mark's colours, and the same hues lifted for a dark scheme (tokens.css).
LIGHT = {"#3a5a7a": "#899caf", "#6c4f98": "#a795c1"}
ALLOWED = set(LIGHT) | set(LIGHT.values())
SHAPES = {"svg", "style", "g", "path", "rect", "circle", "ellipse", "line", "polyline", "polygon"}
PAINT = re.compile(r"\b(fill|stroke|stop-color|color|flood-color|lighting-color)\s*:\s*([^;}]+)")


def illustrations():
    return sorted(FOLDER.glob("*.svg"))


def rows():
    for line in TSV.read_text(encoding="utf-8").splitlines():
        if line and not line.startswith("#"):
            path, kind, where = line.split("\t")
            yield path, kind, where


class Files(unittest.TestCase):
    def test_there_are_illustrations(self):
        self.assertGreaterEqual(len(illustrations()), 10)

    def test_size_cap(self):
        for f in illustrations():
            self.assertLessEqual(f.stat().st_size, CAP, f.name)

    def test_root_has_a_viewbox_and_size(self):
        for f in illustrations():
            root = ET.fromstring(f.read_text(encoding="utf-8"))
            self.assertEqual(root.tag, SVG + "svg", f.name)
            box = root.get("viewBox", "").split()
            self.assertEqual(len(box), 4, f.name)
            self.assertEqual(box[:2], ["0", "0"], f.name)
            # The file's own size is its viewBox, so an <img> with no CSS size keeps the drawing's grid
            self.assertEqual((root.get("width"), root.get("height")), (box[2], box[3]), f.name)
            self.assertEqual(root.get("stroke-linecap"), "square", f.name)
            self.assertIsNotNone(root.get("stroke-width"), f.name)

    def test_only_shapes(self):
        # No text (every language reads the same picture), no gradient, pattern, filter, mask, image or link
        for f in illustrations():
            for el in ET.fromstring(f.read_text(encoding="utf-8")).iter():
                self.assertTrue(el.tag.startswith(SVG), f"{f.name}: {el.tag}")
                self.assertIn(el.tag[len(SVG) :], SHAPES, f.name)
                for name in el.attrib:
                    self.assertNotIn("href", name, f.name)
                    self.assertNotEqual(name, "transform", f"{f.name}: drawn on the grid, never turned or mirrored")

    def test_no_reference_or_script(self):
        for f in illustrations():
            text = f.read_text(encoding="utf-8")
            self.assertNotIn("url(", text, f.name)
            self.assertNotRegex(text, r"(?i)<script|\bon[a-z]+=|@import|gradient", f.name)
            self.assertNotRegex(text, r"https?://(?!www\.w3\.org/2000/svg\")", f.name)
            self.assertNotRegex(text, "[\u2013\u2014]", f.name)

    def test_palette(self):
        for f in illustrations():
            text = f.read_text(encoding="utf-8")
            for colour in re.findall(r"#[0-9a-fA-F]{3,8}\b", text):
                self.assertIn(colour.lower(), ALLOWED, f"{f.name}: {colour}")
            self.assertNotRegex(text, r"\b(rgba?|hsla?|oklch|lab|lch|color-mix)\(", f.name)
            root = ET.fromstring(text)
            for el in root.iter():
                for attr in ("fill", "stroke", "color", "stop-color"):
                    value = el.get(attr)
                    if value is not None:
                        self.assertIn(value, ("none",), f"{f.name}: {attr}={value}; colours come from the classes")
            for prop, value in PAINT.findall(text):
                self.assertIn(value.strip().lower(), ALLOWED | {"none"}, f"{f.name}: {prop}: {value}")

    def test_dark_scheme_lifts_every_colour(self):
        for f in illustrations():
            text = f.read_text(encoding="utf-8").lower()
            self.assertIn("@media (prefers-color-scheme:dark)", text.replace(": ", ":"), f.name)
            light, dark = text.split("@media", 1)
            for colour, lifted in LIGHT.items():
                if colour in light:
                    self.assertIn(lifted, dark, f"{f.name}: {colour} has no dark lift")
            for colour in LIGHT:
                self.assertNotIn(colour, dark, f.name)

    def test_tints_stay_tints(self):
        # Fills are the two colours at a low opacity, or a solid violet for a small detail; never a block of colour
        for f in illustrations():
            for value in re.findall(r"fill-opacity:\s*([\d.]+)", f.read_text(encoding="utf-8")):
                self.assertLessEqual(float(value), 0.2, f.name)

    def test_not_a_firefox_picture(self):
        known = {line.split()[0] for line in (REPO / "scripts/firefox-art.sha256").read_text().splitlines()
                 if line and not line.startswith("#")}
        for f in illustrations():
            self.assertNotIn(hashlib.sha256(f.read_bytes()).hexdigest(), known, f.name)


class Placement(unittest.TestCase):
    def test_every_row_names_a_drawing_and_every_drawing_is_used(self):
        used = set()
        for path, kind, where in rows():
            self.assertIn(kind.split(":")[0], ("mark", "blank", "illustration"), path)
            self.assertTrue(where, path)
            if kind.startswith("illustration:"):
                name = kind.split(":", 1)[1]
                self.assertTrue((FOLDER / f"{name}.svg").is_file(), path)
                self.assertTrue(path.endswith(".svg"), path)
                used.add(name)
        self.assertEqual(used, {f.stem for f in illustrations()})

    def test_rows_are_sorted_and_unique(self):
        paths = [path for path, _, _ in rows()]
        self.assertEqual(paths, sorted(set(paths)))

    def test_sync_icons_does_not_write_a_drawn_file(self):
        sync = (REPO / "scripts/sync-icons.mjs").read_text(encoding="utf-8")
        drawn = {path for path, kind, _ in rows()}
        generated = set(re.findall(r"^\s*'([^']+)': ", sync, re.M))
        self.assertEqual(drawn & generated, set())

    def test_error_pages_show_them(self):
        prefs = (REPO / "settings/prefs.js").read_text(encoding="utf-8")
        self.assertIn('pref("browser.netError.illustration.enabled", true);', prefs)
        kinds = {path: kind for path, kind, _ in rows()}
        for name in ("no-connection", "security-error"):
            self.assertEqual(kinds[f"toolkit/themes/shared/illustrations/{name}.svg"], f"illustration:{name}")


if __name__ == "__main__":
    unittest.main()
