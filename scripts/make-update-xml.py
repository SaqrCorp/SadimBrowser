#!/usr/bin/env python3
# This Source Code Form is subject to the terms of the Mozilla Public
# License, v. 2.0. If a copy of the MPL was not distributed with this
# file, You can obtain one at http://mozilla.org/MPL/2.0/.
"""Read a complete MAR and write the update files that offer it.

    make-update-xml.py info  --mar FILE --channel-id ID
    make-update-xml.py write --mar FILE --channel-id ID --url URL
                             --display-version V --details-url URL
                             [--download FILE ...]
                             [--output FILE]
                             [--channels updates/channels.json
                              --channel NAME [--channel NAME ...]
                              --target BUILD_TARGET]
    make-update-xml.py partials --mar FILE --channel-id ID
                                --channels updates/channels.json
                                --channel NAME [--channel NAME ...]
                                --target BUILD_TARGET
    make-update-xml.py add-partial --mar PARTIAL --channel-id ID --url URL
                                   (--from-mar FILE | --from-sha512 HEX)
                                   --channels updates/channels.json
                                   --channel NAME [--channel NAME ...]
                                   --target BUILD_TARGET
    make-update-xml.py manifests --channels updates/channels.json --out DIR
                                 [--halt NAME ...]
    make-update-xml.py halt --channels updates/channels.json
                            --channel NAME on|off

Everything in update.xml comes from the MAR itself: the version and build ID
from its application.ini, the size and SHA-512 from its bytes. The MAR's
product information block must name the expected MAR channel ID and the same
version as application.ini, so a dev MAR never lands on the release channel.

Partial updates (docs/RELEASING-UPDATES.md, Partial updates): `partials`
prints, one JSON object per line, the partial MARs a new complete MAR needs
before `write` records it, one for each release the channels offer now, and
the file name each gets (scripts/make-partial-mar.sh makes them). After
`write`, `add-partial` checks a signed partial against the release it was made
from (the channel's previous release, by the SHA-512 of its complete MAR,
given as the file or its hash) and records it beside the current release. update.xml then offers the partial
first and the complete MAR second: a client on the previous build downloads
only what changed. On any other build the updater finds a file that does not
match (it checks each file's size and CRC before patching it), undoes the
update and leaves the browser as it was, and Firefox downloads the complete
MAR instead (UpdateService.sys.mjs, handleFallbackToCompleteUpdate). Such a
client downloads the partial for nothing first: one file serves every build.

Sadim's update files are static: one <channel>-<BUILD_TARGET>.xml per channel
and target on the `updates` prerelease of this repository, which the URL
compiled into every build asks for (patches/0030). The client refuses an
offer that is not newer than itself (UpdateService.sys.mjs
updateIsAtLeastAsOldAs), so one file serves every older build.

`--channels` records the MAR as the target's current release in
updates/channels.json, in each `--channel`; the old current release becomes
the previous one, kept as the record of what a rollback would rebuild.
`manifests` writes every channel's and target's file from channels.json; a
halted channel, a `--halt` one or a target with no release gets
<updates/>. .github/workflows/publish-updates.yml runs it on every change to
channels.json on main (docs/RELEASING-UPDATES.md).

The update file names no page to open after the update: Sadim opens the
version's page in the update log itself, after every update to a higher
version on beta and release (components/sadimupdate, patches/0032), so an
openURL would never be read. Each `--download` is an installer or package
published beside the MAR, in the same folder of the same release; its name,
address, size and SHA-256 go into channels.json for the website's download
page (site/).

Standard library only, so it runs in the build job with the system Python.
Formats: internal firefox-engineering notes sections 4.2, 4.3 and 7.3.
"""

import argparse
import bz2
import configparser
import hashlib
import json
import lzma
import os
import re
import importlib.util
import struct
import sys

# The build targets Sadim ships, as Firefox fills %BUILD_TARGET%
# (UpdateUtils.sys.mjs): every channel gets a file for each.
TARGETS = ("WINNT_x86_64-msvc-x64", "Linux_x86_64-gcc3")
# Pull request and hand builds (scripts/sadim-version.py, channel test) ask
# for these files and are always offered nothing, so a build under test never
# replaces itself.
ALWAYS_EMPTY = ("test",)
# application.ini sits at the root on Windows and Linux, here on macOS.
APP_INI_NAMES = ("application.ini", "Contents/Resources/application.ini")
PRODUCT_INFO_BLOCK = 1


class MarError(Exception):
    pass


def read_mar(path):
    """Return a MAR's product information, signature count and index.

    Layout: modules/libmar/src/mar_private.h and mar_read.c. Both Mozilla's
    `mar` and the Python `mar` tool write the signed layout, with a signature
    count of zero before signing.
    """
    with open(path, "rb") as f:
        data = f.read()
    if data[:4] != b"MAR1":
        raise MarError(f"{path} is not a MAR file")
    (index_offset,) = struct.unpack(">I", data[4:8])
    if index_offset > len(data) - 4:
        raise MarError(f"{path}: index offset {index_offset} is past the end")
    file_size, sig_count = struct.unpack(">QI", data[8:20])
    if file_size != len(data):
        raise MarError(f"{path}: header says {file_size} bytes, file has {len(data)}")
    pos = 20
    for _ in range(sig_count):
        _algorithm, size = struct.unpack(">II", data[pos : pos + 8])
        pos += 8 + size
    (sections,) = struct.unpack(">I", data[pos : pos + 4])
    pos += 4
    channel = version = None
    for _ in range(sections):
        size, block = struct.unpack(">II", data[pos : pos + 8])
        if block == PRODUCT_INFO_BLOCK:
            fields = data[pos + 8 : pos + size].split(b"\0")
            channel, version = fields[0].decode(), fields[1].decode()
        pos += size
    (index_size,) = struct.unpack(">I", data[index_offset : index_offset + 4])
    pos, end = index_offset + 4, index_offset + 4 + index_size
    entries = {}
    while pos < end:
        offset, length, flags = struct.unpack(">III", data[pos : pos + 12])
        name_end = data.index(b"\0", pos + 12)
        entries[data[pos + 12 : name_end].decode()] = (offset, length, flags)
        pos = name_end + 1
    if channel is None:
        raise MarError(f"{path} has no product information block (MAR channel ID and version)")
    return {"channel": channel, "version": version, "signatures": sig_count, "entries": entries, "data": data}


def read_member(mar, name):
    offset, length, _flags = mar["entries"][name]
    raw = mar["data"][offset : offset + length]
    if raw.startswith(b"\xfd7zXZ\x00"):
        return lzma.decompress(raw)
    if raw.startswith(b"BZh"):
        return bz2.decompress(raw)
    return raw


def app_info(mar):
    for name in APP_INI_NAMES:
        if name in mar["entries"]:
            ini = configparser.ConfigParser(interpolation=None)
            ini.read_string(read_member(mar, name).decode("utf-8"))
            return {"version": ini["App"]["Version"], "buildID": ini["App"]["BuildID"]}
    raise MarError("the MAR has no application.ini")


def manifest_type(path, mar):
    """`complete` or `partial`, from the first line of the MAR's updatev3.manifest."""
    if "updatev3.manifest" not in mar["entries"]:
        raise MarError(f"{path} has no updatev3.manifest; it is not an update")
    first = read_member(mar, "updatev3.manifest").split(b"\n", 1)[0].strip()
    match = re.fullmatch(rb'type "(complete|partial)"', first)
    if not match:
        raise MarError(f"{path}: updatev3.manifest starts with {first[:40]!r}, not a type line")
    return match.group(1).decode()


def mar_facts(mar):
    return {
        "channelID": mar["channel"],
        "signatures": mar["signatures"],
        "files": len(mar["entries"]),
        "size": len(mar["data"]),
        "hashFunction": "sha512",
        "hashValue": hashlib.sha512(mar["data"]).hexdigest(),
    }


def inspect(path, channel_id):
    """Check a complete MAR against the expected channel ID and return its facts."""
    mar = read_mar(path)
    if mar["channel"] != channel_id:
        raise MarError(f"{path} is for MAR channel {mar['channel']!r}, expected {channel_id!r}")
    if manifest_type(path, mar) != "complete":
        raise MarError(f"{path} is a partial update; this needs a complete one")
    app = app_info(mar)
    if mar["version"] != app["version"]:
        raise MarError(
            f"{path}: product information says version {mar['version']}, application.ini says {app['version']}"
        )
    return {"appVersion": app["version"], "buildID": app["buildID"], **mar_facts(mar)}


def inspect_partial(path, channel_id):
    """Check a partial MAR against the expected channel ID and return its facts.

    A partial holds application.ini as a binary diff, so its version is the
    one in its product information block, which scripts/make-partial-mar.sh
    copies from the complete MAR it was made from.
    """
    mar = read_mar(path)
    if mar["channel"] != channel_id:
        raise MarError(f"{path} is for MAR channel {mar['channel']!r}, expected {channel_id!r}")
    if manifest_type(path, mar) != "partial":
        raise MarError(f"{path} is a complete update, not a partial one")
    return {"appVersion": mar["version"], **mar_facts(mar)}


def _load_versions():
    path = os.path.join(os.path.dirname(os.path.abspath(__file__)), "sadim-version.py")
    spec = importlib.util.spec_from_file_location("sadim_version", path)
    module = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(module)
    return module


def compare_versions(a, b):
    """-1, 0 or 1, in Firefox's order (153.9.0.1b2 < 153.9.0.1); scripts/sadim-version.py."""
    return _load_versions().compare(a, b)


def is_newer(release, version, build_id):
    """True when `release` is an update for a client at version and build ID.

    The client offers an update only when it is a higher version, or the same
    version with another build ID (UpdateService.sys.mjs updateIsAtLeastAsOldAs);
    Sadim only ever ships newer build IDs, so equal versions compare build IDs.
    """
    order = compare_versions(release["appVersion"], version)
    if order:
        return order > 0
    return int(release["buildID"]) > int(build_id)


def attr(value):
    """An XML attribute value in double quotes, escaped for XML."""
    text = str(value).replace("&", "&amp;").replace("<", "&lt;").replace(">", "&gt;").replace('"', "&quot;")
    return f'"{text}"'


def patch_element(kind, patch):
    fields = (
        ("type", kind),
        ("URL", patch["url"]),
        ("hashFunction", patch["hashFunction"]),
        ("hashValue", patch["hashValue"]),
        ("size", patch["size"]),
    )
    return "    <patch " + " ".join(f"{k}={attr(v)}" for k, v in fields) + "/>\n"


def update_xml(release):
    """The update.xml for one release, or `<updates/>` for None.

    A release with a partial offers it before the complete MAR: Firefox
    picks the partial first and falls back to the complete one when the
    partial does not fit (UpdateService.sys.mjs _selectPatch,
    handleFallbackToCompleteUpdate).
    """
    head = '<?xml version="1.0" encoding="UTF-8"?>\n'
    if release is None:
        return head + "<updates/>\n"
    fields = [
        ("appVersion", release["appVersion"]),
        ("buildID", release["buildID"]),
        ("detailsURL", release["detailsURL"]),
        ("displayVersion", release["displayVersion"]),
        ("type", "minor"),
    ]
    update = " ".join(f"{k}={attr(v)}" for k, v in fields)
    patches = ""
    if release.get("partial"):
        patches += patch_element("partial", release["partial"])
    patches += patch_element("complete", release)
    return f"{head}<updates>\n  <update {update}>\n{patches}  </update>\n</updates>\n"


RELEASE_KEYS = {
    "appVersion": str,
    "displayVersion": str,
    "buildID": str,
    "detailsURL": str,
    "url": str,
    "size": int,
    "hashFunction": str,
    "hashValue": str,
}


DOWNLOAD_KEYS = {"name": str, "url": str, "size": int, "sha256": str}

PARTIAL_KEYS = {"url": str, "size": int, "hashFunction": str, "hashValue": str}


def validate_partial(where, release):
    """A release's partial: what it applies to, and its MAR's address, size and SHA-512."""
    partial = release["partial"]
    if not isinstance(partial, dict):
        raise ValueError(f"channels.json: {where}.partial must be an object")
    source = partial.get("from")
    if not isinstance(source, dict) or not all(isinstance(source.get(k), str) for k in ("appVersion", "buildID")):
        raise ValueError(f"channels.json: {where}.partial.from must name an appVersion and a buildID")
    for key, kind in PARTIAL_KEYS.items():
        if not isinstance(partial.get(key), kind) or isinstance(partial.get(key), bool):
            raise ValueError(f"channels.json: {where}.partial.{key} must be {kind.__name__}")
    if not partial["url"].startswith("https://"):
        raise ValueError(f"channels.json: {where}.partial.url must be https")
    if partial["hashFunction"] != "sha512" or not re.fullmatch(r"[0-9a-f]{128}", partial["hashValue"]):
        raise ValueError(f"channels.json: {where}.partial must carry a sha512 hashValue of 128 lowercase hex digits")
    if not is_newer(release, source["appVersion"], source["buildID"]):
        raise ValueError(f"channels.json: {where}.partial.from must be older than the release")


def validate_downloads(where, downloads):
    if not isinstance(downloads, list):
        raise ValueError(f"channels.json: {where}.downloads must be a list")
    for item in downloads:
        for key, kind in DOWNLOAD_KEYS.items():
            if not isinstance(item.get(key), kind) or isinstance(item.get(key), bool):
                raise ValueError(f"channels.json: {where}.downloads[].{key} must be {kind.__name__}")
        if not item["url"].startswith("https://"):
            raise ValueError(f"channels.json: {where}.downloads[].url must be https")
        if len(item["sha256"]) != 64 or any(c not in "0123456789abcdef" for c in item["sha256"]):
            raise ValueError(f"channels.json: {where}.downloads[].sha256 must be 64 lowercase hex digits")


def download_entry(path, mar_url):
    """A file published in the same release folder as the MAR at `mar_url`."""
    name = os.path.basename(path)
    digest = hashlib.sha256()
    with open(path, "rb") as f:
        for block in iter(lambda: f.read(1 << 20), b""):
            digest.update(block)
    return {
        "name": name,
        "url": mar_url.rsplit("/", 1)[0] + "/" + name,
        "size": os.path.getsize(path),
        "sha256": digest.hexdigest(),
    }


def validate_channels(config):
    """Raise ValueError unless `config` is a valid updates/channels.json."""
    if not isinstance(config.get("product"), str):
        raise ValueError("channels.json: product must be a string")
    channels = config.get("channels")
    if not isinstance(channels, dict) or not channels:
        raise ValueError("channels.json: channels must be a non-empty object")
    for name, channel in channels.items():
        if not re.fullmatch(r"[a-z]+", name):
            raise ValueError(f"channels.json: channel name {name!r} must be lowercase letters")
        if set(channel) - {"halt", "targets", "written_by"}:
            raise ValueError(f"channels.json: {name} has keys other than halt, targets and written_by")
        if "written_by" in channel and channel["written_by"] != "release.yml":
            raise ValueError(f"channels.json: {name}.written_by is the one workflow that writes the channel's files, "
                             "and only release.yml does that for dev")
        if not isinstance(channel.get("halt"), bool):
            raise ValueError(f"channels.json: {name}.halt must be true or false")
        targets = channel.get("targets")
        if not isinstance(targets, dict):
            raise ValueError(f"channels.json: {name}.targets must be an object")
        for target, slots in targets.items():
            if target not in TARGETS:
                raise ValueError(f"channels.json: {name}.{target} is not one of {', '.join(TARGETS)}")
            for slot in ("current", "previous"):
                release = slots.get(slot)
                if release is None:
                    continue
                for key, kind in RELEASE_KEYS.items():
                    if not isinstance(release.get(key), kind):
                        raise ValueError(f"channels.json: {name}.{target}.{slot}.{key} must be {kind.__name__}")
                for key in ("url", "detailsURL"):
                    if not release[key].startswith("https://"):
                        raise ValueError(f"channels.json: {name}.{target}.{slot}.{key} must be https")
                if "downloads" in release:
                    validate_downloads(f"{name}.{target}.{slot}", release["downloads"])
                if "partial" in release:
                    validate_partial(f"{name}.{target}.{slot}", release)
            current, previous = slots.get("current"), slots.get("previous")
            if previous and not current:
                raise ValueError(f"channels.json: {name}.{target} has a previous release but no current one")
            if previous and not is_newer(current, previous["appVersion"], previous["buildID"]):
                raise ValueError(f"channels.json: {name}.{target}.current must be newer than previous")
            # The partial on offer must fit the build the channel offered before.
            source = (current or {}).get("partial", {}).get("from")
            if source and (previous is None or source != {k: previous[k] for k in ("appVersion", "buildID")}):
                raise ValueError(f"channels.json: {name}.{target}.current.partial must be made from the previous release")


def record_release(config, channel, target, release):
    """Make `release` the target's current release; the old one becomes previous."""
    if channel not in config["channels"]:
        raise ValueError(f"channels.json has no channel {channel!r}")
    slots = config["channels"][channel]["targets"].setdefault(target, {"current": None, "previous": None})
    current = slots.get("current")
    if current is not None:
        if not is_newer(release, current["appVersion"], current["buildID"]):
            raise ValueError(
                f"{release['appVersion']} build {release['buildID']} is not newer than the current "
                f"{current['appVersion']} build {current['buildID']}; a rollback is the old code with a newer build ID"
            )
        slots["previous"] = current
    slots["current"] = release
    validate_channels(config)
    return config


def partial_name(complete_name, from_version, to_version):
    """sadim-<to>.<rest>.complete.mar -> sadim-<from>-<to>.<rest>.partial.mar"""
    prefix, suffix = f"sadim-{to_version}.", ".complete.mar"
    if not (complete_name.startswith(prefix) and complete_name.endswith(suffix)):
        raise ValueError(f"{complete_name} is not named {prefix}<locale>.<platform>{suffix}")
    rest = complete_name[len(prefix) : -len(suffix)]
    return f"sadim-{from_version}-{to_version}.{rest}.partial.mar"


def plan_partials(config, channels, target, complete_name, to):
    """The partials a new complete MAR needs: one per release the channels offer now.

    `to` is the new MAR's facts (inspect). A release offered on two channels
    (a release build is on beta and release) gets one partial for both. A
    channel with nothing on offer for the target gets none, and so does a
    release that is not older than `to`, which `write` would refuse anyway.
    A target Sadim does not ship is refused, not planned as an empty channel.
    """
    if target not in TARGETS:
        raise ValueError(f"{target} is not one of {', '.join(TARGETS)}")
    plans = {}
    for channel in channels:
        if channel not in config["channels"]:
            raise ValueError(f"channels.json has no channel {channel!r}")
        current = config["channels"][channel]["targets"].get(target, {}).get("current")
        if current is None:
            print(f"{channel} offers no {target} release yet, so it gets no partial", file=sys.stderr)
            continue
        if not is_newer(to, current["appVersion"], current["buildID"]):
            raise ValueError(f"{to['appVersion']} build {to['buildID']} is not newer than {channel}'s current release")
        plan = plans.setdefault(current["hashValue"], {
            "name": partial_name(complete_name, current["appVersion"], to["appVersion"]),
            "channels": [],
            "target": target,
            "to": complete_name,
            "from": {k: current[k] for k in ("appVersion", "buildID", "url", "size", "hashValue")},
        })
        plan["channels"].append(channel)
    names = [p["name"] for p in plans.values()]
    if len(set(names)) != len(names):
        raise ValueError(f"two different releases would make the same partial file name: {', '.join(names)}")
    return list(plans.values())


def add_partial(config, channels, target, partial, url, from_sha512):
    """Record a signed partial beside each channel's current release.

    It must be for the current release's version and made from the channel's
    previous release, the build every client one release behind runs:
    `from_sha512` is the SHA-512 of the complete MAR it was made from.
    """
    for channel in channels:
        if channel not in config["channels"]:
            raise ValueError(f"channels.json has no channel {channel!r}")
        slots = config["channels"][channel]["targets"].get(target, {})
        current, previous = slots.get("current"), slots.get("previous")
        if current is None or current["appVersion"] != partial["appVersion"]:
            raise ValueError(f"{channel}.{target}: the current release is not {partial['appVersion']}; record it with write first")
        if previous is None or previous["hashValue"] != from_sha512:
            raise ValueError(f"{channel}.{target}: the partial was not made from the previous release's complete MAR")
        current["partial"] = {
            "from": {"appVersion": previous["appVersion"], "buildID": previous["buildID"]},
            "url": url,
            "size": partial["size"],
            "hashFunction": partial["hashFunction"],
            "hashValue": partial["hashValue"],
        }
    validate_channels(config)
    return config


def sha512_file(path):
    digest = hashlib.sha512()
    with open(path, "rb") as f:
        for block in iter(lambda: f.read(1 << 20), b""):
            digest.update(block)
    return digest.hexdigest()


def set_halt(config, channel, halt):
    """Stop a channel (halt true: it offers nothing at all) or start it again."""
    if channel not in config["channels"]:
        raise ValueError(f"channels.json has no channel {channel!r}")
    config["channels"][channel]["halt"] = halt
    validate_channels(config)
    return config


def manifests(config, halted=()):
    """{file name: update.xml} for every channel and target in channels.json.

    A halted channel offers nothing, not even an older release: the switch for
    a release that must not spread further. A channel named in `halted` but not
    in channels.json gets empty files too, and so does the test channel.

    A channel with `written_by` is declared here for its stop switch but its
    files are written by that workflow (dev's are release.yml's, from the build
    itself), so this one writes nothing for it: a file written from an empty
    channels.json entry would clobber the channel it does not own. Halting it
    still writes the empty files, which is how it is stopped.
    """
    validate_channels(config)
    names = list(config["channels"])
    names += [h for h in (*halted, *ALWAYS_EMPTY) if h not in names]
    files = {}
    for name in names:
        channel = config["channels"].get(name, {"halt": True, "targets": {}})
        if channel.get("written_by") and name not in halted and name not in ALWAYS_EMPTY:
            continue
        stop = channel["halt"] or name in halted or name in ALWAYS_EMPTY
        for target in TARGETS:
            current = channel["targets"].get(target, {}).get("current")
            files[f"{name}-{target}.xml"] = update_xml(None if stop else current)
    return files


def load_channels(path):
    with open(path, encoding="utf-8") as f:
        return json.load(f)


def save_channels(path, config):
    tmp = path + ".tmp"
    with open(tmp, "w", encoding="utf-8") as f:
        json.dump(config, f, indent=2, ensure_ascii=False)
        f.write("\n")
    os.replace(tmp, path)


def manifests_main(args):
    os.makedirs(args.out, exist_ok=True)
    for name, xml in manifests(load_channels(args.channels), args.halt).items():
        with open(os.path.join(args.out, name), "w", encoding="utf-8") as f:
            f.write(xml)
        print(name)
    return 0


def main(argv=None):
    parser = argparse.ArgumentParser(description=__doc__.split("\n\n")[0])
    sub = parser.add_subparsers(dest="command", required=True)
    m = sub.add_parser("manifests")
    m.add_argument("--channels", required=True)
    m.add_argument("--out", required=True, help="folder for the <channel>-<target>.xml files")
    m.add_argument("--halt", action="append", default=[], help="channel to publish empty; repeat")
    h = sub.add_parser("halt")
    h.add_argument("--channels", required=True)
    h.add_argument("--channel", required=True)
    h.add_argument("state", choices=("on", "off"), help="on: the channel offers no update at all")
    for name in ("info", "write", "partials", "add-partial"):
        p = sub.add_parser(name)
        p.add_argument("--mar", required=True)
        p.add_argument("--channel-id", required=True, help="expected MAR channel ID, e.g. sadim-release")
    for name in ("partials", "add-partial"):
        p = sub.choices[name]
        p.add_argument("--channels", required=True)
        p.add_argument("--channel", action="append", required=True, help="channel name in channels.json; repeat for more")
        p.add_argument("--target", required=True, help="build target, e.g. WINNT_x86_64-msvc-x64")
    a = sub.choices["add-partial"]
    a.add_argument("--url", required=True, help="https address the client downloads the partial MAR from")
    source = a.add_mutually_exclusive_group(required=True)
    source.add_argument("--from-mar", help="the complete MAR the partial was made from")
    source.add_argument("--from-sha512", help="that MAR's SHA-512, as `partials` printed it")
    w = sub.choices["write"]
    w.add_argument("--url", required=True, help="https address the client downloads the MAR from")
    w.add_argument("--display-version", required=True)
    w.add_argument("--details-url", required=True, help="release notes page")
    w.add_argument("--download", action="append", default=[], help="installer or package beside the MAR; repeat")
    w.add_argument("--output", help="update.xml to write (default: standard output)")
    w.add_argument("--channels", help="updates/channels.json to record the release in")
    w.add_argument("--channel", action="append", help="channel name in channels.json, e.g. release; repeat for more")
    w.add_argument("--target", help="build target, e.g. WINNT_x86_64-msvc-x64")
    args = parser.parse_args(argv)

    try:
        if args.command == "manifests":
            return manifests_main(args)
        if args.command == "halt":
            config = load_channels(args.channels)
            save_channels(args.channels, set_halt(config, args.channel, args.state == "on"))
            return 0
        if args.command == "add-partial":
            if not args.url.startswith("https://"):
                raise ValueError("--url must be https")
            partial = inspect_partial(args.mar, args.channel_id)
            from_sha512 = sha512_file(args.from_mar) if args.from_mar else args.from_sha512
            if not re.fullmatch(r"[0-9a-f]{128}", from_sha512):
                raise ValueError("--from-sha512 must be 128 lowercase hex digits")
            config = load_channels(args.channels)
            add_partial(config, args.channel, args.target, partial, args.url, from_sha512)
            save_channels(args.channels, config)
            return 0
        facts = inspect(args.mar, args.channel_id)
        if args.command == "partials":
            config = load_channels(args.channels)
            validate_channels(config)
            for plan in plan_partials(config, args.channel, args.target, os.path.basename(args.mar), facts):
                print(json.dumps(plan))
            return 0
        if args.command == "info":
            print(json.dumps(facts, indent=2))
            return 0
        if not args.url.startswith("https://"):
            raise ValueError("--url must be https")
        if not args.details_url.startswith("https://"):
            raise ValueError("--details-url must be https")
        release = {
            "appVersion": facts["appVersion"],
            "displayVersion": args.display_version,
            "buildID": facts["buildID"],
            "detailsURL": args.details_url,
            "url": args.url,
            "size": facts["size"],
            "hashFunction": facts["hashFunction"],
            "hashValue": facts["hashValue"],
        }
        if args.download:
            release["downloads"] = [download_entry(path, args.url) for path in args.download]
        xml = update_xml(release)
        if args.output:
            with open(args.output, "w", encoding="utf-8") as f:
                f.write(xml)
        else:
            sys.stdout.write(xml)
        if args.channels:
            if not (args.channel and args.target):
                raise ValueError("--channels needs --channel and --target")
            config = load_channels(args.channels)
            for channel in args.channel:
                record_release(config, channel, args.target, dict(release))
            save_channels(args.channels, config)
    except (MarError, ValueError, KeyError, OSError) as e:
        print(f"error: {e}", file=sys.stderr)
        return 1
    return 0


if __name__ == "__main__":
    sys.exit(main())
