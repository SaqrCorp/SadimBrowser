// This Source Code Form is subject to the terms of the Mozilla Public
// License, v. 2.0. If a copy of the MPL was not distributed with this
// file, You can obtain one at http://mozilla.org/MPL/2.0/.

// Help links go to Saqr Tech's Community in the interface's language, never to Mozilla's Firefox help.
// Run: node --test features/tests/*.test.mjs

import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { helpBaseURL, HELP_PREF, SadimHelp } from "../SadimHelp.sys.mjs";

test("Arabic interfaces get the Arabic Community, every other language the English one", () => {
  assert.equal(helpBaseURL("ar"), "https://community.saqrcorp.tech/ar/?topic=");
  assert.equal(helpBaseURL("ar-SA"), "https://community.saqrcorp.tech/ar/?topic=");
  for (const locale of ["en-US", "fr", "arn", "", undefined]) {
    assert.equal(helpBaseURL(locale), "https://community.saqrcorp.tech/en/?topic=", String(locale));
  }
});

test("a topic appended by Firefox stays a valid Community address", () => {
  const url = new URL(helpBaseURL("en-US") + "preferences");
  assert.equal(url.pathname, "/en/");
  assert.equal(url.searchParams.get("topic"), "preferences");
});

test("the default is set on the default branch and follows a language change", () => {
  const set = new Map();
  let observer;
  let locale = "ar";
  globalThis.Services = {
    prefs: { getDefaultBranch: () => ({ setStringPref: (k, v) => set.set(k, v) }) },
    obs: { addObserver: (fn, topic) => topic === "intl:app-locales-changed" && (observer = fn) },
    locale: { get appLocaleAsBCP47() { return locale; } },
  };
  SadimHelp.init();
  assert.equal(set.get(HELP_PREF), "https://community.saqrcorp.tech/ar/?topic=");
  locale = "en-US";
  observer();
  assert.equal(set.get(HELP_PREF), "https://community.saqrcorp.tech/en/?topic=");
});

test("settings/prefs.js sends help to Community, not Mozilla", () => {
  const prefs = readFileSync(new URL("../../settings/prefs.js", import.meta.url), "utf8");
  assert.match(prefs, /pref\("app\.support\.baseURL", "https:\/\/community\.saqrcorp\.tech\/en\/\?topic="\);/);
});

test("Settings, About's feedback link is a support page, so it goes to Community too", () => {
  const patch = readFileSync(new URL("../../patches/0040-about-dialog-links.patch", import.meta.url), "utf8");
  assert.match(patch, /^-\s+href: "https:\/\/connect\.mozilla\.org\/",$/m);
  assert.match(patch, /^\+\s+supportPage: "feedback",$/m);
});
