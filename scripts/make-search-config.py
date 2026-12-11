#!/usr/bin/env python3
# This Source Code Form is subject to the terms of the Mozilla Public
# License, v. 2.0. If a copy of the MPL was not distributed with this
# file, You can obtain one at http://mozilla.org/MPL/2.0/.
"""Write Sadim's search engine configuration into a Firefox source tree.

Firefox reads its search engines from three Remote Settings collections:
search-config-v2 (the engines and which is the default), its overrides, and
search-config-icons. patches/0043-nour-search-config.patch renames all three
to sadim-*. No collection by those names exists on Mozilla's server, so they
never sync and Firefox only reads the copies bundled in the build, which this
script writes:

  services/settings/dumps/main/sadim-search-config-v2.json
      Mozilla's records, plus Sadim's engines from search/nour.json, with
      Nour as the default and first in the list, and DuckDuckGo second: the
      default for interface languages Nour does not serve (Nour answers in
      English and Arabic only) and the first one-off button elsewhere.
      DuckDuckGo loses Mozilla's partner code ("t"), which would credit
      Mozilla for Sadim's searches.
  services/settings/dumps/main/sadim-search-config-overrides-v2.json
      Mozilla's, unchanged.
  services/settings/dumps/main/sadim-search-config-icons.json and
  services/settings/dumps/main/sadim-search-config-icons/<id>[.meta.json]
      Mozilla's icons, plus Nour's.

and lists them in services/settings/dumps/main/moz.build. Mozilla's engines
stay in the list, so the user can still pick another one in Settings.

Usage: make-search-config.py <firefox-source>
"""

import hashlib
import json
import shutil
import sys
import uuid
from pathlib import Path

REPO = Path(__file__).resolve().parent.parent
SEARCH = REPO / "search"
# Fixed ids, so two runs write the same files.
NAMESPACE = uuid.UUID("6f1d3c2e-5a4b-4c8d-9e7f-0a1b2c3d4e5f")


def fail(message):
    print(f"error: {message}", file=sys.stderr)
    sys.exit(1)


def load(path):
    with open(path, encoding="utf-8") as f:
        return json.load(f)


def write(path, data):
    with open(path, "w", encoding="utf-8") as f:
        json.dump(data, f, ensure_ascii=False, indent=2)
        f.write("\n")


def only(records, record_type):
    found = [r for r in records if r.get("recordType") == record_type]
    if len(found) != 1:
        fail(f"search-config-v2.json has {len(found)} {record_type} records, expected 1")
    return found[0]


def drop_partner_code(engine):
    """Remove an engine's partner codes and the URL parameters that carry them."""
    for part in [engine.get("base", {}), *engine.get("variants", [])]:
        part.pop("partnerCode", None)
        for sub in part.get("subVariants", []):
            sub.pop("partnerCode", None)
        for url in part.get("urls", {}).values():
            url["params"] = [p for p in url.get("params", []) if "{partnerCode}" not in str(p.get("value", ""))]
            if not url["params"]:
                del url["params"]
    for part in [engine.get("base", {}), *engine.get("variants", [])]:
        if "{partnerCode}" in json.dumps(part):
            fail(f"{engine['identifier']} still carries a partner code")


def main():
    if len(sys.argv) != 2:
        fail("usage: make-search-config.py <firefox-source>")
    dumps = Path(sys.argv[1]) / "services/settings/dumps/main"
    sadim = load(SEARCH / "nour.json")

    # Engines and defaults.
    config = load(dumps / "search-config-v2.json")
    timestamp = config["timestamp"]
    records = config["data"]
    known = {r.get("identifier") for r in records}
    for engine in sadim["engines"]:
        if engine["identifier"] in known:
            fail(f"Firefox already has a search engine {engine['identifier']}")
        records.append(
            {
                **engine,
                "id": str(uuid.uuid5(NAMESPACE, "engine:" + engine["identifier"])),
                "last_modified": timestamp,
                "recordType": "engine",
                "schema": timestamp,
            }
        )
    for record in records:
        if record.get("identifier") in sadim.get("withoutPartnerCodes", []):
            drop_partner_code(record)
    defaults = only(records, "defaultEngines")
    defaults["globalDefault"] = sadim["globalDefault"]
    # Mozilla's specific defaults pick other engines for some regions and
    # partner builds; Sadim's replace them all.
    defaults["specificDefaults"] = sadim["specificDefaults"]
    only(records, "engineOrders")["orders"].append(sadim["order"])
    write(dumps / "sadim-search-config-v2.json", {"data": records, "timestamp": timestamp})

    shutil.copyfile(
        dumps / "search-config-overrides-v2.json",
        dumps / "sadim-search-config-overrides-v2.json",
    )

    # Icons: Mozilla's attachments under the new collection name, plus Sadim's.
    icons = load(dumps / "search-config-icons.json")
    icon_dir = dumps / "sadim-search-config-icons"
    if icon_dir.exists():
        fail(f"{icon_dir} exists; run this on a fresh source tree")
    shutil.copytree(dumps / "search-config-icons", icon_dir)
    for icon in sadim["icons"]:
        body = (SEARCH / icon["file"]).read_bytes()
        record_id = str(uuid.uuid5(NAMESPACE, "icon:" + icon["file"]))
        record = {
            "attachment": {
                "filename": icon["file"],
                "hash": hashlib.sha256(body).hexdigest(),
                "location": f"sadim/search-config-icons/{record_id}",
                "mimetype": icon["mimetype"],
                "size": len(body),
            },
            "engineIdentifiers": icon["engineIdentifiers"],
            "id": record_id,
            "imageSize": icon["imageSize"],
            "last_modified": icons["timestamp"],
            "schema": icons["timestamp"],
        }
        icons["data"].append(record)
        (icon_dir / record_id).write_bytes(body)
        write(icon_dir / f"{record_id}.meta.json", record)
    write(dumps / "sadim-search-config-icons.json", icons)

    # Package the new files. The glob in gen_last_modified.py picks up the
    # json files for last_modified.json by itself.
    files = sorted(p.name for p in icon_dir.iterdir())
    lines = [
        "",
        "# Sadim's search configuration, written by SadimBrowser's",
        "# scripts/make-search-config.py and read by patches/0043.",
        'if CONFIG["MOZ_BUILD_APP"] == "browser":',
        "    FINAL_TARGET_FILES.defaults.settings.main += [",
        '        "sadim-search-config-icons.json",',
        '        "sadim-search-config-overrides-v2.json",',
        '        "sadim-search-config-v2.json",',
        "    ]",
        '    FINAL_TARGET_FILES.defaults.settings.main["sadim-search-config-icons"] += [',
        *[f'        "sadim-search-config-icons/{name}",' for name in files],
        "    ]",
        "",
    ]
    with open(dumps / "moz.build", "a", encoding="utf-8") as f:
        f.write("\n".join(lines))

    engines = ", ".join(e["identifier"] for e in sadim["engines"])
    print(f"  {engines}; default {sadim['globalDefault']}; {len(records)} records, {len(icons['data'])} icons")


if __name__ == "__main__":
    main()
