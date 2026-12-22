/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/. */

// SShield's strings, preferences and wiring, read from the repository.
// Run: node --test tests/shield/*.test.mjs

import assert from "node:assert/strict";
import { test } from "node:test";
import { existsSync, readFileSync, readdirSync } from "node:fs";

const read = path => readFileSync(new URL(`../../${path}`, import.meta.url), "utf8");
const exists = path => existsSync(new URL(`../../${path}`, import.meta.url));

function ftlIds(text) {
  return [...text.matchAll(/^(-?[a-z][a-z0-9-]*)\s*=/gm)].map(m => m[1]);
}

function messageIds(text) {
  return ftlIds(text).filter(id => !id.startsWith("-"));
}

function variables(text) {
  return [...new Set([...text.matchAll(/\{ *\$([a-zA-Z]+)/g)].map(m => m[1]))].sort();
}

test("every string exists in English and Arabic, and Arabic is Arabic", () => {
  const en = read("components/sadimshield/locales/en-US/shield.ftl");
  const ar = read("components/sadimshield/locales/ar/shield.ftl");
  assert.deepEqual(ftlIds(ar), ftlIds(en));
  // Messages, and one term: the feature's name.
  assert.deepEqual(ftlIds(en).filter(id => id.startsWith("-")), ["-sshield-brand"]);
  assert.ok(messageIds(en).every(id => id.startsWith("sadim-shield-")));
  assert.deepEqual(variables(ar), variables(en));
  for (const id of messageIds(ar)) {
    const block = ar.split(new RegExp(`^${id}\\s*=`, "m"))[1].split(/^\S/m)[0];
    // A bare number is formatted by locale, and the name alone is the Latin
    // name, so neither has Arabic words.
    if (!["{ $count }", "{ -sshield-brand }"].includes(block.trim())) {
      assert.match(block, /[\u0600-\u06FF]/, `${id} has Arabic text`);
    }
  }
  for (const attr of [".label", ".description", ".tooltiptext", ".title", ".message"]) {
    assert.equal(ar.split(attr).length, en.split(attr).length, attr);
  }
  // Sadim's words: «تبويب» for a tab, «التتبع» for tracking, «المتتبعات» for
  // trackers and «يحظر» for block (owner, 2026-12-15). The name is the Latin
  // SShield in every language, isolated in Arabic, never translated (owner, 2026-12-11).
  assert.match(en, /^-sshield-brand = SShield$/m);
  assert.match(ar, /^-sshield-brand = \{ "\\u2068" \}SShield\{ "\\u2069" \}$/m);
  for (const text of [en, ar]) {
    assert.doesNotMatch(text.replace(/^#.*$/gm, ""), /(?<![A-Za-z-])Shield\b|الدرع|الحماية|درع/);
  }
  assert.doesNotMatch(ar, /لسان|ألسن/);
  assert.doesNotMatch(ar, /تعقب|تعقّب|الملاحقة/);
  const bare = ar.replace(/[\u064B-\u065F\u0670]/g, "");
  assert.doesNotMatch(bare, /أدوات التتبع|أداة تتبع|حجب|محجوب|تحجب/);
  assert.match(ar, /^sadim-shield-category-trackers = المتتبعات$/m);
  assert.match(ar, /^sadim-shield-header = \{ -sshield-brand \}$/m);
});

test("every string is used, and every string the code asks for exists", () => {
  const ids = messageIds(read("components/sadimshield/locales/en-US/shield.ftl"));
  const code = [
    "components/sadimshield/content/panel.js",
    "components/sadimshield/content/settings.mjs",
    "components/sadimshield/SadimShield.sys.mjs",
    // The look-alike bar's words are set where the bar is built.
    "components/sadimshield/SadimShieldLoginParent.sys.mjs",
    // The exceptions dialog's entry is in the patch to permissions.js.
    "patches/0160-sadim-shield.patch",
    // The dangerous-site page's words are set by the patch to BlockedSiteChild.
    "patches/0163-sadim-dangerous-page.patch",
    // The Clear browsing data dialog's item is in the patch to sanitize_v2.xhtml.
    "patches/0168-sadim-shield-sanitize.patch",
  ]
    .map(read)
    .join("\n");
  for (const id of ids) {
    // The panel builds the category ids from the category names.
    const built = id.startsWith("sadim-shield-category-") && code.includes("sadim-shield-category-${c}");
    assert.ok(built || code.includes(`"${id}"`), `${id} is used`);
  }
  const asked = [
    ...code.matchAll(/(?:data-l10n-id=\\?"|l10nId: "|setAttributes\([^,]+, "|"l10n-id": "|_note\(")(sadim-shield-[a-z0-9-]+)/g),
  ]
    .map(m => m[1])
    .filter(id => !id.endsWith("-"));
  assert.ok(asked.length > 10);
  for (const id of asked) {
    assert.ok(ids.includes(id), `${id} exists`);
  }
});

function prefs() {
  const values = {};
  for (const m of read("settings/prefs.js").matchAll(/^pref\("([^"]+)",\s*(.+?)(?:,\s*(?:locked|sticky))?\);/gm)) {
    values[m[1]] = JSON.parse(m[2]);
  }
  return values;
}

test("SShield is on at Standard and talks only to Sadim's server", () => {
  const p = prefs();
  assert.equal(p["sadim.shield.enabled"], true);
  assert.equal(p["sadim.shield.level"], "standard");
  assert.equal(p["sadim.shield.server"], "https://sadim-shield.sqr.workers.dev/");
  assert.equal(p["sadim.shield.testKey"], false, "the TEST key is for test profiles only");
  assert.ok(p["sadim.shield.checkHours"] >= 1);
  assert.ok(p["sadim.shield.emergencyMinutes"] >= 15);
});

test("the module's preference names match prefs.js", () => {
  const module = read("components/sadimshield/SadimShield.sys.mjs");
  const p = prefs();
  for (const m of module.matchAll(/"(sadim\.shield\.[A-Za-z.]+)"/g)) {
    // The bucket is chosen per profile, not shipped.
    if (m[1] != "sadim.shield.bucket") {
      assert.ok(m[1] in p, m[1]);
    }
  }
});

test("every pinned key is an Ed25519 public key, and never the TEST key", () => {
  const rules = read("components/sadimshield/SadimShieldRules.sys.mjs");
  // scripts/setup-release.sh pinned the production key on 2026-12-12
  // (docs/SHIELD.md 6.2).
  const m = /^export const PINNED_KEYS = Object\.freeze\(\[(.*)\]\);$/m.exec(rules);
  assert.ok(m, "PINNED_KEYS is one line");
  const keys = m[1] ? JSON.parse(`[${m[1]}]`) : [];
  const test = /TEST_PUBLIC_KEY = "([^"]+)"/.exec(rules)[1];
  for (const key of keys) {
    assert.equal(Buffer.from(key, "base64").length, 32, key);
    assert.notEqual(key, test);
  }
});

test("the look-alike warning is on, local, and registered apart from the lists", () => {
  assert.equal(prefs()["sadim.shield.lookalike"], true);
  const shield = read("components/sadimshield/SadimShield.sys.mjs");
  // Its actor does not wait for a bundle, and covers top-level pages only.
  assert.match(shield, /registerWindowActor\(LOGIN_ACTOR, \{[\s\S]*?allFrames: false/);
  assert.match(shield, /#applyLookalike\(\) \{\s*if \(prefs\(\)\.enabled && Services\.prefs\.getBoolPref\(PREFS\.lookalike, true\)\)/);
  assert.match(read("components/sadimshield/content/settings.mjs"), /id: "sadimShieldLookalike", l10nId: "sadim-shield-lookalike"/);
  // No request of its own: the files that do the check never fetch.
  for (const file of ["SadimShieldLoginChild", "SadimShieldLoginParent", "SadimShieldLookalike"]) {
    assert.doesNotMatch(read(`components/sadimshield/${file}.sys.mjs`), /fetch\(|XMLHttpRequest|sendBeacon|Telemetry|ChromeUtils\.import.*Http/, file);
  }
  // The child sends a bare message: the parent reads the address itself.
  assert.match(read("components/sadimshield/SadimShieldLoginChild.sys.mjs"), /sendAsyncMessage\("Lookalike"\)/);
  // ESR 153 has no Element.ownerGlobal (it is documentGlobal): reading it gave
  // undefined and the bar never showed (feature audit, 2026-12-12).
  const parent = read("components/sadimshield/SadimShieldLoginParent.sys.mjs");
  assert.doesNotMatch(parent, /\.ownerGlobal\b/);
  assert.match(parent, /browser\?\.documentGlobal/);
  // "is not a Absher address": no article before a brand name in English.
  const en = read("components/sadimshield/locales/en-US/shield.ftl");
  assert.doesNotMatch(en, /sadim-shield-lookalike-bar = [^\n]*\ban? \{ \$brand \}/);
});

test("no Sadim chrome module reads Element.ownerGlobal, which ESR 153 removed", () => {
  const files = [];
  const walk = dir => {
    for (const entry of readdirSync(new URL(`../../${dir}`, import.meta.url), { withFileTypes: true })) {
      const path = `${dir}/${entry.name}`;
      if (entry.isDirectory() && entry.name != "tests" && entry.name != "rust") {
        walk(path);
      } else if (/\.(sys\.)?mjs$|\.js$/.test(entry.name)) {
        files.push(path);
      }
    }
  };
  for (const dir of ["components", "features", "tabs", "privacy", "vpn", "arcimport", "international", "homepage", "extensions", "sponsored"]) {
    walk(dir);
  }
  const offenders = files.filter(path => /\.ownerGlobal\b/.test(read(path)));
  assert.deepEqual(offenders, []);
});

test("only a test-channel build accepts the TEST key", () => {
  // Its private half is public (docs/SECURITY.md R8.2), so the preference
  // alone must not turn it on in a dev, beta or release build: only the test
  // update channel (pull request and hand builds, mozconfigs/common) may.
  const shield = read("components/sadimshield/SadimShield.sys.mjs");
  assert.match(
    shield,
    /testKey:\s*AppConstants\.MOZ_UPDATE_CHANNEL == "test" &&\s*Services\.prefs\.getBoolPref\(PREFS\.testKey, false\)/
  );
  assert.doesNotMatch(shield, /MOZ_UPDATE_CHANNEL != "release"/);
  assert.match(read("mozconfigs/common"), /SADIM_UPDATE_CHANNEL:-test/);
  assert.doesNotMatch(read("components/sadimshield/SadimShieldBundle.sys.mjs"), /getBoolPref|sadim\.shield\.testKey/);
});

test("the site panel no longer sends people to an add-on store", () => {
  const panel = read("privacy/chrome/sitePanel.js");
  assert.doesNotMatch(panel, /addons\.mozilla\.org|ADDON_URL|sadim-site-adblock/);
  for (const locale of ["en-US", "ar"]) {
    assert.doesNotMatch(read(`privacy/locales/${locale}/privacy.ftl`), /sadim-privacy-adblock/, locale);
  }
});

test("public strings name no other browser or blocker", () => {
  for (const file of [
    "components/sadimshield/locales/en-US/shield.ftl",
    "components/sadimshield/locales/ar/shield.ftl",
  ]) {
    // The licence header names Mozilla; the strings must not.
    const strings = read(file).replace(/^#.*$/gm, "");
    assert.doesNotMatch(strings, /uBlock|AdGuard|Brave|Chrome|Firefox|Mozilla|Ghostery/i, file);
  }
  const sources = JSON.parse(read("shield/sources.json")).lists;
  for (const s of sources) {
    assert.doesNotMatch(s.title, /uBlock|uBO/i, s.id);
  }
});

test("no em or en dashes in what SShield adds", () => {
  const files = [];
  const walk = dir => {
    for (const entry of readdirSync(new URL(`../../${dir}/`, import.meta.url), { withFileTypes: true })) {
      const path = `${dir}/${entry.name}`;
      if (entry.isDirectory()) {
        if (entry.name != "target" && entry.name != "node_modules") {
          walk(path);
        }
      } else if (!/\.lock$/.test(entry.name)) {
        files.push(path);
      }
    }
  };
  walk("components/sadimshield");
  walk("shield");
  walk("tests/shield");
  for (const extra of [
    "docs/SHIELD.md",
    "patches/0160-sadim-shield.patch",
    "patches/0163-sadim-dangerous-page.patch",
    "scripts/check-protection.mjs",
    ".github/ISSUE_TEMPLATE/dangerous-site-mistake.yml",
  ]) {
    if (exists(extra)) {
      files.push(extra);
    }
  }
  for (const file of files) {
    assert.doesNotMatch(read(file), /[\u2013\u2014]/, file);
  }
});

test("the component is wired into the build", () => {
  const build = read("components/sadimshield/moz.build");
  for (const file of readdirSync(new URL("../../components/sadimshield/", import.meta.url))) {
    if (file.endsWith(".sys.mjs")) {
      assert.ok(build.includes(`"${file}"`), file);
    }
  }
  const jar = read("components/sadimshield/jar.mn");
  for (const file of readdirSync(new URL("../../components/sadimshield/content/", import.meta.url))) {
    assert.ok(jar.includes(`content/${file}`), file);
  }
  const manifest = read("components/sadimshield/sadimshield.manifest");
  assert.match(manifest, /browser-before-ui-startup/);
  assert.match(manifest, /browser-quit-application-granted/);
});

test("the browser's SShield defaults are SShield-Extended's server.json", () => {
  const server = JSON.parse(read("shield/server.json"));
  const prefs = read("settings/prefs.js");
  const pref = name => {
    const m = new RegExp(`^pref\\("${name.replace(/\./g, "\\.")}", (.+)\\);$`, "m").exec(prefs);
    assert.ok(m, `${name} is set in settings/prefs.js`);
    return JSON.parse(m[1]);
  };
  assert.equal(pref("sadim.shield.server"), server.server);
  assert.equal(pref("sadim.shield.checkHours"), server.checkHours);
  assert.equal(pref("sadim.shield.emergencyMinutes"), server.emergencyMinutes);
  // SShield-Extended's reportURL names the crawler it deploys on its own
  // account; builds keep the report page on launch/hosts.json's shieldReport
  // host until the cutover in SShield-Extended's docs/SHIELD.md section 11.1.
  const hosts = JSON.parse(read("launch/hosts.json")).hosts;
  assert.equal(pref("sadim.shield.dangerous.reportURL"), `https://${hosts.shieldReport}/report?site=`);
  assert.equal(new URL(server.reportURL).pathname, "/report");
});

test("the SShield copy is pinned to a full SShield-Extended commit", () => {
  const pin = JSON.parse(read("shield/upstream.json"));
  assert.equal(pin.repository, "SaqrCorp/SShield-Extended");
  assert.match(pin.commit, /^[0-9a-f]{40}$/);
});

test("a tab's counts go when the tab closes, and private ones with the private session", () => {
  // docs/AUDIT-STABILITY-2026-12.md S-S1: the per-tab records held the hosts
  // of every page since start, private windows' included.
  const shield = read("components/sadimshield/SadimShield.sys.mjs");
  for (const topic of ["browsing-context-discarded", "last-pb-context-exited"]) {
    assert.match(shield, new RegExp(`addObserver\\(this, "${topic}"\\)`));
    assert.match(shield, new RegExp(`case "${topic}":`));
  }
  assert.match(shield, /data != "replace" && !subject\.parent/);
  assert.match(shield, /this\.#tabs\.delete\(subject\.browserId\)/);
  assert.match(shield, /record\.private = !!top\.usePrivateBrowsing/);
});

test("the shield panel: one question, its counts in the reader's digits, no contradicting count", () => {
  const panel = read("components/sadimshield/content/panel.js");
  const css = read("components/sadimshield/content/panel.css");
  // The shield has its own panel, and the site panel keeps the connection, the cookies and the site's settings
  // (owner, 2026-12-21, his item 6). The area is built into the shield panel, not into Firefox's trust panel.
  assert.doesNotMatch(panel, /_fromButton|sadim-shield-button/);
  assert.match(panel, /PANEL_ID: "sadim-shield-popup",/);
  assert.match(panel, /popupSet\.append\(/);
  assert.match(panel, /<panel id="sadim-shield-popup"/);
  // Opened through PanelMultiView, not with panel.openPopup: the panel's content is a <panelview>, and a panelview
  // that is not [visible] is collapsed (panelUI-shared.css), so a direct openPopup reached state=open at 2x2 px and
  // painted nothing while the content was correct (measured, build 153.9.0.1a0, 2026-12-22).
  assert.match(panel, /PanelMultiView\.openPopup\(panel, anchor,/);
  assert.doesNotMatch(panel, /^\s*panel\.openPopup\(/m);
  // The site panel's own opening sets both attributes: the headline's, and the one that hides Firefox's tracker
  // count while SShield is counting (measured, build 153.9.0.1a0, 2026-12-22).
  assert.match(panel, /popup\?\.toggleAttribute\("sadim-shield-on", this\._blocking\(browser\)\)/);
  // Nothing of Firefox's is moved: it refreshes its own rows when its own panel opens, and cannot be asked to do it
  // in ours, so its tracking protection row and tracker count stay where Firefox put them.
  assert.doesNotMatch(panel, /anchor\.before\(/);
  // The owner's item of 2026-12-22 puts SShield's count where Firefox's tracker count was, so the panel does read
  // Firefox's blocker section, to put one row in it. That superseded the 2026-12-21 rule this line used to state
  // (nothing in panel.js may name the section); what still holds is that Firefox's own rows are not moved, which the
  // assertions above and the section's own CSS rule below check.
  assert.match(panel, /this\._el\("trustpanel-blocker-section"\)/);
  assert.doesNotMatch(panel, /section\.append\(anchor\);/);
  assert.match(panel, /let applies = this\._applies\(browser\);/);
  // Firefox's headline ("Sadim is protecting you") still goes from the site panel, which says nothing about protection
  assert.match(panel, /toggleAttribute\("sadim-shield-area", applies\)/);
  assert.match(css, /#trustpanel-popup\[sadim-shield-area\] #trustpanel-graphic-section \{[^}]*> \.trustpanel-card-main \{\s*display: none;/);
  // What Brave keeps behind "Advanced options": the counts, the hosts, the fingerprinting switch
  assert.match(panel, /sadim-shield-advanced-box/);
  assert.match(panel, /_toggleAdvanced\(\)/);
  assert.match(css, /#sadim-shield-advanced-box\[hidden\] \{\s*display: none;/);
  // Tracking protection is a quiet row: not a heading
  assert.match(css, /> #trustpanel-etp-label \{\s*font-weight: normal;/);
  // One status line: the total, in the reader's digits, or nothing blocked
  // One figure, one source: the status line, the shield button and the site panel's row all read _blockedTotal(record),
  // so the three surfaces cannot drift apart (measured, build 153.9.0.1a0, 2026-12-22: the site panel said 0 while
  // the button said 2).
  assert.match(panel, /this\._note\("sadim-shield-blocked", \{ count: digits\.format\(this\._blockedTotal\(record\)\) \}\)/);
  assert.match(panel, /_blockedTotal\(record\) \{/);
  assert.match(panel, /this\._note\("sadim-shield-nothing"\)/);
  // Counts in Arabic-Indic digits in an Arabic interface (patches/0132), not Fluent's Western ones
  assert.match(panel, /new Intl\.NumberFormat\(Services\.locale\.regionalPrefsLocales\)/);
  assert.match(panel, /"sadim-shield-count", \{ count: digits\.format\(n\) \}/);
  // The "This site" part's permission count too: $count picks the plural, $shown is in the reader's digits
  assert.match(read("privacy/chrome/sitePanel.js"), /"sadim-privacy-permissions", \{ count, shown \}/);
  for (const lang of ["en-US", "ar"]) {
    assert.doesNotMatch(read(`privacy/locales/${lang}/privacy.ftl`), /\{ \$count \} /);
  }
  // While SShield counts, Firefox's own "trackers blocked" count goes and SShield's row takes its place in the same
  // row, from the record the shield button reads (measured, build 153.9.0.1a0, 2026-12-22: 0 there, 2 on the button).
  assert.match(panel, /toggleAttribute\("sadim-shield-on", this\._blocking\(browser\)\)/);
  assert.match(
    css,
    /#trustpanel-popup\[sadim-shield-on\] #trustpanel-blocker-section > :not\(#sadim-shield-blocker-count\) \{\s*display: none;/
  );
  assert.match(panel, /_fillSiteCount\(browser\)/);
  assert.match(panel, /document\.l10n\.setAttributes\(row, "sadim-shield-blocked", \{ count: digits\.format\(total\) \}\)/);
  assert.match(panel, /document\.l10n\.setAttributes\(row, "sadim-shield-nothing"\)/);
  assert.match(css, /#sadim-shield-blocker-count\[hidden\] \{\s*display: none;/);
  for (const lang of ["en-US", "ar"]) {
    assert.match(read(`components/sadimshield/locales/${lang}/shield.ftl`), /^sadim-shield-blocked = .*\{ \$count \}$/m);
  }
});

test("the shield panel's quiet lines are readable on the room's island", () => {
  // The panel is the room's island (tokens.css paints every arrow panel with the island and --sadim-on-room), and the
  // island has its own muted tone. --text-color-deemphasized is the page's tone, 1.75:1 there in the light half: that
  // is what the toggle's description, the hosts and the wordmark painted, beside 10.43:1 for the panel's body text
  // (measured, build 153.9.0.1a0, 2026-12-22).
  const css = read("components/sadimshield/content/panel.css");
  const tokens = read("theme/toolkit/themes/shared/sadim/tokens.css");
  assert.match(css, /:root:not\(\[lwtheme\]\) #sadim-shield-popup \{\s*--text-color-deemphasized: var\(--sadim-on-room-muted\);/);
  // The count line is the panel's answer: the room's own text tone, as the site panel's count row paints it.
  assert.match(css, /:root:not\(\[lwtheme\]\) #sadim-shield-note \{\s*color: var\(--sadim-on-room\);/);
  const pair = name => [...tokens.match(new RegExp(`--${name}: light-dark\\([^)]*\\)`))[0].matchAll(/#[0-9a-f]{6}/g)].map(m => m[0]);
  const lum = hex => [1, 3, 5].map(at => parseInt(hex.slice(at, at + 2), 16) / 255)
    .map(c => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4))
    .reduce((sum, c, i) => sum + c * [0.2126, 0.7152, 0.0722][i], 0);
  const ratio = (a, b) => { const [hi, lo] = [lum(a), lum(b)].sort((x, y) => y - x); return (hi + 0.05) / (lo + 0.05); };
  // Both halves are drawn for the room and the window may resolve either: 5.65:1 and 5.36:1 for the muted tone,
  // 10.43:1 and 11.16:1 for the panel's own.
  const ground = pair("sadim-room-island-ground");
  pair("sadim-on-room-muted").forEach((ink, i) => assert.ok(ratio(ink, ground[i]) >= 4.5, `${ink} on ${ground[i]}: ${ratio(ink, ground[i]).toFixed(2)}:1`));
  pair("sadim-on-room").forEach((ink, i) => assert.ok(ratio(ink, ground[i]) >= 7, `${ink} on ${ground[i]}: ${ratio(ink, ground[i]).toFixed(2)}:1`));
});

test("cleaned addresses are counted apart from what was blocked", () => {
  const shield = read("components/sadimshield/SadimShield.sys.mjs");
  const panel = read("components/sadimshield/content/panel.js");
  assert.match(shield, /cleaned: 0,/);
  assert.match(shield, /if \(note\.action == "rewrite"\) \{\s*record\.cleaned\+\+;/);
  // The page's own cleaned address counts on the page it opens, not the one being left
  assert.match(shield, /const nextPage = isPage && note\.action == "rewrite" && !record\?\.next;/);
  // The status line's total stays what was blocked, the number on the button
  assert.match(panel, /"sadim-shield-cleaned", \{ count: digits\.format\(record\.cleaned\) \}/);
  assert.doesNotMatch(panel, /total \+ record\.other \+ record\.cleaned/);
});

test("hidden elements: picked from the context menu, kept per site, private ones only in memory", () => {
  const shield = read("components/sadimshield/SadimShield.sys.mjs");
  const store = read("components/sadimshield/SadimShieldStore.sys.mjs");
  const parent = read("components/sadimshield/SadimShieldParent.sys.mjs");
  const child = read("components/sadimshield/SadimShieldChild.sys.mjs");
  const panel = read("components/sadimshield/content/panel.js");
  // The context menu item runs after Firefox makes gContextMenu, on the top page only
  assert.match(panel, /window\.addEventListener\("load", \(\) => this\._addHideItem\(\), \{ once: true \}\)/);
  assert.match(panel, /this\._el\("inspect-separator"\)/);
  assert.match(panel, /context\.inFrame \|\|/);
  assert.match(panel, /\.getActor\("SadimShield"\)\s*\.pick\(targetIdentifier\)/);
  // The child resolves the target and never hides the page's root or body
  assert.match(child, /lazy\.ContentDOMReference\.resolve\(target\)/);
  assert.match(child, /el == doc\.documentElement \|\| el == doc\.body/);
  // The parent checks what it keeps, and hides it with the lists' rules
  assert.match(parent, /const principal = this\.manager\.documentPrincipal;/);
  assert.match(parent, /SadimShield\.hideElement\(principal, selector, token\)/);
  // A pick that is not kept is shown again
  assert.match(parent, /this\.sendAsyncMessage\("Unpick", \{ selector \}\)/);
  assert.match(child, /name == "Unpick"/);
  assert.match(parent, /css: \[\.\.\.css, \.\.\.hidden\]/);
  assert.match(shield, /!\/\[\{\}\]\/\.test\(selector\)/);
  assert.match(shield, /\.slice\(-HIDDEN_PER_SITE\)/);
  // A private window's go with the private session and never reach the disk
  assert.match(shield, /this\.#hiddenPrivate\.clear\(\);\s*break;/);
  assert.match(shield, /if \(!place\.isPrivate\) \{\s*await this\.#store\.writeHidden/);
  assert.match(store, /hidden\.json/);
  // Show hidden elements brings the site's back
  assert.match(panel, /\.showHidden\(browser\.contentPrincipal\)\s*\.then\(\(\) => this\._reload\(browser\)\)/);
});

test("a Tor window never asks Sadim's list server for lists", () => {
  const shield = read("components/sadimshield/SadimShield.sys.mjs");
  // The scheduled check runs in every Sadim process, the Tor window's own included. A request through tor is not a
  // leak of the address, but a window that promises the browser keeps to itself must not start one on its own; what
  // is on disk still blocks there.
  assert.match(
    shield,
    /async #tick\(\) \{[\s\S]*?if \(Services\.prefs\.getBoolPref\(TOR_PREF, false\)\) \{\s*return;\s*\}/
  );
  // The Tor window's prefs leave SShield on, so the check above is the only thing that stops the request
  assert.match(read("components/tor/profile/tor-window-prefs.js"), /user_pref\("sadim\.home\.shield", false\)/);
  assert.doesNotMatch(read("components/tor/profile/tor-window-prefs.js"), /user_pref\("sadim\.shield\.enabled"/);
  // The leak test counts requests that go through tor, not only the ones that bypass it
  const leak = read("components/tor/tests/leak-test.py");
  assert.match(leak, /def classify\(trace, marks, socks=None\)/);
  assert.match(leak, /if name == "connect" and not a\.control:\s*failed \|= c\["proxied"\] > 0/);
});

test("a panic in the engine comes back as a failed call, never into C++", () => {
  const ffi = read("components/sadimshield/rust/ffi/src/lib.rs");
  const names = [...ffi.matchAll(/pub unsafe extern "C" fn (\w+)\(/g)].map(m => m[1]);
  assert.equal(names.length, 7);
  const bodies = ffi.split(/pub unsafe extern "C" fn \w+\(/).slice(1);
  for (let i = 0; i < names.length; i++) {
    // A panic that unwinds into C++ is undefined behaviour, and the abort
    // build takes the browser down with it. Each body runs inside
    // catch_unwind: through `guard` where the call can report a failure,
    // directly where it cannot.
    assert.match(bodies[i], /guard\(\|\| \{|catch_unwind/, `${names[i]} guards its body`);
  }
  // One place holds the rule for the calls that can report a failure
  assert.match(
    ffi,
    /fn guard\(body: impl FnOnce\(\) -> nsresult\) -> nsresult \{\s*match std::panic::catch_unwind\(std::panic::AssertUnwindSafe\(body\)\) \{\s*Ok\(rv\) => rv,\s*Err\(_\) => NS_ERROR_FAILURE,/
  );
});
test("the stand-in redirect sets its flag before the redirect", () => {
  const cpp = read("components/sadimshield/SadimShield.cpp");
  const apply = cpp.slice(cpp.indexOf("bool SadimShieldService::Apply("));
  const flag = apply.indexOf("SetAllowInsecureRedirectToDataURI(true)");
  const redirect = apply.indexOf("http->RedirectTo(standIn)");
  assert.ok(flag > 0, "the flag is set");
  assert.ok(redirect > 0, "the stand-in is redirected");
  // RedirectTo reads the flag: set after the call, every stand-in was refused
  assert.ok(flag < redirect, "the flag is set before RedirectTo");
});

// The engine is built with every rule's text, and that is not a debug setting
// to switch off to save memory. The core names the list a matched rule came
// from by hashing the rule's text (rust/core/src/lib.rs, `Layer::source`), and
// a page load is stopped only when that list is a harmful one (the `Document`
// branch in `lib.rs`). With the texts gone the list is unknown, so harmful
// pages load instead of being stopped, and nothing goes red to say so.
//
// A guard on the source rather than a test of a value, because the flag is
// read in the browser's process: what is asserted is the property the row
// above rests on, that the engine is asked for the texts, and the comment that
// says why, so removing it has to be a decision and not a tidy-up.
test("the engine is built with rule texts, because a page stop is decided from them", () => {
  const source = read("components/sadimshield/SadimShield.sys.mjs");
  assert.match(source, /^\s+debug: true,$/m, "settings() asks the core for the rule texts");
  assert.doesNotMatch(source, /^\s+debug: false,$/m, "and nothing turns them off");
  assert.match(source, /not a debug aid to switch off/, "with the reason beside it");
});
