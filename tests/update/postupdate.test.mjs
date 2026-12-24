/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/. */

// The update log once after each update of Sadim (components/sadimupdate), with no browser.
// Run: node --test tests/update/*.test.mjs

import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import {
  CHANNELS,
  OVERRIDE,
  WHATS_NEW_ENABLED,
  isAfterUpdate,
  postUpdatePage,
} from "../../components/sadimupdate/SadimPostUpdateRules.sys.mjs";

const repo = new URL("../../", import.meta.url);

// Firefox's version order (xpcom/base/nsVersionComparator.cpp) for the forms Sadim's versions take: 153.9.0.1,
// 153.9.0.1b2, 153.9.0.1a1. scripts/sadim-version.py ports the whole comparator; the browser uses Services.vc.
function part(text = "0") {
  const [, a, b, c] = /^(\d*)([a-z]*)(\d*)/.exec(text);
  return [Number(a || 0), b || null, Number(c || 0)];
}

function compare(x, y) {
  const px = x.split(".");
  const py = y.split(".");
  for (let i = 0; i < Math.max(px.length, py.length); i++) {
    const [a1, b1, c1] = part(px[i]);
    const [a2, b2, c2] = part(py[i]);
    if (a1 !== a2) {
      return a1 < a2 ? -1 : 1;
    }
    if (b1 !== b2) {
      // Any letters come before none: 153.9.0.1b2 is older than 153.9.0.1.
      if (b1 === null) {
        return 1;
      }
      if (b2 === null) {
        return -1;
      }
      return b1 < b2 ? -1 : 1;
    }
    if (c1 !== c2) {
      return c1 < c2 ? -1 : 1;
    }
  }
  return 0;
}

const URL_PREF = "https://sadim.saqrcorp.tech/update-log/?lang=ar&to=153.9.0.1b4&from=%OLD_VERSION%";

function page(overrides) {
  return postUpdatePage({
    override: OVERRIDE.NEW_BUILD_ID,
    firefoxPage: "",
    channel: "beta",
    version: "153.9.0.1b4",
    lastVersion: "153.9.0.1b3",
    url: URL_PREF,
    compare,
    format: u => u,
    ...overrides,
  });
}

test("the version order the rules rely on", () => {
  const order = ["153.9.0.1a0", "153.9.0.1a1", "153.9.0.1b1", "153.9.0.1b2", "153.9.0.1b10", "153.9.0.1", "153.9.0.2b1", "153.10.0.1"];
  for (let i = 1; i < order.length; i++) {
    assert.equal(compare(order[i - 1], order[i]), -1, `${order[i - 1]} < ${order[i]}`);
    assert.equal(compare(order[i], order[i - 1]), 1);
  }
  assert.equal(compare("153.9.0.1", "153.9.0.1"), 0);
});

test("a beta update within one Firefox ESR opens the update log once, from the old version", () => {
  // Firefox sees only a new build ID: Gecko's version stays 153.9.0.
  assert.equal(page({}), "https://sadim.saqrcorp.tech/update-log/?lang=ar&to=153.9.0.1b4&from=153.9.0.1b3");
  // A client that skipped releases names the version it came from.
  assert.equal(page({ lastVersion: "153.9.0.1b1" }), URL_PREF.replace("%OLD_VERSION%", "153.9.0.1b1"));
});

test("a new Firefox ESR goes through the same rule, and Sadim's page replaces Firefox's", () => {
  const firefoxPage = "https://sadim.saqrcorp.tech/update-log/?lang=en&to=153.10.0.1&from=153.9.0";
  assert.equal(
    page({
      override: OVERRIDE.NEW_MSTONE,
      firefoxPage,
      channel: "release",
      version: "153.10.0.1",
      lastVersion: "153.9.0.3",
      url: "https://sadim.saqrcorp.tech/update-log/?lang=en&to=153.10.0.1&from=%OLD_VERSION%",
    }),
    "https://sadim.saqrcorp.tech/update-log/?lang=en&to=153.10.0.1&from=153.9.0.3"
  );
  // Never two pages: where Sadim opens nothing, Firefox's choice does not open either.
  assert.equal(page({ override: OVERRIDE.NEW_MSTONE, firefoxPage, channel: "dev" }), "");
});

test("the beta that moves on to the release opens the release's log", () => {
  assert.equal(
    page({ channel: "beta", version: "153.9.0.1", lastVersion: "153.9.0.1b4", url: "https://x.example/%OLD_VERSION%" }),
    "https://x.example/153.9.0.1b4"
  );
});

test("nothing opens when the version did not go up", () => {
  // A rebuild of the same version (a new build ID only).
  assert.equal(page({ lastVersion: "153.9.0.1b4" }), "");
  // A downgrade.
  assert.equal(page({ lastVersion: "153.9.0.1b5" }), "");
  // No record of an earlier version (compatibility.ini missing).
  assert.equal(page({ lastVersion: null }), "");
  assert.equal(page({ lastVersion: "" }), "");
});

test("only beta and release users see it", () => {
  assert.deepEqual([...CHANNELS], ["beta", "release"]);
  for (const channel of ["dev", "test", "default", ""]) {
    assert.equal(page({ channel }), "", channel);
  }
  assert.notEqual(page({ channel: "release", version: "153.9.0.2", lastVersion: "153.9.0.1" }), "");
});

test("an emptied or missing pref opens nothing, as the OverridePostUpdatePage policy asks", () => {
  assert.equal(page({ url: "" }), "");
  // Nor does about:blank, Firefox's own way of saying no page.
  assert.equal(page({ url: "about:blank" }), "");
  // A policy's own page opens as it is.
  assert.equal(page({ url: "https://intranet.example/sadim" }), "https://intranet.example/sadim");
});

test("a new profile and an ordinary start keep Firefox's page", () => {
  assert.equal(page({ override: OVERRIDE.NEW_PROFILE, firefoxPage: "about:welcome" }), "about:welcome");
  assert.equal(page({ override: OVERRIDE.NONE, firefoxPage: "" }), "");
  assert.equal(isAfterUpdate(OVERRIDE.NEW_PROFILE), false);
  assert.equal(isAfterUpdate(OVERRIDE.NEW_MSTONE), true);
  assert.equal(isAfterUpdate(OVERRIDE.NEW_BUILD_ID), true);
});

test("every %OLD_VERSION% is filled, encoded", () => {
  assert.equal(
    page({ url: "https://x.example/?a=%OLD_VERSION%&b=%OLD_VERSION%", lastVersion: "153.9.0.1b3 x" }),
    "https://x.example/?a=153.9.0.1b3%20x&b=153.9.0.1b3%20x"
  );
});

test("Firefox's formatter runs last, only for a page that opens, and never sees %OLD_VERSION%", () => {
  // URLFormatter.sys.mjs logs an error for a key it does not know, and patches/0032 asks on every start.
  const seen = [];
  const format = u => {
    seen.push(u);
    return u.replace("%LOCALE%", "ar");
  };
  assert.equal(
    page({ url: "https://x.example/?lang=%LOCALE%&from=%OLD_VERSION%", format }),
    "https://x.example/?lang=ar&from=153.9.0.1b3"
  );
  assert.deepEqual(seen, ["https://x.example/?lang=%LOCALE%&from=153.9.0.1b3"]);
  seen.length = 0;
  page({ override: OVERRIDE.NONE, format });
  page({ override: OVERRIDE.NEW_PROFILE, firefoxPage: "about:welcome", format });
  page({ channel: "dev", format });
  page({ lastVersion: "153.9.0.1b4", format });
  assert.deepEqual(seen, []);
});

test("settings/prefs.js points the update log at Sadim's site", () => {
  const prefs = readFileSync(new URL("settings/prefs.js", repo), "utf8");
  const match = prefs.match(/^pref\("startup\.homepage_override_url", "([^"]*)"\);$/m);
  assert.ok(match, "startup.homepage_override_url is set");
  // Through the list's address, which site/assets/route.js sends to the version's page, or to the list while the
  // site has no page for it yet: /update-log/<version>/ would be a 404 until the site deploys after the release.
  assert.equal(match[1], "https://sadim.saqrcorp.tech/update-log/?lang=%LOCALE%&to=%VERSION%&from=%OLD_VERSION%");
  // The menu badge shows as soon as an update is ready.
  assert.match(prefs, /^pref\("app\.update\.badgeWaitTime", 0\);$/m);
});

test("the person's switch turns the update log off, and Firefox's page does not open in its place", () => {
  // Zen ships the same switch for its own post-update notice (prefs/zen/updates.yaml, zen.updates.show-update-notification).
  assert.equal(WHATS_NEW_ENABLED, "sadim.updates.whatsnew.enabled");
  assert.equal(page({ enabled: false }), "");
  assert.equal(page({ enabled: false, channel: "release" }), "");
  assert.equal(page({ enabled: false, override: OVERRIDE.NEW_MSTONE }), "");
  // A start that is not after an update is untouched by the switch.
  assert.equal(page({ enabled: false, override: OVERRIDE.NONE, firefoxPage: "about:newtab" }), "about:newtab");
  // On unless turned off: a call that does not pass it opens the log.
  assert.notEqual(page({}), "");
  // A user pref, not a default: settings/prefs.js naming it would fail scripts/check-prefs.py, which refuses a name
  // Firefox never reads there.
  const prefs = readFileSync(new URL("settings/prefs.js", repo), "utf8");
  assert.doesNotMatch(prefs, /whatsnew/);
});

test("patches/0032 asks SadimPostUpdate after Firefox has chosen its page", () => {
  const patch = readFileSync(new URL("patches/0032-sadim-update-log-after-update.patch", repo), "utf8");
  assert.match(patch, /^\+DIRS \+= \["sadimupdate"\]$/m);
  assert.match(patch, /^\+ {4}"moz-src:\/\/\/browser\/components\/sadimupdate\/SadimPostUpdate\.sys\.mjs",$/m);
  const call = patch.indexOf("lazy.SadimPostUpdate.firstWindowPage(override, overridePage, willRestoreSession)");
  assert.ok(call > patch.indexOf(" } catch (ex) {}"), "after Firefox's own choice");
  assert.ok(call < patch.indexOf('if (overridePage == "about:blank")'), "before Firefox reads overridePage again");
});

test("the session Firefox will restore reaches the module and changes what it answers", () => {
  // The call shape is not the argument arriving: a patch that passes a
  // different name, or a module that stops reading its third parameter, keeps
  // the shape and loses the session. Both halves are asserted here, and the
  // third one is behavioural - restoreSession is the firefoxRestoreSession the
  // caller passed whenever it is true, before any other reason to restore.
  const source = readFileSync(new URL("components/sadimupdate/SadimPostUpdate.sys.mjs", repo), "utf8");
  assert.match(
    source,
    /firstWindowPage\(override, firefoxPage, firefoxRestoreSession\)/,
    "the module no longer takes the session as its third parameter"
  );
  assert.match(
    source,
    /const restoreSession =\s*firefoxRestoreSession \|\|/,
    "the module takes the session and then does not use it"
  );
  // willRestoreSession is Firefox's own variable in getFirstWindowArgs: the
  // patch's context has it, so the name it passes is the one in scope.
  const patch = readFileSync(new URL("patches/0032-sadim-update-log-after-update.patch", repo), "utf8");
  assert.match(patch, /\bwillRestoreSession\b/);
  assert.match(patch, /SadimPostUpdate\.sys\.mjs/);
});
