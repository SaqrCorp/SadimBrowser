/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/. */

// A site's state has three values, not two: block (the lists decide, nothing
// recorded), allow (an exception: nothing is filtered there) and noop (the
// exception is refused: the lists decide, on purpose). The shape is uBlock
// Origin's dynamic filtering (block 1, allow 2, noop 3); the store is ours -
// the permission the engine reads on every request, so there is one copy and
// not two (components/sadimshield/SadimShield.sys.mjs).

import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";

const read = path => readFileSync(new URL(`../../${path}`, import.meta.url), "utf8");
const shield = read("components/sadimshield/SadimShield.sys.mjs");
const panel = read("components/sadimshield/content/panel.js");
const engine = read("components/sadimshield/SadimShield.cpp");

test("the three states are the permission's three capabilities, and block stores nothing", () => {
  const table = /export const SITE_STATES = Object\.freeze\(\{([\s\S]*?)\}\)/.exec(shield)?.[1];
  assert.ok(table, "SShield names its site states in one table");
  assert.match(table, /block: Ci\.nsIPermissionManager\.UNKNOWN_ACTION/);
  assert.match(table, /allow: Ci\.nsIPermissionManager\.DENY_ACTION/);
  assert.match(table, /noop: Ci\.nsIPermissionManager\.ALLOW_ACTION/);
  // Reading back is the inverse, and a state the table does not name is block.
  assert.match(shield, /\[Ci\.nsIPermissionManager\.DENY_ACTION, "allow"\]/);
  assert.match(shield, /\[Ci\.nsIPermissionManager\.ALLOW_ACTION, "noop"\]/);
  assert.match(shield, /STATE_OF_CAPABILITY\.get\(perm\?\.capability\) \?\? "block"/);
  // block is the only state that removes the entry rather than writing one.
  const setter = /setSiteState\(principal, state, \{ until = 0 \} = \{\}\) \{([\s\S]*?)\n  \}/.exec(shield)?.[1];
  assert.ok(setter, "there is one writer");
  assert.match(setter, /if \(state == "block"\) \{\s*Services\.perms\.removeFromPrincipal\(site, SITE_PERMISSION\);\s*return;/);
  assert.match(setter, /Services\.perms\.addFromPrincipal\(site, SITE_PERMISSION, capability, \.\.\.expiry\)/);
});

test("off means an exception, so only allow turns the shield off for a site", () => {
  const state = /siteState\(principal\) \{([\s\S]*?)\n  \}/.exec(shield)?.[1];
  assert.ok(state, "there is one reader");
  assert.match(state, /if \(state != "allow"\) \{\s*return \{ state, off: false, until: 0 \};/);
  assert.match(state, /return \{ state, off: true, until: timed \? perm\.expireTime : 0 \}/);
  // The engine's own check is unchanged: only DENY turns it off for the site.
  assert.match(engine, /SitePermission\(aTopURI, aAttrs, kSitePermission\) ==\s*\n\s*nsIPermissionManager::DENY_ACTION/);
  assert.doesNotMatch(engine, /ALLOW_ACTION[\s\S]{0,80}kSitePermission/);
});

test("a site that was toggled before this change keeps its state: the store did not move", () => {
  // Nothing migrates, because nothing moved: an entry written as DENY (a site
  // turned off, or paused for an hour) is read as `allow` with its expiry
  // untouched, and a site with no entry is `block`. No pref holds a site state,
  // so no reader or writer can disagree with the engine about one.
  assert.doesNotMatch(shield, /sadim\.shield\.sites/);
  assert.doesNotMatch(shield, /PREFS\.sites/);
  assert.match(shield, /const perm = Services\.perms\.getPermissionObject\(site, SITE_PERMISSION, true\)/);
  // The timed pause is the same entry with an end time, not a fourth state.
  assert.match(shield, /pauseSite\(principal, \{ always = false \} = \{\}\) \{\s*this\.setSiteState\(principal, "allow", \{ until: always \? 0 : Date\.now\(\) \+ PAUSE_MS \}\);/);
  assert.match(shield, /resumeSite\(principal\) \{\s*this\.setSiteState\(principal, "block"\);/);
});

test("a per-site decision never touches the shield's own switch", () => {
  // The bug this replaces: a site turned off was one boolean that could be read
  // as the shield being off everywhere. Nothing on a per-site path writes the
  // global pref, and the only writer of a site's state is setSiteState.
  const writers = shield.match(/Services\.prefs\.setBoolPref\(PREFS\.enabled[\s\S]{0,40}/g) ?? [];
  assert.equal(writers.length, 0, "no per-site path writes sadim.shield.enabled");
  assert.doesNotMatch(panel, /setBoolPref\(/);
  // The panel reads a site's state and writes it through the one method.
  assert.match(panel, /this\.shield\.siteState\(browser\.contentPrincipal\)/);
  assert.match(panel, /this\.shield\.setSiteState\(browser\.contentPrincipal, "noop"\)/);
  // And the panel's own "is it blocking here" answer still asks the site's state.
  assert.match(panel, /!this\.shield\.siteState\(browser\.contentPrincipal\)\.off/);
});

test("the panel can set each of the three states", () => {
  // block: the switch, back on.
  assert.match(panel, /this\.shield\.resumeSite\(principal\)/);
  // allow: the switch off, and "keep it off on this site".
  assert.match(panel, /this\.shield\.pauseSite\(principal\)/);
  assert.match(panel, /this\.shield\.pauseSite\(browser\.contentPrincipal, \{ always: true \}\)/);
  // noop: the row that refuses the exception, shown only where there is one.
  assert.match(panel, /sadim-shield-filter-anyway/);
  assert.match(panel, /filterAnyway\.hidden = state != "allow"/);
  assert.match(panel, /if \(state == "noop"\) \{/);
  for (const locale of ["en-US", "ar"]) {
    const ftl = read(`components/sadimshield/locales/${locale}/shield.ftl`);
    assert.match(ftl, /^sadim-shield-filter-anyway =$/m, locale);
    assert.match(ftl, /^sadim-shield-filtered-here =/m, locale);
  }
});

test("a noop site is still noop after a restart and after a profile copy", () => {
  // The state is one row in the profile's permission store, which Firefox
  // carries across a restart and copies with the profile. Nothing here caches
  // it in memory, writes it to a pref of ours, or keeps it in the shield's own
  // data folder, so there is nothing that a restart or a copied profile leaves
  // behind, and nothing that can quietly fall back to `block`.
  assert.match(shield, /const perm = Services\.perms\.getPermissionObject\(site, SITE_PERMISSION, true\);/);
  assert.doesNotMatch(shield, /this\.#sites\b|this\.#siteStates\b|#stateCache\b/, "no cache between the store and the answer");
  assert.doesNotMatch(shield, /sadim\.shield\.sites|PREFS\.sites/);
  // A profile copy keeps the row only if the permission type keeps its name:
  // a rename would orphan every stored state, silently, and every site would
  // read `block` again. The engine's literal and ours are the same string.
  assert.match(shield, /export const SITE_PERMISSION = "sadim-shield";/);
  assert.match(engine, /static constexpr nsLiteralCString kSitePermission = "sadim-shield"_ns;/);
  // And exactly one place removes the row, so nothing clears it by accident.
  assert.equal(shield.match(/removeFromPrincipal\(site, SITE_PERMISSION\)/g).length, 1);
});

test("Settings' exceptions count counts allow and not noop", () => {
  const settings = read("components/sadimshield/content/settings.mjs");
  // The count and the dialog both read the table, so a state that changes its
  // capability takes the count with it instead of being counted twice.
  assert.match(settings, /\.filter\(p => p\.capability == SITE_STATES\.allow\)\.length/);
  assert.match(settings, /capabilityFilter: SITE_STATES\.allow,/);
  assert.doesNotMatch(settings, /capability == Ci\.nsIPermissionManager\.DENY_ACTION/);
  assert.doesNotMatch(settings, /capabilityFilter: Ci\.nsIPermissionManager\.DENY_ACTION/);
  // Which is what makes the two counts different: allow is DENY, noop is ALLOW.
  assert.match(shield, /allow: Ci\.nsIPermissionManager\.DENY_ACTION/);
  assert.match(shield, /noop: Ci\.nsIPermissionManager\.ALLOW_ACTION/);
});
