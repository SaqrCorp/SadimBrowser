/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/. */

// The pieces agree: every string the page asks for exists in English and Arabic, the defaults in settings/prefs.js
// match the rules, every icon the page uses is in lib/icons/, and nothing on the page animates on load.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, existsSync } from "node:fs";
import { CARD, SHEET, SETTINGS, contrast, over } from "../lib/SadimHomeRules.mjs";

const read = path => readFileSync(new URL(`../../${path}`, import.meta.url), "utf8");
const ids = ftl => new Set([...ftl.matchAll(/^([a-zA-Z][a-zA-Z0-9_-]*) *=/gm)].map(m => m[1]));
const en = ids(read("homepage/locales/en-US/newtab.ftl"));
const ar = ids(read("homepage/locales/ar/newtab.ftl"));
const page = read("homepage/lib/SadimHome.mjs");
// The style sheet without its comments, which name what it leaves out.
const css = read("homepage/lib/home.css").replace(/\/\*[\s\S]*?\*\//g, "");

test("the new tab's frame is in the document before the first await", () => {
  // A new tab whose strings are slow, or never arrive, must still paint something and still answer a tab switch.
  // The page builds its frame in start(), so the frame's append and the switch listener both have to come before
  // start()'s first await: the failure this guards is a page that is a bare background with nothing listening
  // (reported on 2026-12-20, and not reproducible on the same build in five configurations - the ordering is
  // fragile whether or not that report was the display server).
  const at = page.indexOf("async function start()");
  assert.ok(at > -1, "start() is not in the page");
  const body = page.slice(at, page.indexOf("\n}\n", at));
  const append = body.indexOf("document.body.append(root)");
  const listen = body.indexOf('addEventListener("visibilitychange"');
  const firstAwait = body.indexOf("await ");
  assert.ok(firstAwait > -1, "start() has no await");
  assert.ok(append > -1, "start() does not put the frame in the document");
  assert.ok(append < firstAwait, "the frame must be in the document before start()'s first await");
  assert.ok(listen > -1 && listen < firstAwait, "the tab switch must be listened for before start()'s first await");
});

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
  // Sadim's own new tab: the plain mark heads the sheet (Rooms, 2026-12-19); the shortcuts are one switch away.
  assert.match(prefs, /^pref\("browser\.newtabpage\.activity-stream\.hideLogo", false\);$/m);
  assert.match(prefs, /^pref\("browser\.newtabpage\.activity-stream\.feeds\.topsites", false\);$/m);
});

test("every icon the page names is a generated Saqr Icon", () => {
  const names = new Set([
    ...[...page.matchAll(/icon\("([a-z0-9-]+)"/g)].map(m => m[1]),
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

test("every block is a column of the one sheet at the page's bottom, which never covers the shortcuts", () => {
  assert.doesNotMatch(css, /\.sadim-background::(before|after)/);
  assert.doesNotMatch(css + page, /sadim-shade|sadim-widgets|sadim-greeting|greetingOf/);
  // Nothing of Sadim's goes into Firefox's search wrapper; the sheet follows the shortcuts in the content column
  assert.doesNotMatch(page, /inner\.before\(/);
  assert.match(page, /after\.after\(sheet\)/);
  // In B's order: Today, Where you left off, SShield, prayer times, Headlines
  assert.match(
    page,
    /const list = \[todayCard\(\), s\.resume && resumeCard\(\), s\.shield && shieldCard\(\), s\.prayer && prayerCard\(\), newsCard\(\)\]/
  );
  // In a window with room the sheet sits at the bottom, and the page keeps its height free so nothing hides under it
  assert.match(css, /@media \(min-height: 480px\) \{\s*:root\[sadim-home-ready\]:not\(\[sadim-sheet-flow\]\) \.sadim-sheet \{\s*position: fixed;/);
  // A window too short for the sheet to clear the shortcuts, or a sheet whose columns wrapped higher than the page,
  // keeps the sheet in the page (a real 1366 by 768 build)
  assert.match(page, /const tooTall = \(\) => sheet\.getBoundingClientRect\(\)\.top < 24;/);
  assert.match(page, /if \(fixed && \(overlap\(\) > 0 \|\| tooTall\(\)\)\) \{\s*if \(!tooTall\(\)\) \{\s*html\.style\.setProperty\("--sadim-middle-lift", `\$\{Math\.ceil\(overlap\(\)\)\}px`\);\s*\}\s*if \(tooTall\(\) \|\| overlap\(\) > 0\) \{[\s\S]*?html\.setAttribute\("sadim-sheet-flow", ""\);/);
  // In the page the sheet takes the window's width up to B's 1060 px, not Firefox's narrow shortcuts column
  assert.match(css, /--sadim-sheet-width: min\(var\(--sadim-sheet-inline\), calc\(100vw - 2 \* var\(--sadim-space-6\)\)\);/);
  assert.match(css, /--sadim-sheet-inline: 1060px;/);
  // Firefox's row for the hidden mark goes, so two rows of shortcuts clear the sheet at 1366 by 768
  assert.match(css, /body\.activity-stream #root \.nova-enabled\.logo-in-content \.content \{\s*grid-row: 2 \/ span 2;/);
  assert.match(css, /padding-block-start: max\(var\(--sadim-space-12\), calc\(22vh - var\(--sadim-middle-lift, 0px\)\)\);/);
  assert.match(css, /padding-block-end: calc\(var\(--sadim-sheet-block\) \+ var\(--sadim-space-16\)\);/);
  assert.match(page, /setProperty\("--sadim-sheet-block"/);
  // The middle's lowest edge counts the shortcuts, which Firefox wraps in a box of display: contents: SadimBrowser
  // #128's answer to the owner's "the shortcuts are being overlapped with the cards" (2026-12-18)
  assert.match(page, /if \(style\.display === "contents"\) \{\s*walk\(child\);/);
  assert.match(page, /return bottom \+ 24 - sheet\.getBoundingClientRect\(\)\.top;/);
  // The shortcuts' names sit on the card tint, also when Firefox's section draws no box of its own
  assert.match(css, /section\.top-sites > \.top-sites-list-wrapper \{\s*box-sizing: border-box;[^}]*background: var\(--sadim-card-tint\);/);
  // A narrow page never scrolls sideways: Firefox's side columns, empty but for its hidden mark, take no room, then
  // the shortcuts go three a row
  assert.match(css, /@media \(max-width: 705px\) \{\s*body\.activity-stream #root \.nova-enabled\.container:not\(:has\(> aside > :not\(\.logo-and-wordmark-wrapper\)\)\) \{\s*grid-template-columns: 0 minmax\(0, 1fr\) 0;/);
  assert.match(css, /@media \(max-width: 667px\) \{\s*body\.activity-stream #root \.nova-enabled \.top-sites-list \{\s*grid-template-columns: repeat\(3, auto\);/);
});

test("the card: the blocks first, one Customise control above them, the picture's credit as the last line, no letterhead", () => {
  // Hidden from the first paint, with the bar Firefox draws across the top for its search box once the page scrolls
  assert.match(css, /body\.activity-stream #root :is\(\.search-wrapper, \.logo-and-wordmark-wrapper\) \{\s*display: none;/);
  assert.match(css, /body\.activity-stream #root \.nova-outer-wrapper\.stuck-search::before \{\s*content: none;/);
  // No letterhead: the wordmark, the name and the sentence about the picture are out of the card (owner, 2026-12-20,
  // "the whole bottom card is bad, not like the old build b3"), so the blocks come first and Customise is the only
  // control above them
  assert.match(
    page,
    /el\("header", \{ class: "sadim-sheet-head" \}, el\("span", \{ class: "sadim-sheet-spring" \}\), customise\)/
  );
  assert.doesNotMatch(css, /\.sadim-sheet-mark \{/);
  assert.doesNotMatch(css, /\.sadim-sheet-name \{/);
  assert.doesNotMatch(page, /brandMark|brandName/);
  // The credit is the card's last line, under the blocks
  assert.match(page, /\n  cards,\n  credit\n\);/);
  // The credit on one line, cut with an ellipsis; the whole of it in the tooltip
  assert.match(css, /\.sadim-sheet-credit \{[^}]*text-overflow: ellipsis;/);
  assert.match(page, /credit\.title = credit\.textContent;/);
  // One control on first sight: Customise, which opens the panel; none in a private or Tor window
  assert.match(page, /"aria-haspopup": "dialog",\s*"aria-expanded": "false",\s*onclick: \(\) => openPanel\(\),/);
  assert.match(page, /customise\.hidden = !!state\.private;/);
});

test("the tiles: the values the contrast test checks, each block opaque with no line and its own corners, the row with no surface", () => {
  const hex = c => `#${c.map(v => v.toString(16).padStart(2, "0")).join("")}`;
  const { light, dark } = SHEET;
  for (const [suffix, key] of [["", "fill"], ["-plain", "plain"], ["-text", "text"], ["-secondary", "secondary"]]) {
    assert.match(css, new RegExp(`--sadim-home-sheet${suffix}: light-dark\\(${hex(light[key])}, ${hex(dark[key])}\\);`), key);
  }
  assert.match(css, new RegExp(`--sadim-focus: light-dark\\(${hex(light.focus)}, ${hex(dark.focus)}\\);`));
  // Opaque: no glass, no blur, no line round it, so its text keeps its contrast on any picture (Rooms, 2026-12-19)
  assert.doesNotMatch(css, /backdrop-filter|--sadim-glass|--sadim-home-search|--sadim-home-card|content-search-handoff-ui/);
  const ruleOf = selector => css.slice(css.indexOf(`${selector} {`), css.indexOf("}", css.indexOf(`${selector} {`)));
  // The row has no surface: the blocks are the tiles (owner, 2026-12-20, b3's card)
  const sheet = ruleOf(".sadim-sheet");
  assert.doesNotMatch(sheet, /background:|border-radius:/);
  assert.doesNotMatch(sheet, /border:/);
  // Each block is its own tile: the sheet's opaque fill, its own corners and padding, so its text keeps its contrast
  // on any picture without the row painting anything
  const tile = ruleOf(".sadim-card");
  assert.match(tile, /background: var\(--sadim-sheet-fill\);/);
  assert.match(tile, /border-radius: var\(--sadim-radius\);/);
  assert.match(tile, /padding: var\(--sadim-space-4\) var\(--sadim-space-6\);/);
  assert.doesNotMatch(tile, /border:/);
  assert.match(css, /body\.activity-stream:not\(\.sadim-image\) \.sadim-sheet \{\s*--sadim-sheet-fill: var\(--sadim-home-sheet-plain\);/);
  // The sheet's text at the frame's 13 px, 15 px in Arabic
  assert.match(css, /--sadim-type-card: 13px;/);
  assert.match(css, /:root:dir\(rtl\) \{[^}]*--sadim-type-card: 15px;/);
  // Columns with no fill, line, radius or fixed height: each as high as the tallest one's content (review of 8826661)
  const column = ruleOf(".sadim-card");
  assert.match(column, /flex: 1 1 0;\s*min-inline-size: 176px;/);
  assert.doesNotMatch(column, /\bborder(?!-radius)[a-z-]*:|block-size:/);
  assert.doesNotMatch(css, /--sadim-card-block|--sadim-card-fill|\.sadim-card-news \{|\.sadim-card-offer/);
  // One top edge and one bottom edge: the columns stretch to the sheet, the Headlines switch on its column's bottom edge
  assert.match(css, /\.sadim-cards \{[^}]*align-items: stretch;/);
  assert.match(css, /\.sadim-card-switch \{[^}]*margin-block-start: auto;/);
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

test("the shortcuts keep the dark tint on the picture; the customise panel is a plain surface with one line, no shadow", () => {
  assert.match(css, new RegExp(`--sadim-card-tint: rgb\\(${CARD.color.join(" ")} / ${CARD.alpha}\\);`));
  const start = css.indexOf(".sadim-panel {");
  const panel = css.slice(start, css.indexOf("}", start));
  assert.match(panel, /background: var\(--sadim-surface\);/);
  assert.match(panel, /border: 1px solid var\(--sadim-line\);/);
  // The same on the picture as on the plain page
  assert.doesNotMatch(css, /body\.sadim-image \.sadim-panel/);
  // High contrast: the sheet and the panel in the system's colours, the picture gone
  assert.match(css, /@media \(forced-colors\) \{\s*\.sadim-background \{\s*display: none;/);
  assert.match(css, /@media \(forced-colors\) \{[\s\S]*\.sadim-sheet \{\s*border: 1px solid CanvasText;\s*background: Canvas;/);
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

test("Firefox's wordmark, where content.css draws it, says Sadim and «سديم» in the mark's one colour (home.css hides it on the new tab, whose sheet names Sadim)", () => {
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
  // The card's link opens SShield's pane by its id, the one patches/0185 registers and the one SShield's own panel and
  // the address bar's shield open. A "privacy-" path is not an id, and it left the reader on Settings' first page.
  assert.match(feed, /openPreferences\("sadimShield"\)/);
  assert.doesNotMatch(feed, /openPreferences\("privacy-/);
  assert.match(read("patches/0185-sadim-settings-pages.patch"), /sadimShield: \{[^}]*sadim-shield-pane-header/s);
  for (const file of ["components/sadimshield/content/panel.js", "features/SadimUrlbar.sys.mjs"]) {
    assert.match(read(file), /openPreferences\("sadimShield"\)/, file);
  }
  // The words the owner chose: «حظر» and «المتتبعات»
  const ar = read("homepage/locales/ar/newtab.ftl");
  assert.match(ar, /^sadim-home-shield-blocked = .*المتتبعات.*المحظورة/m);
  assert.match(ar, /^sadim-home-shield-blocked-total = .*المتتبعات المحظورة حتى الآن$/m);
  assert.match(ar, /^sadim-home-shield-description = ما حظره SShield/m);
});

test("the sheet is measured again when the page's middle changes size, not only on a resize", () => {
  const home = read("homepage/lib/SadimHome.mjs");
  assert.match(home, /const sizes = new ResizeObserver\(measureSheet\);\s*sizes\.observe\(sheet\);/);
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
    /canWrite\(name, value, target\) \{\s*return \(\s*isValidSetting\(name, value\) &&\s*!this\.isPrivate\(target\?\.browser\) &&\s*\(Services\.prefs\.getBoolPref\(MENA_PREF, false\) \|\| !SETTINGS\[name\]\.pref\.startsWith\("sadim\.regional\."\)\)\s*\);/
  );
  // One switch and a layout preset, which is a set of them, go through the same rule
  assert.match(feed, /case "set": \{\s*const \{ name, value \} = action\.data;\s*if \(this\.canWrite\(name, value, action\._target\)\) \{/);
  assert.match(
    feed,
    /case "layout": \{[\s\S]*?for \(const \[name, value\] of Object\.entries\(preset\)\) \{\s*if \(this\.canWrite\(name, value, action\._target\)\) \{\s*writeSetting\(name, value\);/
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

test("every request the feed makes has a deadline, a size ceiling and stays on https", () => {
  // S13: without them a stalled or endless answer left a new tab waiting, and a
  // redirect could take the fetch off https.
  const feed = read("homepage/lib/SadimHomeFeed.sys.mjs");
  assert.match(feed, /const FETCH_TIMEOUT_MS = 15 \* 1000;/);
  assert.match(feed, /const FETCH_MAX_BYTES = 4 \* 1024 \* 1024;/);
  // The deadline must not need a window: AbortSignal.timeout() does, and the feed runs in the parent process, so it
  // threw "Could not find window" before the request was made. This test used to assert that exact call and was green
  // while the picture of the day, the weather and the headlines were dead in every build (owner, 2026-12-20).
  const feedCode = feed.replace(/\/\*[\s\S]*?\*\//g, "").replace(/^\s*\/\/.*$/gm, "");
  assert.doesNotMatch(feedCode, /AbortSignal\.timeout/, "a deadline must not need a window");
  assert.match(
    feed,
    /const \{ signal, clear \} = deadline\(FETCH_TIMEOUT_MS, \{ schedule: lazy\.setTimeout, cancel: lazy\.clearTimeout \}\);/,
    "the request takes its deadline, on the parent process's own timers"
  );
  assert.match(feed, /signal,/, "the request carries the signal");
  assert.match(feed, /finally \{\n\s+clear\(\);/, "the timer is cleared whichever way the request ended");
  assert.match(feed, /if \(Number\(response\.headers\.get\("content-length"\)\) > FETCH_MAX_BYTES\)/);
  assert.match(feed, /if \(total > FETCH_MAX_BYTES\)/);
  assert.match(feed, /if \(landed\.protocol !== "https:"\)/);
  // One choke point: the only global fetch() left is the packaged city list,
  // which is a resource: URL on the device, not a request.
  const direct = [...feed.matchAll(/[^.\w]fetch\((?!url|CITIES_URL)/g)];
  assert.deepEqual(direct.map(m => m[0]), [], "the feed reaches the network only through its own fetch()");
});

test("a request deadline works where there is no window, and still aborts", async () => {
  // The behaviour the shape above protects: in the parent process AbortSignal.timeout() throws, so a deadline built
  // on it never reaches the network. deadline() must work with that call made to fail, and must abort a request that
  // never answers.
  const { deadline } = await import("../lib/SadimHomeRules.mjs");
  const real = AbortSignal.timeout;
  AbortSignal.timeout = () => {
    throw new Error("Could not find window");
  };
  try {
    const { signal, clear } = deadline(20);
    assert.equal(signal.aborted, false, "not aborted before the deadline");
    await new Promise(resolve => setTimeout(resolve, 60));
    assert.equal(signal.aborted, true, "the deadline aborts the request");
    clear();
  } finally {
    AbortSignal.timeout = real;
  }
});

test("a hidden new tab draws no minute tick, and coming back draws at once", () => {
  // S-H1: every hidden new tab redrew its clock and prayer cards every minute.
  const page = read("homepage/lib/SadimHome.mjs");
  assert.match(page, /if \(state\.settings && document\.visibilityState === "visible"\) \{\n\s+draw\(\);/);
  const listener = page.slice(page.indexOf('document.addEventListener("visibilitychange"'));
  assert.match(listener, /hello\(\);/, "coming back still tells the feed the tab is visible");
  assert.match(listener, /if \(state\.settings\) \{\n\s+draw\(\);/, "coming back draws at once");
});

test("a failed refresh is a log line, never an unhandled rejection", () => {
  // S-A1: the startup timer, the page's hello and a pref change all fire
  // refresh() without awaiting it.
  const feed = read("homepage/lib/SadimHomeFeed.sys.mjs");
  assert.match(feed, /this\.refresh\(\)\.catch\(e => console\.error\("Sadim home: refresh", e\)\)/, "the startup timer");
  assert.match(feed, /\.then\(changed => changed && this\.broadcast\(\)\)\n\s+\.catch\(e => console\.error\("Sadim home: refresh", e\)\)/, "the page's hello");
  const refresh = feed.slice(feed.indexOf("async refresh("), feed.indexOf("weatherPlan("));
  assert.match(refresh, /try \{/, "refresh() does not catch");
  assert.match(refresh, /catch \(e\) \{\n\s+console\.error\("Sadim home: refresh", e\);\n\s+return false;/, "refresh() returns false when it fails");
  assert.match(feed, /async broadcast\(\) \{\n\s+try \{/, "broadcast() does not catch");
});

test("the new tab has a search box of its own, and the design says so", () => {
  // Owner, 2026-12-20: "a real search box on the new tab". The page draws it, the feed searches with the default
  // engine, and DESIGN.md describes it: a document that said the page has no box would contradict the page.
  assert.match(page, /class: "sadim-search",\n\s+role: "search"/, "the page draws a search form");
  assert.match(page, /send\(\{ kind: "search", query \}\)/, "the box sends the query to the feed");
  const feed = read("homepage/lib/SadimHomeFeed.sys.mjs");
  const search = feed.slice(feed.indexOf('case "search":'), feed.indexOf('case "search":') + 1000);
  assert.match(search, /searchQuery\(action\.data\.query\)/, "the feed cleans the query");
  assert.match(search, /Services\.search\.getDefault\(\)/, "the feed asks for the default engine");
  assert.match(search, /getSubmission\(query, null\)/, "the engine builds the URL");
  assert.match(search, /openTrustedLinkIn\(uri\.spec, "current"\)/, "the search opens in this tab");
  const design = read("docs/DESIGN.md");
  const row = design.slice(design.indexOf("| Search |"), design.indexOf("\n", design.indexOf("| Search |")));
  assert.match(row, /search box, in the middle/, "DESIGN.md's Search row describes the page's box");
  assert.doesNotMatch(design, /the middle has no search box/, "DESIGN.md no longer says the page has none");
  // The box is drawn from the first paint's style sheet, not by Firefox's handoff button, which stays hidden.
  assert.match(css, /body\.activity-stream #root :is\(\.search-wrapper, \.logo-and-wordmark-wrapper\) \{\n\s+display: none;/, "Firefox's handoff box stays hidden");
  assert.match(css, /\.sadim-search \{/, "the box has its own styles");
});

test("the cards are one strip that scrolls, never a second row that pushes the sheet up", () => {
  // Owner, 2026-12-20: the widget strip "must scroll". A wrapped row moved the sheet and cut a column in half.
  const strip = css.slice(css.indexOf(".sadim-cards {"), css.indexOf(".sadim-cards {") + 700);
  assert.match(strip, /flex-wrap: nowrap;/, "one row");
  assert.match(strip, /overflow-x: auto;/, "the strip scrolls");
  assert.match(strip, /scroll-snap-type: x proximity;/, "cards settle one at a time");
  assert.match(strip, /scrollbar-color: transparent transparent;/, "no bar at rest");
  assert.match(css, /\.sadim-cards:is\(:hover, :focus-within\) \{\n\s+scrollbar-color:/, "the bar comes with the pointer");
  assert.match(css, /\.sadim-card \{[\s\S]{0,120}?scroll-snap-align: start;/, "a card is a snap point");
});

test("the sponsors strip draws nothing until a signed document checks out", () => {
  // Owner, dev2, 2026-12-20: a dashboard publishes, the page verifies. Off by default, and never a placeholder.
  const prefs = read("settings/prefs.js");
  for (const pref of ["sadim.home.sponsors.endpoint", "sadim.home.sponsors.cache", "sadim.home.sponsors.key"]) {
    assert.match(prefs, new RegExp(`^pref\\("${pref.replaceAll(".", "\\.")}", ""\\);$`, "m"), `${pref} is empty by default`);
  }
  assert.match(page, /import \{ SPONSOR_LABEL, sponsorsToDraw \} from "\.\/SadimHomeSponsors\.mjs";/);
  const render = page.slice(page.indexOf("async function renderSponsors()"), page.indexOf("function renderCards()"));
  assert.match(render, /sponsorStrip\.hidden = true;[\s\S]*?if \(!document\?\.payload \|\| !document\.key\) \{\s*return;/, "hidden before anything is checked");
  assert.match(render, /await sponsorsToDraw\(document\.payload, document\.signature, document\.key\)/, "verified in the page");
  assert.match(render, /if \(!campaigns\.length\) \{\s*return;/, "an empty or unverified list draws nothing");
  const feed = read("homepage/lib/SadimHomeFeed.sys.mjs");
  assert.match(feed, /const SPONSORS_CACHE_MS = 30 \* 60000;/, "cached for 30 minutes");
  assert.match(feed, /out\.sponsors = await this\.sponsors\(\);/, "the feed carries the document to the page");
  assert.match(feed, /const response = await this\.fetch\(endpoint\);/, "it goes through the bounded fetch, like the weather");
  assert.match(feed, /sponsors: null,/, "a private window gets none");
});

test("every var(--sadim-space-N) the page uses is a step the scale defines", () => {
  // An undefined custom property in a shorthand makes the whole declaration invalid at computed-value time, so it is
  // dropped rather than falling back: .sadim-card's padding named --sadim-space-5, the scale has no step 5, and the
  // tiles shipped with no padding at all (measured in the 2026-12-20 16:41 build: the text sat 2 px from the tile's
  // left edge). Assert the steps, not the declarations.
  const scale = new Set([...css.matchAll(/--sadim-space-(\d+):/g)].map(m => m[1]));
  assert.ok(scale.size >= 8, "the scale");
  const used = [...new Set([...css.matchAll(/var\(--sadim-space-(\d+)/g)].map(m => m[1]))];
  assert.deepEqual(used.filter(n => !scale.has(n)), [], "steps the scale does not define");
});

test("the credit and Customise hold 4.5:1 on a black and a white picture, on the shortcuts' tint", () => {
  // They stand on the picture, not on a tile, so the sheet's ink is the wrong ink for them: on a dark picture the
  // shipped build measured 1.05:1 for Customise and 2.57:1 for the credit. A bare colour cannot hold on both a dark
  // and a white picture, so they take the page's own answer for text on the picture, the shortcuts' tint under white.
  assert.match(css, /--sadim-card-tint: rgb\(10 11 14 \/ 0\.7\);/);
  const start = css.indexOf("body.sadim-image .sadim-sheet-customise,");
  const end = css.indexOf("}", css.indexOf("body.sadim-image .sadim-sheet-credit {", start));
  assert.ok(start > 0 && end > start, "the rule over the picture");
  const tinted = css.slice(start, end);
  assert.match(tinted, /background: var\(--sadim-card-tint\);/);
  assert.match(tinted, /color: #ffffff;/);
  assert.doesNotMatch(tinted, /--sadim-sheet-ink/, "the sheet's ink is right only on the sheet's fill");
  const white = [255, 255, 255];
  for (const picture of [[0, 0, 0], white]) {
    const ground = over(CARD.color, CARD.alpha, picture);
    assert.ok(contrast(white, ground) >= 4.5, `white on the tint over ${picture.join(",")}`);
  }
});
