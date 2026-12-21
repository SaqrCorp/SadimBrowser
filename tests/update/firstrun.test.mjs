/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/. */

// The first run's welcome, once per profile (components/sadimupdate/SadimFirstRunRules.sys.mjs), with no browser.
// Run: node --test tests/update/firstrun.test.mjs

import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { OVERRIDE, isFirstRun } from "../../components/sadimupdate/SadimPostUpdateRules.sys.mjs";
import { WELCOME_FLAG, firstRunPage } from "../../components/sadimupdate/SadimFirstRunRules.sys.mjs";

const repo = new URL("../../", import.meta.url);
const WELCOME = "about:welcome";
const NEW_TAB = "about:newtab";

function start(overrides) {
  const written = [];
  const formatted = [];
  const answer = firstRunPage({
    firstRun: true,
    firefoxPage: NEW_TAB,
    url: WELCOME,
    shown: false,
    format: u => {
      formatted.push(u);
      return u;
    },
    markShown: () => written.push(WELCOME_FLAG),
    ...overrides,
  });
  return { ...answer, written, formatted };
}

test("a profile's first start opens the welcome and records that it did", () => {
  // The builds of 20-21 December opened a new profile on a new tab (N1): the welcome opens because Sadim answers,
  // not because Firefox's own first-run path happened to land on it.
  const first = start({});
  assert.deepEqual(first, { page: WELCOME, welcome: true, written: [WELCOME_FLAG], formatted: [WELCOME] });
});

test("the next start of that profile opens nothing of Sadim's", () => {
  const second = start({ shown: true });
  assert.deepEqual(second, { page: NEW_TAB, welcome: false, written: [], formatted: [] });
});

test("the flag is written once, by the start that opens the welcome", () => {
  assert.equal(WELCOME_FLAG, "sadim.firstrun.welcomeShown");
  // Every start after the first asks the same question and writes nothing.
  for (const firefoxPage of [NEW_TAB, "", "about:blank", "https://example.com/"]) {
    const later = start({ shown: true, firefoxPage });
    assert.equal(later.written.length, 0, firefoxPage);
    assert.equal(later.page, firefoxPage);
  }
});

test("a start that is not a first run is left entirely to Firefox", () => {
  for (const override of [OVERRIDE.NONE, OVERRIDE.NEW_MSTONE, OVERRIDE.NEW_BUILD_ID]) {
    assert.equal(isFirstRun(override), false, String(override));
    const other = start({ firstRun: isFirstRun(override) });
    assert.deepEqual(other, { page: NEW_TAB, welcome: false, written: [], formatted: [] });
  }
  assert.equal(isFirstRun(OVERRIDE.NEW_PROFILE), true);
});

test("an emptied welcome address opens nothing and records nothing", () => {
  // The OverridePostUpdatePage policy, or about:config by hand: Firefox's own page stays, and the flag stays unset so
  // the answer is still read on a first run rather than remembered as shown.
  for (const url of ["", "about:blank"]) {
    const empty = start({ url });
    assert.deepEqual(empty, { page: NEW_TAB, welcome: false, written: [], formatted: [] }, url);
  }
});

test("Firefox's formatter runs only for a page that opens", () => {
  assert.deepEqual(start({ shown: true }).formatted, []);
  assert.deepEqual(start({ url: "" }).formatted, []);
  // The welcome address may carry %LOCALE%, which Firefox fills.
  const formatted = start({ url: "about:welcome?lang=%LOCALE%", format: u => u.replace("%LOCALE%", "ar") });
  assert.equal(formatted.page, "about:welcome?lang=ar");
  assert.equal(formatted.welcome, true);
});

test("settings/prefs.js asks for the welcome and leaves about:welcome on", () => {
  const prefs = readFileSync(new URL("settings/prefs.js", repo), "utf8");
  assert.match(prefs, /^pref\("startup\.homepage_welcome_url", "about:welcome"\);$/m);
  assert.match(prefs, /^pref\("startup\.homepage_welcome_url\.additional", ""\);$/m);
  assert.match(prefs, /^pref\("browser\.aboutwelcome\.enabled", true\);$/m);
  // The flag is written at the first start, never declared: a pref() line in settings/prefs.js names a pref Firefox
  // never reads, which scripts/check-prefs.py refuses.
  assert.doesNotMatch(prefs, /^pref\("sadim\.firstrun\.welcomeShown"/m);
  // And the start page is still the user's last session, which is why the welcome needs Sadim's own answer.
  assert.match(prefs, /^pref\("browser\.startup\.page", 3\);$/m);
});

test("patches/0032 lets Sadim answer the page and the session together", () => {
  const patch = readFileSync(new URL("patches/0032-sadim-update-log-after-update.patch", repo), "utf8");
  // The hook sees Firefox's own answer to both questions, and both of Sadim's answers stand: the session is not
  // restored beside the welcome on a profile that has none.
  assert.match(
    patch,
    /^\+ {6}let sadim = lazy\.SadimPostUpdate\.firstWindowPage\(override, overridePage, willRestoreSession\);$/m
  );
  assert.match(patch, /^\+ {6}willRestoreSession = sadim\.restoreSession;$/m);
  const call = patch.indexOf("lazy.SadimPostUpdate.firstWindowPage(");
  assert.ok(call > patch.indexOf(" } catch (ex) {}"), "after Firefox's own choice");
  assert.ok(call < patch.indexOf('if (overridePage == "about:blank")'), "before Firefox reads overridePage again");
});
