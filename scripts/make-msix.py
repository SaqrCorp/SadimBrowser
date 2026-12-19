#!/usr/bin/env python3
# This Source Code Form is subject to the terms of the Mozilla Public
# License, v. 2.0. If a copy of the MPL was not distributed with this
# file, You can obtain one at http://mozilla.org/MPL/2.0/.
"""Package Sadim's Windows build as an MSIX for the Microsoft Store.

The Store is the only way to ship Sadim on Windows without a SmartScreen
warning and without buying a certificate: Microsoft re-signs an MSIX package
after certification, while an MSI or EXE installer has to be signed by the
publisher first (docs/STORE.md, and
https://learn.microsoft.com/en-us/windows/apps/package-and-deploy/code-signing-options).

What this does, in order:

1. Reads the version from the zip's name (`sadim-153.9.0.1.en-US.win64.zip`)
   and turns it into an MSIX version (`153.9.1.0`, see `msix_version`).
2. Reads the package identity from `packaging/windows/msix/identity.json`,
   which holds the values Partner Center gives the owner. A package whose
   identity does not match them is refused by the Store.
3. Unpacks the zip into `VFS\\ProgramFiles\\<install dir>\\`, the layout
   Firefox's own MSIX uses, and writes `AppxManifest.xml` from
   `packaging/windows/msix/AppxManifest.xml.in`.
4. Draws the seven tile, store and document images the manifest names from
   `branding/sadim/default256.png`, at the sizes Windows requires (Pillow).
5. Turns the updater off for this build (`distribution/policies.json`,
   `DisableAppUpdate`), because an MSIX package is installed read-only under
   `WindowsApps` and is updated by the Store, not by Firefox's updater.
   Firefox disables its own updater in MSIX packages for the same reason
   (https://firefox-source-docs.mozilla.org/browser/installer/windows/installer/MSIX.html).
6. Packs with `makeappx.exe` from the Windows SDK. `--stage-only` stops after
   step 5, which is what the tests and a review use; nothing in steps 1 to 5
   needs Windows.

The package is unsigned: the Store re-signs it, so no certificate is needed
for the Store. `--sign <pfx>` signs it with signtool and a certificate of your
own, for a sideload test on a machine that trusts that certificate.

Usage:
  scripts/make-msix.py --zip out/sadim-153.9.0.1.en-US.win64.zip \\
      --out out/sadim-153.9.0.1.win64.msix
  scripts/make-msix.py --assets-out build/msix-images     # only draw the images
  scripts/make-msix.py --zip ... --out ... --stage-only build/msix
  scripts/make-msix.py --zip ... --out ... --sign sadim-test.pfx --sign-password-env PFX_PASSWORD

Exit status is 1 on any refusal, with the reason on stderr.
"""

import argparse
import hashlib
import json
import os
import re
import shutil
import subprocess
import sys
import tempfile
import xml.etree.ElementTree as ET
import zipfile
from pathlib import Path

REPO = Path(__file__).resolve().parent.parent
TEMPLATE = REPO / "packaging" / "windows" / "msix" / "AppxManifest.xml.in"
IDENTITY = REPO / "packaging" / "windows" / "msix" / "identity.json"
MARK = REPO / "branding" / "sadim" / "default256.png"
VERSION_FILE = REPO / "version.txt"

# The folder the browser's files sit in, under the package's Program Files
# virtual folder. Firefox's package calls its own "Firefox Package Root"; a
# name without spaces keeps paths and command lines plain.
INSTALL_DIR = "Sadim"
APP_NAME = "sadim"
ARCH = "x64"
# toolkit/mozapps/notificationserver/NotificationComServer.cpp. The same
# value Firefox's package declares, and per package, so they do not clash.
NOTIFICATION_CLSID = "916f9b5d-b5b2-4d36-b047-03c7a52f81c8"

# Every image the manifest names, at the size Windows requires. The Store
# rejects a package whose images are not the declared size.
ASSETS = {
    "StoreLogo.png": (50, 50),
    "Square44x44Logo.png": (44, 44),
    "Square71x71Logo.png": (71, 71),
    "Square150x150Logo.png": (150, 150),
    "Square310x310Logo.png": (310, 310),
    "Wide310x150Logo.png": (310, 150),
    "Document44x44.png": (44, 44),
}


def fail(message):
    """Print a refusal in the form the other scripts use, and stop."""
    print(f"error: {message}", file=sys.stderr)
    raise SystemExit(1)


def msix_version(version):
    """Turn Sadim's version into the four-part number an MSIX package takes.

    `version.txt` holds the ESR version and Sadim's build number of it,
    `153.9.0.1`. The Store reserves the fourth part of an MSIX version and
    requires it to be 0, so Sadim's build number moves to the third part:
    `153.9.0.1` becomes `153.9.1.0`, and the next build `153.9.0.2` becomes
    `153.9.2.0`. That stays increasing across an ESR move (`153.10.0.1`
    becomes `153.10.1.0`), which is what the Store checks, as long as the
    ESR's own third part is 0, which it is for every ESR release.

    Beta, alpha and release-candidate numbers cannot be expressed: the Store
    takes four numbers and nothing else, so a beta reaches the Store only
    through a package flight of a release number (docs/STORE.md).
    """
    core = version.strip()
    if re.search(r"[A-Za-z]", core):
        fail(
            f"{core} is not a release version. An MSIX version is four numbers, "
            "so a beta, alpha or release candidate cannot be packaged for the "
            "Store; a beta reaches the Store only as a package flight of a "
            "release number (docs/STORE.md)."
        )
    parts = core.split(".")
    if len(parts) != 4 or not all(p.isdigit() for p in parts):
        fail(f"{core} is not the four-part version version.txt holds (for example 153.9.0.1).")
    major, minor, esr_patch, build = (int(p) for p in parts)
    if esr_patch != 0:
        fail(
            f"{core} has {esr_patch} as the ESR's own third part. This script puts "
            "Sadim's build number there because the Store requires the fourth part "
            "to be 0, so it cannot also carry an ESR third part; decide the mapping "
            "before packaging this version."
        )
    if not 1 <= build <= 65535:
        fail(f"{core}: the build number {build} does not fit an MSIX version part (1 to 65535).")
    if major == 0 or major > 65535 or minor > 65535:
        fail(f"{core}: {major}.{minor} does not fit an MSIX version part (1 to 65535).")
    return f"{major}.{minor}.{build}.0"


def read_identity(path, allow_placeholder):
    """Read the identity values Partner Center gave the owner."""
    try:
        data = json.loads(path.read_text(encoding="utf-8"))
    except FileNotFoundError:
        fail(f"{path} is missing.")
    except json.JSONDecodeError as error:
        fail(f"{path} is not JSON: {error}")
    wanted = ("name", "publisher", "publisherDisplayName", "displayName", "description")
    for key in wanted:
        if not isinstance(data.get(key), str) or not data[key].strip():
            fail(f'{path} has no "{key}".')
    if "REPLACE" in data["publisher"] and not allow_placeholder:
        fail(
            f'{path} still holds the placeholder publisher "{data["publisher"]}". '
            'Partner Center shows the real one under the app\'s "View app identity '
            'details"; copy it exactly, then run this again. --stage-only '
            "accepts the placeholder, for a review without Partner Center."
        )
    name = data["name"]
    if len(name) > 50 or not re.fullmatch(r"[A-Za-z0-9.\-]+", name) or "." not in name:
        fail(
            f'{path}: the package name "{name}" must be 50 characters or fewer, of '
            "letters, digits, periods and dashes, with a period in it "
            "(Publisher.AppName), exactly as Partner Center shows it."
        )
    return data


def version_from_zip(zip_path):
    """The version in a package name: sadim-153.9.0.1.en-US.win64.zip."""
    match = re.fullmatch(r"sadim-(.+)\.en-US\.win64\.zip", Path(zip_path).name)
    if not match:
        return None
    return match.group(1)


def unpack(zip_path, staging):
    """Copy the browser's files into the package's Program Files folder."""
    target = staging / "VFS" / "ProgramFiles" / INSTALL_DIR
    with zipfile.ZipFile(zip_path) as package:
        names = [n for n in package.namelist() if not n.endswith("/")]
        if not names:
            fail(f"{zip_path} is empty.")
        tops = {n.split("/", 1)[0] for n in names}
        if len(tops) != 1:
            fail(
                f"{zip_path} does not hold one top-level folder, but {sorted(tops)}; "
                "the package step's zip holds the browser under a single folder."
            )
        top = tops.pop()
        for info in package.infolist():
            if info.is_dir():
                continue
            relative = info.filename.split("/", 1)[1] if "/" in info.filename else ""
            if not relative:
                continue
            destination = target / relative
            destination.parent.mkdir(parents=True, exist_ok=True)
            with package.open(info) as source, open(destination, "wb") as out:
                shutil.copyfileobj(source, out)
    if not (target / f"{APP_NAME}.exe").is_file():
        fail(f"{zip_path} has no {top}/{APP_NAME}.exe; is this Sadim's Windows package?")
    return target


def disable_updater(app_dir):
    """Turn the built-in updater off, the way an MSIX package needs.

    An MSIX package lives in a read-only folder under WindowsApps and is
    replaced wholesale by the Store, so Firefox's updater can neither write
    the new files nor run its maintenance service. Firefox disables its
    updater in MSIX packages; Sadim does it here with the enterprise policy
    Gecko already honours, so no patch is carried and nothing else changes.
    A package flight or a new Store submission is how a packaged Sadim
    updates.
    """
    path = app_dir / "distribution" / "policies.json"
    data = {"policies": {}}
    if path.is_file():
        data = json.loads(path.read_text(encoding="utf-8"))
        data.setdefault("policies", {})
    data["policies"]["DisableAppUpdate"] = True
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(json.dumps(data, indent=2, sort_keys=True) + "\n", encoding="utf-8")
    return path


def use_assets(source):
    """Copy images drawn earlier (--assets-out) into the package."""
    source = Path(source)
    missing = [name for name in ASSETS if not (source / name).is_file()]
    if missing:
        fail(
            f"{source} has no {', '.join(missing)}; draw them with --assets-out first."
        )
    return source


def make_assets(assets_dir):
    """Draw the tile, store and document images from Sadim's mark."""
    try:
        from PIL import Image
    except ImportError:
        fail(
            "Pillow is needed to draw the package images: python3 -m pip install "
            "-r scripts/requirements-msix.txt"
        )
    if not MARK.is_file():
        fail(f"{MARK} is missing; the package images are drawn from it.")
    mark = Image.open(MARK).convert("RGBA")
    assets_dir.mkdir(parents=True, exist_ok=True)
    for name, (width, height) in ASSETS.items():
        canvas = Image.new("RGBA", (width, height), (0, 0, 0, 0))
        # 80% of the tile, centred, so the mark has the margin Windows expects
        # on every logo size rather than touching the edges.
        scale = min(width * 0.8 / mark.width, height * 0.8 / mark.height)
        size = (max(1, round(mark.width * scale)), max(1, round(mark.height * scale)))
        resized = mark.resize(size, Image.LANCZOS)
        canvas.paste(resized, ((width - size[0]) // 2, (height - size[1]) // 2), resized)
        canvas.save(assets_dir / name, "PNG", optimize=True)
    return assets_dir


def write_manifest(staging, identity, version):
    """Render AppxManifest.xml from the template."""
    tokens = {
        "APPX_IDENTITY": identity["name"],
        "APPX_PUBLISHER": identity["publisher"],
        "APPX_VERSION": version,
        "APPX_ARCH": ARCH,
        "APPX_DISPLAYNAME": identity["displayName"],
        "APPX_PUBLISHER_DISPLAY_NAME": identity["publisherDisplayName"],
        "APPX_DESCRIPTION": identity["description"],
        "APPX_INSTDIR": INSTALL_DIR,
        "MOZ_APP_NAME": APP_NAME,
        "MOZ_INOTIFICATIONACTIVATION_CLSID": NOTIFICATION_CLSID,
    }
    text = TEMPLATE.read_text(encoding="utf-8")
    for key, value in tokens.items():
        text = text.replace(f"@{key}@", value)
    left = sorted(set(re.findall(r"@[A-Z_]+@", text)))
    if left:
        fail(f"{TEMPLATE} holds tokens this script does not fill: {', '.join(left)}")
    manifest = staging / "AppxManifest.xml"
    manifest.write_text(text, encoding="utf-8")
    try:
        ET.parse(manifest)
    except ET.ParseError as error:
        fail(f"the rendered manifest is not well-formed XML: {error}")
    return manifest


def find_tool(name, override=None):
    """Find a Windows SDK tool: override, environment, PATH, then the SDK."""
    if override:
        path = Path(override)
        if not path.is_file():
            fail(f"{override} is not a file.")
        return str(path)
    from_env = os.environ.get(name.upper())
    if from_env:
        return from_env
    found = shutil.which(name) or shutil.which(f"{name}.exe")
    if found:
        return found
    roots = [os.environ.get("WINDOWSSDKDIR"), r"C:\Program Files (x86)\Windows Kits\10"]
    for root in roots:
        if not root:
            continue
        candidates = sorted(Path(root).glob(f"bin/*/{ARCH}/{name}.exe"))
        if candidates:
            return str(candidates[-1])
    return None


def pack(staging, output, makeappx):
    """Pack the staged folder with makeappx (or makemsix on Linux)."""
    tool = find_tool("makeappx", makeappx)
    if not tool:
        fail(
            "makeappx.exe was not found. It ships with the Windows SDK; pass "
            "--makeappx <path>, set MAKEAPPX, or set WINDOWSSDKDIR. On Linux, "
            "Mozilla's makemsix from the msix-packaging toolchain takes the same "
            "arguments (see the engine's mach repackage msix)."
        )
    args = [tool, "pack", "/d", str(staging), "/p", str(output), "/overwrite"]
    result = subprocess.run(args, capture_output=True, text=True)
    if result.returncode != 0:
        sys.stderr.write(result.stdout)
        sys.stderr.write(result.stderr)
        fail(f"makeappx pack failed with status {result.returncode}.")
    if not output.is_file():
        fail(f"makeappx reported success but {output} does not exist.")
    return output


def verify(output, makeappx):
    """Read the package back, so a broken one fails here and not in review.

    makeappx writes the block map, the content types and the manifest Windows
    reads; unpacking again proves the file is a package at all and that the
    browser and its manifest are inside it.
    """
    tool = find_tool("makeappx", makeappx)
    if not tool:
        return
    with tempfile.TemporaryDirectory(prefix="sadim-msix-check-") as check:
        result = subprocess.run(
            [tool, "unpack", "/p", str(output), "/d", check, "/o"],
            capture_output=True,
            text=True,
        )
        if result.returncode != 0:
            sys.stderr.write(result.stdout)
            sys.stderr.write(result.stderr)
            fail(f"makeappx could not read back the package it wrote (status {result.returncode}).")
        for wanted in (
            "AppxManifest.xml",
            "AppxBlockMap.xml",
            "[Content_Types].xml",
            f"VFS/ProgramFiles/{INSTALL_DIR}/{APP_NAME}.exe",
        ):
            if not (Path(check) / wanted).is_file():
                fail(f"the package has no {wanted}; Windows would refuse it.")


def sign(output, pfx, password):
    """Sign the package locally with signtool, for a sideload test."""
    tool = find_tool("signtool")
    if not tool:
        fail("signtool.exe was not found; it ships with the Windows SDK.")
    args = [tool, "sign", "/fd", "SHA256", "/f", str(pfx), "/a"]
    if password:
        args += ["/p", password]
    args.append(str(output))
    result = subprocess.run(args, capture_output=True, text=True)
    if result.returncode != 0:
        sys.stderr.write(result.stdout)
        sys.stderr.write(result.stderr)
        fail(f"signtool failed with status {result.returncode}.")


def main():
    parser = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    parser.add_argument("--zip", help="the package step's sadim-<version>.en-US.win64.zip")
    parser.add_argument("--out", help="the .msix to write")
    parser.add_argument(
        "--identity", default=str(IDENTITY), help="identity values from Partner Center"
    )
    parser.add_argument(
        "--stage-only", metavar="DIR", help="stage into DIR and stop before packing"
    )
    parser.add_argument(
        "--assets", metavar="DIR", help="use images drawn earlier instead of drawing them"
    )
    parser.add_argument(
        "--assets-out", metavar="DIR", help="draw the package images into DIR and exit"
    )
    parser.add_argument("--makeappx", help="path to makeappx.exe (or makemsix)")
    parser.add_argument("--sign", metavar="PFX", help="sign the package with this certificate")
    parser.add_argument(
        "--sign-password-env",
        metavar="NAME",
        help="environment variable holding the certificate's password",
    )
    args = parser.parse_args()

    if args.assets_out:
        make_assets(Path(args.assets_out).resolve())
        print(f"Drew {len(ASSETS)} package images in {Path(args.assets_out).resolve()}")
        return 0

    if not args.zip or not args.out:
        parser.error("--zip and --out are required unless --assets-out is used")
    zip_path = Path(args.zip).resolve()
    if not zip_path.is_file():
        fail(f"{zip_path} does not exist.")
    output = Path(args.out).resolve()

    version = version_from_zip(zip_path)
    if version is None:
        version = VERSION_FILE.read_text(encoding="utf-8").strip()
    else:
        recorded = VERSION_FILE.read_text(encoding="utf-8").strip()
        if recorded != version:
            fail(
                f"{zip_path.name} holds {version} but version.txt says {recorded}; "
                "the package would be named for a version it does not hold."
            )
    msix = msix_version(version)
    identity = read_identity(
        Path(args.identity), allow_placeholder=bool(args.stage_only)
    )

    staging = (
        Path(args.stage_only).resolve()
        if args.stage_only
        else Path(tempfile.mkdtemp(prefix="sadim-msix-"))
    )
    try:
        if staging.exists() and args.stage_only:
            shutil.rmtree(staging)
        staging.mkdir(parents=True, exist_ok=True)
        app_dir = unpack(zip_path, staging)
        policies = disable_updater(app_dir)
        if args.assets:
            source = use_assets(args.assets)
            (staging / "Assets").mkdir(parents=True, exist_ok=True)
            for name in ASSETS:
                shutil.copyfile(source / name, staging / "Assets" / name)
        else:
            make_assets(staging / "Assets")
        write_manifest(staging, identity, msix)
        print(f"Staged {INSTALL_DIR} {version} as MSIX version {msix}")
        print(f"  identity: {identity['name']}, publisher {identity['publisher']}")
        print(f"  updater off: {policies.relative_to(staging)}")
        if args.stage_only:
            print(f"  staging: {staging}")
            return 0

        output.parent.mkdir(parents=True, exist_ok=True)
        pack(staging, output, args.makeappx)
        verify(output, args.makeappx)
        if args.sign:
            password = os.environ.get(args.sign_password_env) if args.sign_password_env else None
            sign(output, args.sign, password)
    finally:
        if not args.stage_only:
            shutil.rmtree(staging, ignore_errors=True)

    digest = hashlib.sha256(output.read_bytes()).hexdigest()
    print(f"Wrote {output} ({output.stat().st_size} bytes)")
    print(f"  sha256 {digest}")
    print(
        "  Unsigned: the Store re-signs it after certification. For the Store, "
        "upload this file (or a .msixupload built from it) in Partner Center "
        "(docs/STORE.md)."
    )
    return 0


if __name__ == "__main__":
    sys.exit(main())
