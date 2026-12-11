#!/usr/bin/env python3
# This Source Code Form is subject to the terms of the Mozilla Public
# License, v. 2.0. If a copy of the MPL was not distributed with this
# file, You can obtain one at http://mozilla.org/MPL/2.0/.
"""Copy a complete MAR with a newer build ID, unsigned: the N+1 of an update
test when there is no earlier release to update from. The ID changes in
application.ini, platform.ini and the binaries that compile it in.

    python3 tests/update/respin.py <in.mar> <out.mar> <build-id> [<old-id> ...]

Extra old IDs are replaced too, for a package whose application.ini and
binaries disagree (builds before MOZ_BUILD_DATE was set in CI).
"""

import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
from updatetools import mux, respin  # noqa: E402

if __name__ == "__main__":
    if len(sys.argv) < 4 or not all(a.isdigit() and len(a) == 14 for a in sys.argv[3:]):
        sys.exit("usage: respin.py <in.mar> <out.mar> <14-digit build ID> [<old 14-digit ID> ...]")
    src, dst, build_id, *also = sys.argv[1:]
    old = mux.app_info(mux.read_mar(src))["buildID"]
    if int(build_id) <= int(old):
        sys.exit(f"build ID {build_id} is not newer than {old}")
    _, changed = respin(src, dst, build_id, also)
    print(f"{dst}: build {old} -> {build_id} in {', '.join(changed)}; unsigned")
