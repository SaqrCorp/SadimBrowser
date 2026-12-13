#!/usr/bin/env python3
# This Source Code Form is subject to the terms of the Mozilla Public
# License, v. 2.0. If a copy of the MPL was not distributed with this
# file, You can obtain one at http://mozilla.org/MPL/2.0/.
"""Export the Sadim mark from the owner's artwork and render Firefox's branding.

1. Reads the owner's docs/design/Branding.svg and writes the Sadim mark as
   standalone SVGs in brand/sadim/: the gradient mark (for light backgrounds),
   the same mark with lighter stops for dark backgrounds, the private-window
   mark, the white mark, and sadim-mark-auto.svg, the gradient mark that takes
   the dark stops when the page or window is dark (prefers-color-scheme inside
   the SVG). It also keeps the board's two tiles as drawn, for reference.
2. Renders those marks with resvg into every image Firefox's branding needs, at
   the file names and pixel sizes of Mozilla's browser/branding/unofficial, so
   no Mozilla artwork ships on Windows. Everywhere, the app's icon included, the
   mark is the gradient mark alone on a transparent ground, with no tile behind
   it (owner, 2026-12-12; docs/design/REDESIGN.md, round 2). At 24 px and below
   the thin second underline is left out, where it blurs. about-logo.svg is the
   auto mark, which scripts/plain-mark.py points Firefox's in-app uses of the
   app icon at.

Usage (dependencies in docs/DEPENDENCIES.md):
  python3 -m venv .venv && .venv/bin/pip install -r scripts/requirements.txt
  .venv/bin/python scripts/make-branding-art.py
Commit the script and everything it writes together.
"""

import copy
import io
import json
import re
import xml.etree.ElementTree as ET
from pathlib import Path

import resvg_py
from PIL import Image, ImageDraw

ROOT = Path(__file__).resolve().parent.parent
SOURCE = ROOT / "docs" / "design" / "Branding.svg"
BRAND = ROOT / "brand" / "sadim"
OUT = ROOT / "branding" / "sadim"

SVG_NS = "http://www.w3.org/2000/svg"
ET.register_namespace("", SVG_NS)
Q = "{%s}" % SVG_NS

# The Sadim row of Branding.svg: two 400 x 400 tiles.
DARK_TILE = ("clip0_0_1", 106, 168)  # white mark on the indigo to purple gradient
LIGHT_TILE = ("clip1_0_1", 583, 168)  # gradient mark on white
TILE = 400

INDIGO, PURPLE = "#3A5A7A", "#6C4F98"  # the gradient's two stops in Branding.svg
# The same gradient lifted for dark grounds (Sadim's focus and accent colours in
# dark mode, tokens.css), so the mark keeps its contrast on a dark page or taskbar.
STEEL, LILAC = "#899CAF", "#A795C1"
# Private windows: lilac to the brand purple, a violet-only mark that reads apart
# from the steel-to-violet one on light and dark grounds alike [CONFIRM].
PRIVATE = (LILAC, PURPLE)
# Neutrals for the document icons and the installer's paper. No Saqr Tech
# colour (.agents/memory/no-saqr-colours.md).
INK, PAPER, WHITE = "#14151B", "#F5F5F7", "#FFFFFF"

HEADER = (
    "<!-- The Sadim mark, exported by scripts/make-branding-art.py from the owner's\n"
    "     docs/design/Branding.svg ({what}). -->\n"
)


# Export ---------------------------------------------------------------------


def tile_group(root, clip_id):
    for g in root.iter(Q + "g"):
        if g.get("clip-path") == f"url(#{clip_id})":
            return g
    raise SystemExit(f"error: {SOURCE.name} has no group clipped by #{clip_id}")


def referenced_defs(root, element):
    """The <defs> children (filters, gradients) that element refers to."""
    ids = set(re.findall(r"url\(#([^)]+)\)", ET.tostring(element, encoding="unicode")))
    defs = root.find(Q + "defs")
    return [copy.deepcopy(d) for d in defs if d.get("id") in ids]


def mark_paths(group):
    """The mark's two paths: the letter, then the thin second underline."""
    paths = [copy.deepcopy(p) for p in group.iter(Q + "path")]
    if len(paths) != 2:
        raise SystemExit(f"error: expected 2 paths in a Sadim tile, found {len(paths)}")
    return paths


def svg_document(view_box, body, defs=(), what=""):
    svg = ET.Element(Q + "svg", {"viewBox": view_box, "fill": "none"})
    if defs:
        d = ET.SubElement(svg, Q + "defs")
        d.extend(defs)
    svg.extend(body)
    ET.indent(svg)
    return HEADER.format(what=what) + ET.tostring(svg, encoding="unicode") + "\n"


def translated(children, dx, dy):
    g = ET.Element(Q + "g", {"transform": f"translate({-dx} {-dy})"})
    g.extend(children)
    return g


def tile_svg(root, tile, what):
    clip_id, x, y = tile
    group = copy.deepcopy(tile_group(root, clip_id))
    del group.attrib["clip-path"]
    clip = ET.Element(Q + "clipPath", {"id": "tile"})
    ET.SubElement(clip, Q + "rect", {"width": str(TILE), "height": str(TILE)})
    defs = [clip] + referenced_defs(root, group)
    body = ET.Element(Q + "g", {"clip-path": "url(#tile)"})
    body.append(translated(list(group), x, y))
    return svg_document(f"0 0 {TILE} {TILE}", [body], defs, what)


def alpha_bbox(svg_text, size):
    """Bounding box of the drawn pixels, in the SVG's own units."""
    im = render(svg_text, size, size)
    left, top, right, bottom = im.getchannel("A").getbbox()
    k = TILE / size
    return left * k, top * k, right * k, bottom * k


def mark_svg(root, tile, what, pad=4):
    clip_id, x, y = tile
    paths = mark_paths(tile_group(root, clip_id))
    holder = ET.Element(Q + "g")
    holder.extend(paths)
    defs = referenced_defs(root, holder)
    probe = svg_document(f"0 0 {TILE} {TILE}", [translated(copy.deepcopy(paths), x, y)], defs)
    left, top, right, bottom = alpha_bbox(probe, 1600)
    left, top = left - pad, top - pad
    width, height = right - left + pad, bottom - top + pad
    body = translated(paths, x + left, y + top)
    return svg_document(f"0 0 {width:.2f} {height:.2f}", [body], defs, what)


def restop(mark_text, stops, what):
    """The gradient mark with other stop colours."""
    top, bottom = stops
    text = mark_text.replace(f'stop-color="{INDIGO}"', f'stop-color="{top}"')
    text = text.replace(f'stop-color="{PURPLE}"', f'stop-color="{bottom}"')
    return text.replace("mark only, gradient, for light backgrounds", what)


def export():
    root = ET.parse(SOURCE).getroot()
    files = {
        "sadim-tile.svg": tile_svg(root, DARK_TILE, "app tile, as drawn"),
        "sadim-tile-light.svg": tile_svg(root, LIGHT_TILE, "light tile, as drawn"),
        "sadim-mark.svg": mark_svg(root, LIGHT_TILE, "mark only, gradient, for light backgrounds"),
        "sadim-mark-white.svg": mark_svg(root, DARK_TILE, "mark only, white, for dark backgrounds"),
    }
    files["sadim-mark-dark.svg"] = restop(
        files["sadim-mark.svg"], (STEEL, LILAC), "mark only, gradient lifted for dark backgrounds"
    )
    files["sadim-mark-private.svg"] = restop(
        files["sadim-mark.svg"], PRIVATE, "mark only, private windows: lilac to purple"
    )
    files["sadim-mark-auto.svg"] = auto_mark(files["sadim-mark.svg"])
    BRAND.mkdir(parents=True, exist_ok=True)
    for old in ("sadim-tile-small.svg", "sadim-tile-private.svg", "sadim-mark-plain.svg"):
        (BRAND / old).unlink(missing_ok=True)
    for name, text in files.items():
        (BRAND / name).write_text(text)
    installer_mark(files)
    return files


def installer_mark(files):
    """The installer window's mark as inline SVG (packaging/windows/installer/).

    The window draws it inline, like its icons: an SVG in an <img> is drawn by
    Windows' MSHTML but not by every engine that stands in for it (Wine's).
    Each gradient fill also gets a style with the gradient's last colour as
    the fallback paint (SVG 1.1, 11.2), for an engine that cannot resolve
    url(#id) in a page (Wine's again); the attribute stays for one that
    rejects the style.
    """
    marks = {}
    for theme, name in (("light", "sadim-mark.svg"), ("dark", "sadim-mark-dark.svg")):
        text = re.sub(r"<!--.*?-->\s*", "", files[name], flags=re.S).strip()
        text = re.sub(r"\s*\n\s*", " ", text).replace('id="', f'id="{theme}-').replace("url(#", f"url(#{theme}-")
        last = {
            gid: re.findall(r'stop-color="([^"]+)"', body)[-1]
            for gid, body in re.findall(r'<linearGradient id="([^"]+)"(.*?)</linearGradient>', text)
        }
        marks[theme] = re.sub(
            r'fill="url\(#([^)]+)\)"',
            lambda m: f'fill="url(#{m[1]})" style="fill: url(#{m[1]}) {last[m[1]]}"',
            text,
        )
    body = ",\n".join(f"  {json.dumps(k)}: {json.dumps(v)}" for k, v in marks.items())
    (ROOT / "packaging" / "windows" / "installer" / "sadim-mark.js").write_text(
        "// The Sadim mark for the installer window, light and dark.\n"
        "// Generated by scripts/make-branding-art.py from brand/sadim/. Do not edit by hand.\n"
        f"var SADIM_MARKS = {{\n{body}\n}};\n"
    )


def auto_mark(mark_text):
    """The gradient mark on a square with a margin, lifted stops on a dark page.

    For the places Firefox shows its logo as an image (Settings, about: pages, dialogs, the
    address bar, tab icons, the mascot's places), where a page's CSS does not reach: an SVG
    image follows the colour scheme of the page or window that draws it (owner, 2026-12-12:
    the gradient mark, no tile, everywhere).
    """
    w, h = (float(v) for v in re.search(r'viewBox="0 0 ([\d.]+) ([\d.]+)"', mark_text).groups())
    side = h * 1.2
    x, y = (w - side) / 2, (h - side) / 2
    text = mark_text.replace(
        "mark only, gradient, for light backgrounds",
        "mark only, gradient, on a square: lifted stops when the page is dark",
    )
    text = text.replace(f'viewBox="0 0 {w:.2f} {h:.2f}"', f'viewBox="{x:.2f} {y:.2f} {side:.2f} {side:.2f}"')
    text = text.replace(f'stop-color="{INDIGO}"', f'class="top" stop-color="{INDIGO}"')
    text = text.replace(f'stop-color="{PURPLE}"', f'class="bottom" stop-color="{PURPLE}"')
    style = (
        "  <style>@media (prefers-color-scheme: dark) { "
        f".top {{ stop-color: {STEEL} }} .bottom {{ stop-color: {LILAC} }} }}</style>\n"
    )
    return text.replace('fill="none">\n', 'fill="none">\n' + style, 1)


# Render ---------------------------------------------------------------------


def render(svg_text, width, height):
    png = resvg_py.svg_to_bytes(svg_string=svg_text, width=width, height=height)
    return Image.open(io.BytesIO(bytes(png))).convert("RGBA")


def main():
    svgs = export()

    def without_underline(text):
        """The mark without its thin second underline, which blurs at 24 px and below."""
        return re.sub(r'\s*<path [^>]*paint2_linear_0_1[^>]*/>', "", text)

    def fitted(text, height):
        """The mark rendered at a height, cropped to its drawn pixels."""
        w, h = (float(v) for v in re.search(r'viewBox="0 0 ([\d.]+) ([\d.]+)"', text).groups())
        k = 4
        im = render(text, round(w * height * k / h), height * k)
        im = im.crop(im.getchannel("A").getbbox())
        scale = height / im.height
        return im.resize((max(1, round(im.width * scale)), height), Image.LANCZOS)

    def variant(kind):
        return svgs[{"light": "sadim-mark.svg", "dark": "sadim-mark-dark.svg", "private": "sadim-mark-private.svg"}[kind]]

    def mark(height, kind="light"):
        text = variant(kind)
        return fitted(without_underline(text) if height <= 24 else text, height)

    def on(background, mark_image, x=None):
        x = (background.width - mark_image.width) // 2 if x is None else x
        background.alpha_composite(mark_image, (x, (background.height - mark_image.height) // 2))
        return background

    def tile(size, private=False, kind=None):
        """The app icon: the gradient mark alone on a transparent square, no tile (owner, 2026-12-12)."""
        kind = kind or ("private" if private else "light")
        height = size if size <= 24 else round(size * 0.92)
        return on(Image.new("RGBA", (size, size)), mark(height, kind))

    def paper_scene(width, height, mark_height):
        """Installer and disk image art: the gradient mark on white."""
        return on(Image.new("RGBA", (width, height), WHITE), mark(mark_height))

    def square(size, kind="light"):
        """The mark on a transparent square with sadim-mark-auto.svg's margin."""
        return on(Image.new("RGBA", (size, size)), mark(round(size / 1.2), kind))

    def document(size):
        """A page with a folded corner and the gradient mark, for file-type icons."""
        s = size * 4
        im = Image.new("RGBA", (s, s))
        d = ImageDraw.Draw(im)
        left, right, top, bottom, fold = s * 0.16, s * 0.84, s * 0.04, s * 0.96, s * 0.2
        d.polygon(
            [(left, top), (right - fold, top), (right, top + fold), (right, bottom), (left, bottom)],
            fill=PAPER, outline=INK,
        )
        d.polygon([(right - fold, top), (right - fold, top + fold), (right, top + fold)], fill=PURPLE)
        t = square(256).resize((int(s * 0.46),) * 2, Image.LANCZOS)
        im.alpha_composite(t, ((s - t.width) // 2, int(s * 0.38)))
        return im.resize((size, size), Image.LANCZOS)

    def save_ico(path, images):
        images = sorted(images, key=lambda i: i.width, reverse=True)
        images[0].save(path, format="ICO", sizes=[i.size for i in images], append_images=images[1:])

    def save_icns(path, draw):
        draw(1024).save(path, format="ICNS", append_images=[draw(n) for n in (16, 32, 64, 128, 256, 512)])

    for folder in ("content", "msix/Assets", "stubinstaller"):
        (OUT / folder).mkdir(parents=True, exist_ok=True)

    for n in (16, 22, 24, 32, 48, 64, 128, 256):
        tile(n).save(OUT / f"default{n}.png")
    tile(300).save(OUT / "VisualElements_150.png")
    tile(142).save(OUT / "VisualElements_70.png")
    tile(300, private=True).save(OUT / "PrivateBrowsing_150.png")
    tile(142, private=True).save(OUT / "PrivateBrowsing_70.png")
    paper_scene(1440, 880, 360).save(OUT / "background.png")

    save_ico(OUT / "firefox.ico", [tile(n) for n in (16, 24, 32, 48, 256)])
    save_ico(OUT / "firefox64.ico", [tile(n) for n in (16, 24, 32, 48, 64)])
    save_ico(OUT / "newtab.ico", [tile(n) for n in (16, 32)])
    save_ico(OUT / "newwindow.ico", [tile(n) for n in (16, 32)])
    save_ico(OUT / "pbmode.ico", [tile(n, private=True) for n in (16, 24, 32, 48, 256)])
    save_ico(OUT / "document.ico", [document(n) for n in (16, 32, 48, 256)])
    save_ico(OUT / "document_pdf.ico", [document(n) for n in (16, 32, 48, 256)])
    # Sadim: the icon of setup.exe and the uninstaller (Mozilla's setup.ico in
    # toolkit/mozapps/installer/windows/nsis/, which scripts/apply.sh replaces),
    # seen on the window and the taskbar while they run. Window and taskbar
    # sizes at 100% to 200% scaling, no 256 px image: no one sees these files in
    # Explorer, and each image is stored twice, in setup.exe and helper.exe.
    save_ico(OUT / "setup.ico", [tile(n) for n in (16, 20, 24, 32, 40, 48, 64)])

    save_icns(OUT / "firefox.icns", tile)
    save_icns(OUT / "document.icns", document)
    save_icns(OUT / "disk.icns", tile)

    # NSIS installer art: 24-bit bitmaps on white with the gradient mark. The
    # header's mark is at the inline end (right in English, left in right-to-left
    # languages).
    header = mark(45)
    on(Image.new("RGBA", (150, 57), WHITE), header, x=150 - header.width - 10).convert("RGB").save(
        OUT / "wizHeader.bmp"
    )
    on(Image.new("RGBA", (150, 57), WHITE), header, x=10).convert("RGB").save(OUT / "wizHeaderRTL.bmp")
    paper_scene(164, 314, 110).convert("RGB").save(OUT / "wizWatermark.bmp")
    paper_scene(1344, 822, 340).convert("RGB").save(OUT / "stubinstaller" / "bgstub.jpg", quality=92)

    assets = OUT / "msix" / "Assets"
    tile(44).save(assets / "Document44x44.png")
    tile(620).save(assets / "LargeTile.scale-200.png")
    tile(300).save(assets / "MedTile.scale-200.png")
    tile(142).save(assets / "SmallTile.scale-200.png")
    tile(300).save(assets / "Square150x150Logo.scale-200.png")
    tile(88).save(assets / "Square44x44Logo.scale-200.png")
    tile(256).save(assets / "Square44x44Logo.targetsize-256.png")
    # Unplated: on a dark taskbar the lifted gradient, on a light one the brand gradient.
    tile(256, kind="dark").save(assets / "Square44x44Logo.altform-unplated_targetsize-256.png")
    tile(256).save(assets / "Square44x44Logo.altform-lightunplated_targetsize-256.png")
    tile(100).save(assets / "StoreLogo.scale-200.png")
    on(Image.new("RGBA", (620, 300)), mark(210)).save(assets / "Wide310x150Logo.scale-200.png")

    # Inside the browser the mark is the gradient mark alone (owner, 2026-12-12).
    # about-logo.svg takes lifted stops on a dark page, and scripts/plain-mark.py
    # points Firefox's in-app uses of the PNGs at it. The PNGs left are for what
    # cannot take an SVG: the QR code's centre (on white) and the private
    # window's page (always dark, so the lifted private mark).
    content = OUT / "content"
    paper_scene(300, 236, 150).convert("RGB").save(content / "about.png")
    square(192).save(content / "about-logo.png")
    square(384).save(content / "about-logo@2x.png")
    square(192, "dark").save(content / "about-logo-private.png")
    square(384, "dark").save(content / "about-logo-private@2x.png")
    (content / "about-logo.svg").write_text(svgs["sadim-mark-auto.svg"])
    (content / "document_pdf.svg").write_text(document_pdf_svg(svgs["sadim-mark.svg"]))
    (content / "about-wordmark.svg").write_text(WORDMARK.format(root_fill="", text_fill=' fill="context-fill"'))
    (content / "firefox-wordmark.svg").write_text(
        WORDMARK.format(root_fill=f' fill="context-fill {INK}"', text_fill="")
    )


def document_pdf_svg(mark_text):
    """A page with a folded corner and the gradient mark: the page is always light."""
    inner = mark_text[mark_text.index(">", mark_text.index("<svg")) + 1 : mark_text.rindex("</svg>")]
    w, h = (float(v) for v in re.search(r'viewBox="0 0 ([\d.]+) ([\d.]+)"', mark_text).groups())
    side = h * 1.2
    view_box = f"{(w - side) / 2:.2f} {(h - side) / 2:.2f} {side:.2f} {side:.2f}"
    return f"""<!-- This Source Code Form is subject to the terms of the Mozilla Public
   - License, v. 2.0. If a copy of the MPL was not distributed with this
   - file, You can obtain one at http://mozilla.org/MPL/2.0/. -->
<!-- PDF document icon drawn by scripts/make-branding-art.py with the Sadim mark. -->
<svg xmlns="{SVG_NS}" width="256" height="256" viewBox="0 0 256 256">
  <path d="M41 10h122l51 51v185H41z" fill="{PAPER}" stroke="{INK}" stroke-width="4"/>
  <path d="M163 10v51h51z" fill="{PURPLE}"/>
  <svg x="69" y="97" width="118" height="118" viewBox="{view_box}">{inner}</svg>
</svg>
"""


# The owner's artwork has no Sadim wordmark yet: set the name in the system font.
WORDMARK = """<!-- This Source Code Form is subject to the terms of the Mozilla Public
   - License, v. 2.0. If a copy of the MPL was not distributed with this
   - file, You can obtain one at http://mozilla.org/MPL/2.0/. -->
<!-- Wordmark set in the system font by scripts/make-branding-art.py. -->
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 250 99"{root_fill}>
  <text x="0" y="78" textLength="250" lengthAdjust="spacingAndGlyphs"
        font-family="Segoe UI, Helvetica, Arial, sans-serif" font-size="88"
        font-weight="600"{text_fill}>Sadim</text>
</svg>
"""


if __name__ == "__main__":
    main()
