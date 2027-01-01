/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/. */

// The three places that ask Tor's control port on a timer, and the indicator's
// circuit list, run in a browser window, which these tests do not have. What is
// checked here is the shape that keeps them safe (audit S-T2, S-T3, S-A1): one
// request at a time, a rejection that is caught and logged instead of left
// unhandled, and one redraw of the circuit list per refresh.

import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs/promises";
import path from "node:path";

const root = path.resolve(import.meta.dirname, "../../..");
const read = file => fs.readFile(path.join(root, file), "utf8");

test("the Tor status pollers take one request at a time and catch a rejection", async () => {
  const sources = {
    "about:sadim-tor": await read("components/tor/content/aboutSadimTor.mjs"),
    Settings: await read("components/tor/modules/TorPreferences.sys.mjs"),
  };
  for (const [name, source] of Object.entries(sources)) {
    assert.match(source, /if \(\w+\) \{\n\s+return;\n\s+\}/, `${name}: no guard against a second request`);
    assert.match(source, /catch \(e\) \{\n\s+console\.error\("Sadim Tor:", e\);\n\s+\}/, `${name}: a rejection is not caught`);
    // The flag is lowered in finally, so a failed request does not stop the poll.
    assert.match(source, /finally \{\n\s+\w+ = false;\n\s+\}/, `${name}: the flag is not lowered in finally`);
  }
});

test("the Tor status pollers stay quiet while their page is hidden", async () => {
  const about = await read("components/tor/content/aboutSadimTor.mjs");
  assert.match(about, /if \(document\.hidden\) \{\n\s+clearInterval\(timer\);/, "about:sadim-tor keeps polling a hidden tab");
  assert.match(about, /document\.addEventListener\("visibilitychange", watch\);/, "about:sadim-tor does not resume when shown");
  const settings = await read("components/tor/modules/TorPreferences.sys.mjs");
  assert.match(settings, /if \(window\.document\.hidden\) \{\n\s+return;\n\s+\}/, "Settings keeps polling a hidden window");
});

test("the indicator's panel redraws once per refresh, so two refreshes cannot double the rows", async () => {
  const indicator = await read("components/tor/modules/TorIndicator.sys.mjs");
  assert.match(indicator, /let token = \(this\._fillToken = \(this\._fillToken \?\? 0\) \+ 1\);/, "no refresh token");
  assert.match(indicator, /if \(token !== this\._fillToken\) \{\n\s+return;\n\s+\}/, "a stale fill keeps drawing");
  assert.match(indicator, /this\._fill\(win\)\.catch\(e => console\.error\("Sadim Tor:", e\)\)/, "update() leaves a failed fill unhandled");
  // Emptied after the await too, not only before it.
  const afterAwait = indicator.slice(indicator.indexOf("let circuit = await TorProcess.circuitForSite"));
  assert.match(afterAwait, /list\.replaceChildren\(\);/, "the list is not emptied after the wait");
});
