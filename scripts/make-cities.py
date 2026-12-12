#!/usr/bin/env python3
# This Source Code Form is subject to the terms of the Mozilla Public
# License, v. 2.0. If a copy of the MPL was not distributed with this
# file, You can obtain one at http://mozilla.org/MPL/2.0/.
"""Write homepage/lib/cities.json, the list the home page's city picker searches
for weather and prayer times, so choosing a city sends nothing over the network.

From GeoNames (CC BY 4.0, https://www.geonames.org/): every capital and every
place of at least 100,000 people in cities15000.txt, with its English and Arabic
names from alternateNamesV2.txt, its country, coordinates (four decimals) and
time zone. Each row is [id, english, arabic, country, lat, lon, tz, population].
An Arabic name is GeoNames' preferred «ar» name, else its first «ar» name that
is neither colloquial nor historic; with none, the row's Arabic is "" and the
page shows the English name.

Usage: scripts/make-cities.py <dir with cities15000.txt and alternateNamesV2.txt>
Get them from https://download.geonames.org/export/dump/ (cities15000.zip,
alternateNamesV2.zip) and record the download date in docs/DEPENDENCIES.md.
"""
import csv
import json
import sys
from pathlib import Path

REPO = Path(__file__).resolve().parent.parent
MIN_POPULATION = 100_000

csv.field_size_limit(sys.maxsize)


def main():
    src = Path(sys.argv[1])
    cities = {}
    with open(src / "cities15000.txt", encoding="utf-8") as f:
        for row in csv.reader(f, delimiter="\t", quoting=csv.QUOTE_NONE):
            gid, name, _ascii, _alt, lat, lon, _fclass, fcode, cc = row[:9]
            population, tz = int(row[14] or 0), row[17]
            if population >= MIN_POPULATION or fcode == "PPLC":
                cities[gid] = {"name": name, "cc": cc, "lat": float(lat), "lon": float(lon), "tz": tz, "pop": population}
    names = {"en": {}, "ar": {}}
    with open(src / "alternateNamesV2.txt", encoding="utf-8") as f:
        for row in csv.reader(f, delimiter="\t", quoting=csv.QUOTE_NONE):
            gid, lang, text = row[1], row[2], row[3]
            if gid not in cities or lang not in names:
                continue
            preferred, colloquial, historic = row[4] == "1", row[6] == "1", row[7] == "1"
            if colloquial or historic:
                continue
            have = names[lang].get(gid)
            if have is None or (preferred and not have[1]):
                names[lang][gid] = (text, preferred)
    rows = []
    for gid, c in cities.items():
        english = names["en"].get(gid, (c["name"], False))[0]
        arabic = names["ar"].get(gid, ("", False))[0]
        rows.append([int(gid), english, arabic, c["cc"], round(c["lat"], 4), round(c["lon"], 4), c["tz"], c["pop"]])
    rows.sort(key=lambda r: -r[7])
    out = REPO / "homepage" / "lib" / "cities.json"
    out.write_text(
        "[\n" + ",\n".join(json.dumps(r, ensure_ascii=False, separators=(",", ":")) for r in rows) + "\n]\n",
        encoding="utf-8",
    )
    with_ar = sum(1 for r in rows if r[2])
    print(f"{out.relative_to(REPO)}: {len(rows)} cities, {with_ar} with an Arabic name")


if __name__ == "__main__":
    main()
