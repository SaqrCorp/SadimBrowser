// This Source Code Form is subject to the terms of the Mozilla Public
// License, v. 2.0. If a copy of the MPL was not distributed with this
// file, You can obtain one at http://mozilla.org/MPL/2.0/.

// A local stand-in for the `updates` and build releases on GitHub, for update
// tests and screenshots: every file in one folder on 127.0.0.1, the update
// files (<channel>-<BUILD_TARGET>.xml) as text/xml and the MARs as bytes.
// Like GitHub, it ignores the query (?force=1) and answers 404 for anything
// else.
//
// Usage: node tests/update/serve.mjs <folder> [--delay-ms N]
// Prints "listening <port>" and one "request <path>?<query>" line per request.
// --delay-ms holds every update check that long (the About dialog's
// "Checking for updates" state, for screenshots).
import { createReadStream, statSync } from "node:fs";
import { createServer } from "node:http";
import { basename, join } from "node:path";

const [folder, ...rest] = process.argv.slice(2);
if (!folder) {
  console.error("usage: node tests/update/serve.mjs <folder> [--delay-ms N]");
  process.exit(2);
}
const delayAt = rest.indexOf("--delay-ms");
const delayMs = delayAt >= 0 ? Number(rest[delayAt + 1]) : 0;

const server = createServer(async (req, res) => {
  console.log(`request ${req.url}`);
  const url = new URL(req.url, "http://127.0.0.1");
  const name = basename(decodeURIComponent(url.pathname));
  const isXml = name.endsWith(".xml");
  if (isXml && delayMs) await new Promise((r) => setTimeout(r, delayMs));
  // Read on every request, so a test can change the offer between checks.
  let size;
  try {
    size = statSync(join(folder, name)).size;
  } catch {
    res.writeHead(404).end();
    return;
  }
  res.writeHead(200, {
    "content-type": isXml ? "text/xml; charset=utf-8" : "application/octet-stream",
    "content-length": size,
    "cache-control": "no-cache",
  });
  createReadStream(join(folder, name)).pipe(res);
});

server.listen(0, "127.0.0.1", () => {
  console.log(`listening ${server.address().port}`);
});
