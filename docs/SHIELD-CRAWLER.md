# SShield crawler

Finds dangerous sites without a ready-made list: discovers new look-alike sites, renders each in a locked-down headless
Chromium, judges what it sees, and writes the sites two separate runs agree on. The design, the sources and the limits
are in `SaqrCorp/SShield-Extended's docs/DETECTION.md`. Read its section 1 before relying on a result.

Node 24 and one package (`playwright-core`, pinned). It signs and uploads nothing.

```sh
cd crawler
npm ci --ignore-scripts
npx playwright-core install chromium

node src/cli.mjs analyze https://example.org/          # one address: verdict and evidence
node src/cli.mjs run --out out --limit 20 --ct --feeds # one batch, state kept in out/state.json
node src/cli.mjs publish --out out                     # rebuild the files from the state

npm test                                               # unit tests, and the browser tests if Chromium is installed
```

`run` writes into `--out`: `crawler-dangerous.txt` (bare hosts, the format of a `dangerous` source in
`sources.json`), `crawler-evidence.json`, `crawler-notices.json`, `emergency-entries.json`, `results.jsonl` and
`state.json`. Keep `state.json` between runs: a host is listed only after a second, separate run confirms it.

The GitHub workflow `shield-crawl.yml` runs one batch by hand and keeps the state in an artifact. It has no schedule on
purpose (`SaqrCorp/SShield-Extended's docs/DETECTION.md` section 10.2).

The same code also runs on its own as a Cloudflare Worker, with no machine to keep: `crawler-worker/` (its README
has the one-time setup). It shares these files, not copies: `runner.mjs` is the visit the Worker's browser runs, and
`lifecycle.mjs` is the two-check list rule both use. Files that the Worker's browser script is joined from, and the
lifecycle the Worker imports, use no Node-only API (`domain.mjs`, `guard.mjs`, `capture.mjs`, `interact.mjs`,
`collector.mjs`, `signals.mjs`, `verdict.mjs`, `runner.mjs`, `config.mjs`, `lifecycle.mjs`); keep it so. `SaqrCorp/SShield-Extended's docs/DETECTION.md` section 10.4 says what the Worker
does and cannot do.

| Folder | What |
| --- | --- |
| `src/` | the crawler: discovery (`ct.mjs`, `feeds.mjs`, `reports.mjs`), the visit (`browser.mjs`, `collector.mjs`), the signals and the verdict (`signals.mjs`, `verdict.mjs`), the list lifecycle (`lifecycle.mjs`, and `store.mjs` for the state file), the Worker's visit (`runner.mjs`), the files it writes (`publish.mjs`) |
| `data/` | the brands, the allowlist, the miner words and the feeds; all of them are plain JSON a person can review |
| `test/` | Node's test runner; the browser tests serve every address from a fixture and touch no network |
