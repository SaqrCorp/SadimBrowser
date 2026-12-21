# Update tests

Tests for Sadim's updater, its signing, its version numbers, its update files, and the two pages a start opens by
itself (the first run's welcome and the update log after an update). The procedure they protect is
`docs/RELEASING-UPDATES.md`; section 8 there says which run where.

| File | What it does |
| --- | --- |
| `test_make_update_xml.py` | `scripts/make-update-xml.py`: reads a MAR, writes update.xml, moves `current` to `previous`, refuses downgrades and bad `channels.json`, and writes every channel's update file, empty when halted. `PartialUpdateTest`: plans the partials, records one with `add-partial` only when it was made from the previous release, and offers it before the complete MAR |
| `test_versions.py` | `scripts/sadim-version.py`: each channel's version and tag, the next beta number, a release tag that exists, and Firefox's version order |
| `test_sign_mar.py` | `scripts/sign-mar.sh`: signs and verifies with a throwaway key; refuses no key, a wrong key, a key under 4096 bits, a tampered or unsigned MAR and the placeholder certificates |
| `updatetools.py` | Shared helpers: a small fake package, MARs, a stand-in partial MAR (`make_partial_mar`), throwaway keys and certificates, `respin`, `replace_certs` |
| `respin.py` | Copies a MAR with a newer build ID (unsigned), the N+1 for an update test. The ID changes in `application.ini`, `platform.ini` and the binaries that compile it in |
| `serve.mjs` | A stand-in for the GitHub releases on 127.0.0.1: the update files and MARs from one folder; `--delay-ms` holds each check |
| `apply_update.py` | A real N to N+1 update over Marionette: checks, downloads, stages, restarts, and checks the new build ID and the same profile. With `--partial` the update file offers that partial first, and the test fails if the complete MAR is downloaded; with `--fallback` too, one file the partial patches is changed first, and the complete MAR must take over |
| `firstrun.test.mjs` | The first run's welcome (`components/sadimupdate`): that a profile's first start opens `startup.homepage_welcome_url`, that the flag it writes keeps every later start of that profile off it, and that `patches/0032` lets Sadim answer the page and the session together. `node --test tests/update/firstrun.test.mjs` |
| `postupdate.test.mjs` | The update log after an update (`components/sadimupdate`): which start opens it, on which channel, the address and its `%OLD_VERSION%`, the pref and `patches/0032`'s hook. `node --test tests/update/postupdate.test.mjs` |

Run the unit tests (Python 3.12 and the pinned packages):

```sh
python3 -m venv .venv && .venv/bin/pip install -r scripts/requirements-updates.txt
.venv/bin/python -m unittest discover -s tests/update -p 'test_*.py'
```

Run an update by hand on Linux, from a build's `sadim-*.tar.xz` and its complete MAR:

```sh
python3 tests/update/respin.py sadim.complete.mar next.mar 20991231000000
# sign next.mar with a throwaway key from updatetools.make_test_keys, then:
python3 tests/update/apply_update.py --install sadim-copy/ --mar next.mar \
    --channel test --target Linux_x86_64-gcc3 --replace-certs KEY_DIR
```

`--install` is changed in place, so pass a copy. `apply_update.py` points the copy at a local `serve.mjs` with the
`AppUpdateURL` policy in `distribution/policies.json`, the only way to move the compiled update URL without a
rebuild. Throwaway keys live in temporary folders only; never commit one.

A partial by hand: make it with `scripts/make-partial-mar.sh make` from N's complete MAR to N+1's, and pass it with
`--partial`. `--replace-certs` changes the copy's updater, which the partial also patches, so make the partial from
a complete MAR of N whose `updater` carries the same throwaway certificate; otherwise the updater refuses the partial
(`LoadSourceFile: destination file crc ... does not match`), the complete MAR takes over and `--partial` fails.
`release.yml` signs with the real key and needs no swap.
