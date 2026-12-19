/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/. */

// The pieces agree: every string the page asks for exists in English and Arabic, the defaults in settings/prefs.js
// match the rules, every icon the page uses is in lib/icons/, and nothing on the page animates on load.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, existsSync } from "node:fs";
import { CARD, HOME_CARD, SEARCH, SETTINGS, contrast } from "../lib/SadimHomeRules.mjs";

const read = path => readFileSync(new URL(`../../${path}`, import.meta.url), "utf8");
const ids = ftl => new Set([...ftl.matchAll(/^([a-zA-Z][a-zA-Z0-9_-]*) *=/gm)].map(m => m[1]));
const en = ids(read("homepage/locales/en-US/newtab.ftl"));
const ar = ids(read("homepage/locales/ar/newtab.ftl"));
const page = read("homepage/lib/SadimHome.mjs");
// The style sheet without its comments, which name what it leaves out.
const css = read("homepage/lib/home.css").replace(/\/\*[\s\S]*?\*\//g, "");

test("English and Arabic have the same strings", () => {
  assert.deepEqual([...en].sort(), [...ar].sort());
});

test("every string the page and Settings use exists", () => {
  const literal = [...page.matchAll(/"(sadim-home-[a-z-]+)"/g)].map(m => m[1]).filter(id => id !== "sadim-home-ready");
  const templated = [...page.matchAll(/`(sadim-home-[a-z-]+)-\$\{/g)].map(m => m[1]);
  for (const id of literal) {
    assert.ok(en.has(id), id);
  }
  for (const prefix of templated) {
    assert.ok([...en].some(id => id.startsWith(`${prefix}-`)), prefix);
  }
  const settings = read("patches/0122-sadim-home-settings.patch");
  for (const [, id] of settings.matchAll(/l10nId: "(home-prefs-sadim-[a-z-]+)"/g)) {
    assert.ok(en.has(id), id);
  }
});

test("settings/prefs.js sets every home pref to the rules' default", () => {
  const prefs = read("settings/prefs.js");
  for (const [name, rule] of Object.entries(SETTINGS)) {
    const match = prefs.match(new RegExp(`^pref\\("${rule.pref.replaceAll(".", "\\.")}", (.+?)(?:, sticky)?\\);$`, "m"));
    assert.ok(match, `${rule.pref} is set`);
    const value = rule.type === "city" ? "" : rule.default;
    assert.equal(JSON.parse(match[1]), value, name);
  }
  // Sadim's own new tab (owner, 2026-12-17): the plain mark over the search box; the shortcuts are one switch away.
  assert.match(prefs, /^pref\("browser\.newtabpage\.activity-stream\.hideLogo", false\);$/m);
  assert.match(prefs, /^pref\("browser\.newtabpage\.activity-stream\.feeds\.topsites", false\);$/m);
});

test("every icon the page names is a generated Saqr Icon", () => {
  const names = new Set([
    ...[...page.matchAll(/icon\("([a-z0-9-]+)"/g)].map(m => m[1]),
    // A card's heading icon, card(kind, title, "icon", ...)
    ...[...page.matchAll(/card\(\s*"[a-z]+",\s*[^,]+,\s*"([a-z0-9-]+)"/g)].map(m => m[1]),
    ...[...page.matchAll(/\["([a-z0-9-]+)", "([a-z0-9-]+)"\]/g)].flatMap(m => [m[1], m[2]]),
    "navigation-2",
  ]);
  for (const name of names) {
    const file = new URL(`../lib/icons/${name}.svg`, import.meta.url);
    assert.ok(existsSync(file), name);
    assert.match(readFileSync(file, "utf8"), /Saqr Icons/);
  }
});

test("no animation but the panel's 150 ms opening, none with reduced motion; no gradient or shadow", () => {
  assert.doesNotMatch(css, /@keyframes|animation|box-shadow:\s*[^n]|gradient|scale\(/);
  const transitions = [...css.matchAll(/transition:([^;]+);/g)].map(m => m[1].trim());
  assert.deepEqual(transitions.filter(t => t !== "none"), ["opacity 150ms ease-out, translate 150ms ease-out"]);
  assert.match(css, /@media \(prefers-reduced-motion: no-preference\) \{\s*\.sadim-panel\.sadim-open \{\s*transition/);
});

test("the page never fetches: only the parent feed talks to the network", () => {
  assert.doesNotMatch(page, /\bfetch\(|XMLHttpRequest|WebSocket|sendBeacon/);
});

test("no geolocation and no weather service but Nour, anywhere on the home page", () => {
  const code = path => read(path).replace(/\/\*[\s\S]*?\*\//g, "").replace(/^\s*\/\/.*$/gm, "");
  const feed = code("homepage/lib/SadimHomeFeed.sys.mjs");
  for (const source of [code("homepage/lib/SadimHome.mjs"), feed, code("homepage/lib/SadimHomeRules.mjs")]) {
    assert.doesNotMatch(source, /geolocation|nsIGeolocation|getCurrentPosition|watchPosition|geo\.provider|api\.met\.no|ip-api|ipinfo|ipapi|geoip/i);
  }
  // The feed fetches only the picture (Commons), Nour's news and Nour's /here, and reads the weather plan's URL.
  assert.match(feed, /this\.fetch\(plan\.fetch\)/);
  const prefs = read("settings/prefs.js");
  assert.match(prefs, /^pref\("sadim\.home\.here\.endpoint", "https:\/\/search\.nourengine\.workers\.dev\/api\/v1\/here"\);$/m);
  assert.match(prefs, /^pref\("sadim\.home\.here\.testFile", ""\);$/m);
});

test("the hello says whether the tab is visible, so a preloaded hidden tab never asks for the weather", () => {
  assert.match(page, /visible: document\.visibilityState === "visible"/);
  assert.doesNotMatch(page, /send\(\{ kind: "hello" \}\)/);
  const feed = read("homepage/lib/SadimHomeFeed.sys.mjs");
  assert.match(feed, /s\.weather && visible \? this\.refreshWeather\(s\)/);
  // Private and Tor windows: clock only, nothing fetched.
  assert.match(feed, /permanentPrivateBrowsing/);
  assert.match(feed, /sadim\.tor\.window\.instance/);
  assert.match(read("components/tor/profile/tor-window-prefs.js"), /^user_pref\("sadim\.home\.weather", false\);$/m);
});

test("the middle holds the mark and the search box only; every block is a card in the row at the bottom", () => {
  assert.doesNotMatch(css, /\.sadim-background::(before|after)/);
  assert.doesNotMatch(css + page, /sadim-shade|sadim-widgets|sadim-greeting|greetingOf/);
  // Nothing of Sadim's goes into Firefox's search wrapper; the cards follow the shortcuts in the content column
  assert.doesNotMatch(page, /inner\.before\(/);
  assert.match(page, /after\.after\(cards\)/);
  assert.match(
    page,
    /const list = \[todayCard\(\), s\.shield && shieldCard\(\), s\.resume && resumeCard\(\), s\.prayer && prayerCard\(\), newsCard\(\)\]/
  );
  // In a window with room the row sits at the bottom, and the page keeps its height free so nothing hides under it
  assert.match(css, /@media \(min-width: 720px\) and \(min-height: 640px\) \{\s*:root\[sadim-home-ready\]:not\(\[sadim-cards-flow\]\) \.sadim-cards \{\s*position: fixed;/);
  // A window too short for the row to clear the search box keeps the row in the page (a real 1366 by 768 build).
  assert.match(page, /if \(fixed && \(overlap\(\) > 0 \|\| tooWide\(\)\)\) \{\s*if \(!tooWide\(\)\) \{\s*html\.style\.setProperty\("--sadim-middle-lift", `\$\{Math\.ceil\(overlap\(\)\)\}px`\);\s*\}\s*if \(tooWide\(\) \|\| overlap\(\) > 0\) \{[\s\S]*?html\.setAttribute\("sadim-cards-flow", ""\);/);
  // One row at the bottom: the cards narrow to 168 px before the row moves into the page.
  assert.match(css, /position: fixed;[^}]*flex-wrap: nowrap;\s*& > \.sadim-card \{\s*min-inline-size: 168px;/);
  // In the page the row takes the window's width, not Firefox's narrow shortcuts column.
  assert.match(css, /--sadim-cards-row: calc\(100vw - 2 \* var\(--sadim-space-6\)\);\s*inline-size: var\(--sadim-cards-row\);/);
  assert.match(css, /padding-block-start: max\(var\(--sadim-space-12\), calc\(22vh - var\(--sadim-middle-lift, 0px\)\)\);/);
  assert.match(css, /padding-block-end: calc\(var\(--sadim-cards-block\) \+ var\(--sadim-space-16\)\);/);
  assert.match(page, /setProperty\("--sadim-cards-block"/);
  // The middle's lowest edge counts the shortcuts, which Firefox wraps in a box of display: contents, and the room the
  // credit's button takes above the row: SadimBrowser #128's answer to the owner's "the shortcuts are being overlapped
  // with the cards" (2026-12-18)
  assert.match(page, /if \(style\.display === "contents"\) \{\s*walk\(child\);/);
  assert.match(page, /return bottom \+ 24 \+ creditAbove\(row\) - row\.top;/);
  // The credit follows the cards; while they follow the page it takes its own line after them, never over a card
  assert.match(page, /cards\.after\(credit\)/);
  assert.match(page, /html\.toggleAttribute\("sadim-credit-flow", !fixed && !cards\.hidden\);/);
  assert.match(css, /:root\[sadim-credit-flow\] \.sadim-credit \{\s*position: static;/);
  // The shortcuts' names sit on the card tint, also when Firefox's section draws no box of its own
  assert.match(css, /section\.top-sites > \.top-sites-list-wrapper \{\s*box-sizing: border-box;[^}]*background: var\(--sadim-card-tint\);/);
  // A narrow page never scrolls sideways: Firefox's empty side columns take no room, then the shortcuts go three a row
  assert.match(css, /@media \(max-width: 705px\) \{\s*body\.activity-stream #root \.nova-enabled\.container:not\(:has\(> aside > \*\)\) \{\s*grid-template-columns: 0 minmax\(0, 1fr\) 0;/);
  assert.match(css, /@media \(max-width: 667px\) \{\s*body\.activity-stream #root \.nova-enabled \.top-sites-list \{\s*grid-template-columns: repeat\(3, auto\);/);
  // One control on first sight: the gear
  assert.match(page, /topbar\.append\(gear\)/);
});

test("the bottom cards: the values the contrast test checks, a soft fill with no line, the picture greyed behind", () => {
  const hex = c => `#${c.slice(0, 3).map(v => v.toString(16).padStart(2, "0")).join("")}`;
  const { light, dark } = HOME_CARD;
  assert.match(
    css,
    new RegExp(`--sadim-home-card: light-dark\\(rgb\\(${light.fill.join(" ")} / ${light.alpha}\\), rgb\\(${dark.fill.join(" ")} / ${dark.alpha}\\)\\);`)
  );
  assert.match(css, new RegExp(`--sadim-home-card-text: light-dark\\(${hex(light.text)}, ${hex(dark.text)}\\);`));
  assert.match(css, new RegExp(`--sadim-home-card-text-secondary: light-dark\\(${hex(light.secondary)}, ${hex(dark.secondary)}\\);`));
  assert.match(css, /body\.sadim-image \.sadim-card \{\s*backdrop-filter: blur\(var\(--sadim-glass-blur\)\) saturate\(0\);/);
  assert.match(
    css,
    new RegExp(`:root\\[lwt-newtab-brighttext\\] body\\.sadim-image \\.sadim-card \\{\\s*backdrop-filter: blur\\(var\\(--sadim-glass-blur\\)\\) saturate\\(0\\) brightness\\(${dark.brightness}\\);`)
  );
  const rule = css.slice(css.indexOf(".sadim-card {"), css.indexOf(".sadim-card-news {"));
  assert.match(rule, /background: var\(--sadim-card-fill\);/);
  assert.match(rule, /border-radius: var\(--sadim-radius-card\);/);
  assert.doesNotMatch(rule, /border:/);
  // Secondary text at the card's text size, 14 px and 15 px in Arabic
  assert.match(css, /--sadim-type-card: 14px;/);
  assert.match(css, /:root:dir\(rtl\) \{[^}]*--sadim-type-card: 15px;/);
  // No fixed height: every card is as high as the tallest one's content (review of 8826661)
  assert.doesNotMatch(css, /--sadim-card-block|min-block-size/);
  // Headlines a step narrower (owner, 2026-12-17)
  assert.match(css, /\.sadim-card-news \{\s*flex-basis: var\(--sadim-card-narrow\);/);
  // One top edge and one bottom edge: the cards stretch to the row, the Headlines switch on its card's bottom edge
  assert.match(css, /\.sadim-cards \{[^}]*align-items: stretch;/);
  assert.match(css, /\.sadim-card-switch \{[^}]*margin-block-start: auto;/);
  assert.doesNotMatch(css, /\.sadim-card-offer \.sadim-card-switch/);
  // A wrapped secondary line is balanced, never one word alone
  assert.match(css, /\.sadim-card :is\(\.sadim-note, \.sadim-dates\) \{[^}]*text-wrap: balance;/);
});

test("Where you left off: on the device, ids only, never in a private or Tor window, gone when empty", () => {
  const feed = read("homepage/lib/SadimHomeFeed.sys.mjs");
  // The page sends back an id; the feed opens what it listed, never an address from the page
  assert.match(page, /send\(\{ kind: "resume", id: item\.id \}\)/);
  assert.doesNotMatch(page, /item\.url/);
  assert.match(feed, /return items\.map\(\(\{ source, \.\.\.item \}, i\) => \(\{ \.\.\.item, icon: icons\[i\] \}\)\);/);
  assert.match(feed, /const source = typeof id === "string" && this\.resumeSources\.get\(id\);/);
  // The week's history fills the card: no page a window has open, opened in the new tab's own tab.
  assert.match(feed, /const visited = await this\.recentlyVisited\(/);
  assert.match(feed, /\.filter\(item => !open\.has\(item\.url\)\)/);
  assert.match(feed, /source\.kind === "visited"\) \{\s*win\.openTrustedLinkIn\(source\.url, "current"\);/);
  // Closed tabs from normal windows only; nothing in a private or Tor window
  assert.match(feed, /getClosedTabData\(\{ private: false, closedTabsFromAllWindows: true \}\)/);
  assert.match(feed, /newsOffer: false,\s*resume: false,/);
  assert.match(read("components/tor/profile/tor-window-prefs.js"), /^user_pref\("sadim\.home\.resume", false\);$/m);
  assert.match(page, /if \(!items\.length \|\| state\.private\) \{\s*return null;/);
  // One line per page, cut with an ellipsis, so the card keeps the row's height in both languages
  assert.match(css, /\.sadim-resume-title \{[^}]*text-overflow: ellipsis;\s*white-space: nowrap;/);
  // The title has the row's width: no time at its end, the page's icon before it, from Places on the device
  assert.match(page, /resumeRows\(items, item =>/);
  assert.match(page, /: when\(item\.at\)\)\)\.flatMap\(/);
  assert.match(page, /el\("img", \{ class: "sadim-resume-icon", src: item\.icon, alt: "" \}\)/);
  assert.match(feed, /PlacesUtils\.favicons\.getFaviconForPage\(/);
  assert.match(page, /toggle\("sadim-toggle-resume"/);
});

test("the small controls and the customise panel keep the dark tint, a thin light line, no shadow", () => {
  assert.match(css, new RegExp(`--sadim-card-tint: rgb\\(${CARD.color.join(" ")} / ${CARD.alpha}\\);`));
  assert.match(css, new RegExp(`--sadim-card-text-secondary: rgb\\(255 255 255 / ${CARD.secondary}\\);`));
  assert.match(css, /--sadim-glass-edge: rgb\(255 255 255 \/ 0\.22\);/);
  const panel = css.slice(css.indexOf("body.sadim-image .sadim-panel {"));
  assert.match(panel, /background: var\(--sadim-card-tint\);/);
  assert.match(panel, /border-color: var\(--sadim-glass-edge\);/);
  // Every surface on the picture goes flat in high contrast
  assert.match(css, /@media \(forced-colors\)[\s\S]*backdrop-filter: none;/);
});

test("the centre search box on the picture: neutral, white in light and dark grey in dark, the picture greyed behind", () => {
  const { light, dark } = SEARCH;
  assert.match(
    css,
    new RegExp(`--sadim-home-search: light-dark\\(rgb\\(${light.fill.join(" ")} / ${light.alpha}\\), rgb\\(${dark.fill.join(" ")} / ${dark.alpha}\\)\\);`)
  );
  assert.match(css, /--sadim-home-search-text: light-dark\(#3d424b, rgb\(255 255 255 \/ 0\.9\)\);/);
  const box = css.slice(css.indexOf(":root body.activity-stream.sadim-image .search-wrapper content-search-handoff-ui {"));
  assert.match(box, /--content-search-handoff-ui-background-color: var\(--sadim-home-search\);/);
  assert.match(box, /backdrop-filter: blur\(var\(--sadim-glass-blur\)\) saturate\(0\);/);
  assert.match(css, new RegExp(`saturate\\(0\\) brightness\\(${dark.brightness}\\);\\s*\\}`));
  // Nour's mark and the focus line follow the page's scheme: no forced dark scheme, no focus colour of its own
  assert.doesNotMatch(box.slice(0, box.indexOf("}")), /color-scheme|fakefocus-border-color/);
  assert.doesNotMatch(css, /--sadim-glass-field/);
});

test("the search box: 52 px, Firefox's 6 px radius, focus a 1 px steel line with no ring", () => {
  const content = read("theme/toolkit/themes/shared/sadim/content.css");
  assert.match(content, /--content-search-handoff-ui-border-radius: 6px;/);
  assert.doesNotMatch(content, /--content-search-handoff-ui-border-radius: 26px;/);
  assert.match(content, /:is\(content-search-handoff-ui, \.search-inner-wrapper\) \{\s*block-size: 52px;/);
  assert.match(content, /--content-search-handoff-ui-border-width: 1px;/);
  // Steel, or the focus colour a theme from Settings, Appearance sets
  assert.match(content, /--content-search-handoff-ui-fakefocus-border-color: var\(--sadim-focus, light-dark\(#3a5a7a, #899caf\)\);/);
  assert.match(content, /--content-search-handoff-ui-fakefocus-box-shadow-inner: transparent;/);
});

test("the search box is a soft fill with no line at rest; the steel line shows only while focused, 3:1 or more", () => {
  const content = read("theme/toolkit/themes/shared/sadim/content.css");
  // No strong border on anything that highlights, text fields included (owner, 2026-12-16)
  const resting = [...(content + css).matchAll(/--content-search-handoff-ui-unfocused-border-color: ([^;]+);/g)].map(m => m[1]);
  assert.deepEqual([...new Set(resting)], ["transparent"]);
  assert.doesNotMatch(css, /--sadim-glass-field-edge/);
  const rgb = hex => [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16));
  const [light, dark] = content
    .match(/--content-search-handoff-ui-background-color: light-dark\((#[0-9a-f]{6}), (#[0-9a-f]{6})\);/)
    .slice(1)
    .map(rgb);
  for (const [focus, fill] of [
    ["#3a5a7a", light],
    ["#899caf", dark],
  ]) {
    assert.ok(contrast(rgb(focus), fill) >= 3);
  }
});

test("the new tab's wordmark shows in both languages, plain: Sadim and «سديم» in the mark's one colour, never hidden", () => {
  const content = read("theme/toolkit/themes/shared/sadim/content.css");
  assert.match(content, /\.logo-and-wordmark \.wordmark::before \{\s*content: "Sadim";\s*color: var\(--newtab-wordmark-color\);/);
  assert.match(content, /:root:lang\(ar\) body\.activity-stream \.logo-and-wordmark \.wordmark::before \{\s*content: "سديم";/);
  assert.match(content, /--newtab-wordmark-color: light-dark\(#000000, #ffffff\);/);
  assert.doesNotMatch(content, /activity-stream[^{]*\.wordmark \{\s*display: none;/);
});

test("the private window's page has the plain mark and no wordmark (internal identity notes row I30)", () => {
  const content = read("theme/toolkit/themes/shared/sadim/content.css");
  assert.match(content, /:root\.private \.logo-and-wordmark \.wordmark \{\s*display: none;/);
  const hidden = [...content.matchAll(/([^{}]*)\.wordmark \{\s*display: none;/g)].map((m) => m[1].trim());
  assert.deepEqual(hidden, [":root.private .logo-and-wordmark"]);
});

test("the Arabic search box says «ابحث في نور أو أدخل عنوانًا»", () => {
  const ftl = read("l10n/ar/browser/browser/newtab/newtab.ftl");
  assert.match(ftl, /^newtab-search-box-handoff-text = ابحث في \{ \$engine \} أو أدخل عنوانًا$/m);
  assert.match(ftl, /^    \.placeholder = ابحث في \{ \$engine \} أو أدخل عنوانًا$/m);
  assert.doesNotMatch(ftl, /ابحث بـ/);
});

test("Shortcuts and News switch on from the customise panel; the Headlines card offers its own switch", () => {
  const page = read("homepage/lib/SadimHome.mjs");
  assert.match(page, /toggle\("sadim-toggle-shortcuts"/);
  assert.match(page, /toggle\("sadim-toggle-news"/);
  assert.doesNotMatch(page, /sadim-news"|aria-pressed/);
  // A real switch with its label beside it, its hide button, never in a private window or the Focused layout
  assert.match(page, /role: "switch",\s*"aria-checked": "false",/);
  assert.match(page, /set\("news", true\)/);
  assert.match(page, /onclick: \(\) => set\("newsOffer", false\)/);
  assert.match(page, /if \(!s\.newsOffer \|\| state\.private \|\| layoutOf\(s\) === "focused"\)/);
  // The label wraps to balanced lines, never squeezed into a third
  assert.match(css, /\.sadim-card-switch-label \{\s*flex: 1;\s*min-inline-size: 0;\s*text-wrap: balance;/);
  // The offer is one short line in both languages (owner, 2026-12-17)
  for (const locale of ["en-US", "ar"]) {
    const line = read(`homepage/locales/${locale}/newtab.ftl`).match(/^sadim-home-news-offer = (.+)$/m)[1];
    assert.ok(line.length <= 32 && !/[.!?؟].+[.!?؟]/.test(line), `${locale}: ${line}`);
  }
});

test("the design system: sizes and spaces from the tokens on a 4 px grid, one type scale, no pills", () => {
  const tokens = css.slice(0, css.indexOf("/* The plain page"));
  for (const [, name, value] of tokens.matchAll(/--sadim-(space-\d+|type-[a-z-]+|radius[a-z-]*|icon|control): (\d+)px;/g)) {
    // Font sizes follow the scale; every line height, space and size sits on the grid
    if (!/^type-[a-z]+$/.test(name)) {
      assert.equal(Number(value) % 4, 0, name);
    }
  }
  const rules = css.slice(css.indexOf("/* The plain page"));
  // Outside the tokens, no font size, line height, gap, margin or padding is a raw length
  assert.doesNotMatch(rules, /(font-size|line-height|gap|margin[a-z-]*|padding[a-z-]*):[^;]*\d(px|rem|em)\b/);
  assert.doesNotMatch(css, /border-radius:\s*(999|100)\d*px/);
});

test("the SShield card: SShield's own count, this week or all time, no zero, never in a private or Tor window", () => {
  const feed = read("homepage/lib/SadimHomeFeed.sys.mjs");
  // The count comes from SShield, not Firefox's tracker log; the Firefox count card is gone
  assert.match(feed, /out\.shield = await this\.shield\(s\.shieldPeriod\);/);
  assert.match(feed, /return await lazy\.SadimShield\.count\(period\);/);
  // This week by default, or all time: the caption says which; the choice in the panel and Settings, Home
  assert.match(page, /t\(week\.period === "all" \? "sadim-home-shield-blocked-total" : "sadim-home-shield-blocked"\)/);
  assert.match(page, /select\(\s*"sadim-shield-period",[\s\S]*?\[\["week", t\("sadim-home-shield-period-week"\)\], \["all", t\("sadim-home-shield-period-all"\)\]\]/);
  assert.match(read("patches/0122-sadim-home-settings.patch"), /id: "sadimShieldPeriod",\n\+          l10nId: "home-prefs-sadim-shield-period",\n\+          control: "moz-radio-group",/);
  assert.match(read("settings/prefs.js"), /^pref\("sadim\.home\.shield\.period", "week"\);$/m);
  assert.doesNotMatch(feed + page, /TrackingDBService|tracking-db-service|statsCard|"protections"|about:protections/);
  assert.doesNotMatch(read("homepage/lib/SadimHomeRules.mjs"), /sadim\.home\.stats/);
  for (const locale of ["en-US", "ar"]) {
    assert.doesNotMatch(read(`homepage/locales/${locale}/newtab.ftl`), /sadim-home-stats|home-prefs-sadim-stats/);
  }
  // No zero: nothing blocked means no card; never in a private or Tor window
  assert.match(page, /if \(!week \|\| state\.private \|\| !\(week\.blocked > 0 \|\| week\.harmful > 0\)\) \{\s*return null;/);
  assert.match(feed, /newsOffer: false,\s*resume: false,/);
  assert.match(feed, /shield: false,\s*weather: false,/);
  assert.match(read("components/tor/profile/tor-window-prefs.js"), /^user_pref\("sadim\.home\.shield", false\);$/m);
  // Western digits unless the digits switch is on
  assert.match(page, /const figure = n => formatNumber\(n, locale, digits\(\)\);/);
  // Its switches: the customise panel and Settings, Home; its link opens SShield's settings
  assert.match(page, /toggle\("sadim-toggle-shield"/);
  assert.match(read("patches/0122-sadim-home-settings.patch"), /\{ id: "sadimShield", l10nId: "home-prefs-sadim-shield", control: "moz-toggle" \}/);
  assert.match(feed, /openPreferences\("privacy-sadimShield"\)/);
  // The words the owner chose: «حظر» and «المتتبعات»
  const ar = read("homepage/locales/ar/newtab.ftl");
  assert.match(ar, /^sadim-home-shield-blocked = .*المتتبعات.*المحظورة/m);
  assert.match(ar, /^sadim-home-shield-blocked-total = .*المتتبعات المحظورة حتى الآن$/m);
  assert.match(ar, /^sadim-home-shield-description = ما حظره SShield/m);
});

test("the cards' row is measured again when the page's middle changes size, not only on a resize", () => {
  const home = read("homepage/lib/SadimHome.mjs");
  assert.match(home, /const sizes = new ResizeObserver\(measureCards\);\s*sizes\.observe\(cards\);/);
  assert.match(home, /sizes\.observe\(content\);/);
});

test("Where you left off's time headings start with a capital, as Intl writes them in lower case", () => {
  assert.match(read("homepage/lib/home.css"), /\.sadim-resume-when::first-letter \{\s*text-transform: uppercase;/);
});

test("the regional blocks and their switches show only in MENA (owner, 2026-12-18); the digits stay a choice", () => {
  const feed = read("homepage/lib/SadimHomeFeed.sys.mjs");
  // The feed follows features/SadimRegion.sys.mjs, and a change of region redraws the page at once
  assert.match(feed, /const MENA_PREF = "sadim\.region\.mena";/);
  assert.match(feed, /const OBSERVED = \[\.\.\.new Set\(\[\.\.\.Object\.values\(SETTINGS\)\.map\(rule => rule\.pref\), MENA_PREF\]\)\];/);
  assert.match(feed, /if \(!regional\) \{\s*Object\.assign\(s, \{ hijri: false, prayer: false, ramadan: false \}\);/);
  assert.match(page, /\.\.\.\(state\.regional\s*\?\s*\[\s*el\("h3", \{ text: t\("sadim-home-regional"\) \}\),/);
  // A state older than the one drawn is dropped, and a regional row is saved only in MENA, even from an older page
  assert.match(feed, /const seq = \+\+stateCount;/);
  assert.match(page, /if \(action\.data\.seq < state\.seq\) \{\s*return;\s*\}/);
  assert.match(
    feed,
    /\(Services\.prefs\.getBoolPref\(MENA_PREF, false\) \|\| !SETTINGS\[name\]\.pref\.startsWith\("sadim\.regional\."\)\)\s*\) \{\s*writeSetting\(name, value\);/
  );
  // Settings, Home shows the same four only in MENA
  const settings = read("patches/0122-sadim-home-settings.patch");
  assert.match(settings, /Preferences\.addSetting\(\{ id: "sadimHomeMena", pref: "sadim\.region\.mena" \}\);/);
  for (const id of ["sadimHijri", "sadimPrayer", "sadimRamadan"]) {
    assert.match(settings, new RegExp(`\\["${id}", "[a-z.]+", sadimRegional\\]`), id);
  }
  assert.match(settings, /id: "sadimDigits",[^}]*\.\.\.sadimRegional,/);
  // The note under the city search shows with the weather everywhere, so it names no regional feature
  for (const locale of ["en-US", "ar"]) {
    const line = read(`homepage/locales/${locale}/newtab.ftl`).match(/^sadim-home-city-none = (.+)$/m)[1];
    assert.doesNotMatch(line, /prayer|الصلاة/i, locale);
  }
});
