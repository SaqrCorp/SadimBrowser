<!-- The crawler's pinned dependency and lead sources, moved out of docs/DEPENDENCIES.md on 30 December 2026 when
     that document left the public repository. tests/shield/crawler.test.mjs reads it: changing the pin in
     shield/crawler/package.json fails the test until this record is updated with it. -->

| Package or source | What is pinned | Where it is used | Why | Licence |
| --- | --- | --- | --- | --- |
| playwright-core | 1.65.2 (`shield/crawler/package.json`, locked); Chromium revision 1255 from `npx playwright-core install chromium` | `shield/crawler/`, `site/tests/overlap.mjs` | Drives the headless Chromium the SShield crawler renders pages with, and the one the website's line-overlap check measures text in; the crawler's only package, never shipped in the browser | Apache-2.0 |
| actions/upload-artifact | v7.0.2, pinned by commit (`.github/workflows/shield-crawl.yml`) | the SShield crawl | Keeps a crawl's lists, evidence and state for the next run; CI only | MIT |
| Phishing.Database | `phishing-domains-ACTIVE.txt` and `phishing-domains-NEW-today.txt` from github.com/Phishing-Database/Phishing.Database, read at run time (`shield/crawler/data/feeds.json`) | the SShield crawler and its feed job (`.github/workflows/shield-crawler-feed.yml`) | A lead source only: new hosts are rendered and judged by the crawler, never listed because the feed says so | MIT |
| Certificate Transparency logs | the logs in Google's `log_list.json`, read over RFC 6962 at run time; crt.sh as a backup query | the SShield crawler and its feed job | Newly issued certificates are how new look-alike sites are found; no package, public services | public logs (no licence); crt.sh terms apply |
