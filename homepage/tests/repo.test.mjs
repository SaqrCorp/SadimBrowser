/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/. */

// The pieces agree: every string the page asks for exists in English and Arabic, the defaults in settings/prefs.js
// match the rules, every icon the page uses is in lib/icons/, and nothing on the page animates on load.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, existsSync } from "node:fs";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { CARD, SHEET, SADIM_BACKGROUNDS, SETTINGS, contrast } from "../lib/SadimHomeRules.mjs";

const read = path => readFileSync(new URL(`../../${path}`, import.meta.url), "utf8");
const ids = ftl => new Set([...ftl.matchAll(/^([a-zA-Z][a-zA-Z0-9_-]*) *=/gm)].map(m => m[1]));
const en = ids(read("homepage/locales/en-US/newtab.ftl"));
const ar = ids(read("homepage/locales/ar/newtab.ftl"));
const page = read("homepage/lib/SadimHome.mjs");
const feed = read("homepage/lib/SadimHomeFeed.sys.mjs");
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

test("every string the page draws is one it asked the localization system for", () => {
  // t(id) is `strings[id] ?? id`, and `strings` is filled once from STRING_IDS. An id the page draws but never asks
  // for paints as its own name. The list and the calls that draw from it are written apart, so they are checked apart
  // here: on the 2026-12-21 build the customise panel showed "sadim-home-language", "sadim-home-language-note" and the
  // select's "sadim-home-language-ar"/"-en" as those literals in both locales, because the language block drew four
  // ids the list never named (and the picture block five more, which only draw once the ground is Sadim's own).
  const at = page.indexOf("const STRING_IDS = [");
  assert.ok(at > -1, "the page has no STRING_IDS");
  const list = page.slice(at, page.indexOf("\n];", at));
  const asked = new Set([...list.matchAll(/"([a-z0-9-]+)"/g)].map(m => m[1]));
  const prefixes = [...list.matchAll(/`(sadim-home-[a-z-]+)-\$\{/g)].map(m => m[1]);
  const covered = id => asked.has(id) || prefixes.some(p => id.startsWith(`${p}-`));
  const drawn = [...page.matchAll(/t\("(sadim-home-[a-z0-9-]+)"/g)].map(m => m[1]).filter(id => id !== "sadim-home-ready");
  assert.ok(drawn.length > 40, "the page's t() calls were not found");
  for (const id of drawn) {
    assert.ok(covered(id), `${id} is drawn but never asked for, so it paints as its own name`);
  }
  for (const [, prefix] of page.matchAll(/t\(`(sadim-home-[a-z-]+)-\$\{/g)) {
    assert.ok(
      prefixes.includes(prefix) || [...asked].some(id => id.startsWith(`${prefix}-`)),
      `${prefix}-* is drawn but never asked for`
    );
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
  // On by default (owner, 2026-12-21): the block is shown, the sites in it are the reader's own
  assert.match(prefs, /^pref\("browser\.newtabpage\.activity-stream\.feeds\.topsites", true\);$/m);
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

test("every block is a row of the one sheet under the shortcuts, in the page's flow", () => {
  assert.doesNotMatch(css, /\.sadim-background::(before|after)/);
  assert.doesNotMatch(css + page, /sadim-shade|sadim-widgets|sadim-greeting|greetingOf/);
  // Nothing of Sadim's goes into Firefox's search wrapper; the sheet follows the shortcuts in the content column
  assert.doesNotMatch(page, /inner\.before\(/);
  // The shortcuts, then the search pill, then the sheet (dev2.5 row ج3: the arrangement he pointed at)
  assert.match(page, /after\.after\(search\)/);
  assert.match(page, /search\.after\(sheet\)/);
  // In B's order: Today, Where you left off, SShield, prayer times, Headlines
  // The bar's three drawn slots, in the spec's order (shape 1, section 2)
  assert.match(page, /const slots = \[todaySlot\(\), weatherSlot\(\), contentSlot\(\)\]\.filter\(Boolean\);/);
  // The sheet is in the page under the shortcuts and the page scrolls to it (owner, 2026-12-20: "تبقي تحت وانزل
  // اسكرول لها متخلهاش fixed"). Nothing floats over the page any more, so nothing has to be measured to keep the
  // sheet off the shortcuts: the machinery that did it is gone rather than left running.
  assert.doesNotMatch(css, /inset-block-end: var\(--sadim-space-6\)/);
  assert.doesNotMatch(page, /measureSheet|middleBottom|--sadim-sheet-block|--sadim-middle-lift|sadim-sheet-flow/);
  // In the page the sheet takes the window's width up to B's 1060 px, not Firefox's narrow shortcuts column
  // The sheet is sized to the column, never to the window: with the sidebar expanded 100vw is hundreds of pixels wider
  // than the page, and a sheet sized off it runs past the column's inline end (owner's report, 2026-12-21).
  assert.match(css, /--sadim-sheet-width: min\(var\(--sadim-sheet-inline\), calc\(100vw - 2 \* var\(--sadim-space-6\)\), calc\(100% - 2 \* var\(--sadim-space-6\)\)\);/);
  // Widths are the column's, never the window's. Heights may stay on the viewport: the column has no definite height,
  // so a percentage height there resolves to the content and the sheet stops being anchored to the bottom.
  // Both terms, every time: the window's and the column's, the smaller winning. The window's guards the column that is
  // wider than the viewport (dev2.5 row ج3); the column's guards the sidebar that takes space (2026-12-21).
  assert.match(css, /inline-size: min\(480px, calc\(100vw - 2 \* var\(--sadim-space-4\)\), calc\(100% - 2 \* var\(--sadim-space-6\)\)\);/);
  assert.match(css, /inline-size: min\(384px, calc\(100vw - 2 \* var\(--sadim-space-6\)\), calc\(100% - 2 \* var\(--sadim-space-6\)\)\);/);

  assert.match(css, /--sadim-sheet-inline: 1060px;/);
  // Firefox's row for the hidden mark goes, so two rows of shortcuts clear the sheet at 1366 by 768
  assert.match(css, /body\.activity-stream #root \.nova-enabled\.logo-in-content \.content \{\s*grid-row: 2 \/ span 2;/);
  // The band above the shortcuts is closed (Brave comparison, 2026-12-21): 22vh of empty picture put the eye on the
  // picture before the tiles
  assert.match(css, /padding-block-start: max\(var\(--sadim-space-12\), 7vh\);/);
  // The closing space is the smaller of the design's 64 px and 3vh: a fixed 64 px put the document 19 px past an 830
  // viewport and the page scrolled (owner's rule, 2026-12-21: the page fits, it does not scroll).
  assert.match(css, /padding-block-end: min\(var\(--sadim-space-16\), 3vh\);/);
  // The shortcuts sit on his drawing with no slab behind them (dev2.5 row ج3)
  assert.match(css, /section\.top-sites > \.top-sites-list-wrapper \{\s*box-sizing: border-box;[^}]*background: none;/);
  // A narrow page never scrolls sideways: Firefox's side columns, empty but for its hidden mark, take no room, then
  // the shortcuts go three a row
  assert.match(css, /@media \(max-width: 705px\) \{\s*body\.activity-stream #root \.nova-enabled\.container:not\(:has\(> aside > :not\(\.logo-and-wordmark-wrapper\)\)\) \{\s*grid-template-columns: 0 minmax\(0, 1fr\) 0;/);
  assert.match(css, /@media \(max-width: 667px\) \{\s*body\.activity-stream #root \.nova-enabled \.top-sites-list \{\s*grid-template-columns: repeat\(3, auto\);/);
});

test("the tiles clear the frame, Customise sits in the row, and the page can change its language", () => {
  // The drawing's frame does not move; the tiles' offset inside it does (Brave comparison, 2026-12-21)
  assert.match(css, /body\.sadim-image #root main\.content section\.top-sites \{\s*margin-block-start: var\(--sadim-space-4\);/);
  // Customise is the row's last item and takes the row's own middle, so it reads with the cards rather than above them
  assert.match(css, /\.sadim-sheet-customise \{[^}]*align-self: center;/);
  // The focus ring and a link follow the ground too, for the same reason
  assert.match(css, /& body\.sadim-image \{[^}]*--sadim-focus: #899caf;/);
  assert.match(css, /& body\.sadim-image \{[^}]*--sadim-accent: #a795c1;/);
  // A tile's hover and focus are the same on the drawing in either window scheme: the tint followed the ground, not the
  // window, because the drawing is dark in both and 6% black on it was no change at all (state check, 2026-12-21)
  assert.match(css, /body\.sadim-image #root \.top-sites-list:not\(\.dnd-active\) \.top-site-outer:is\(:hover, :focus-within, \.active\) \{\s*background: rgb\(255 255 255 \/ 0\.12\);/);
  // The interface language is the page's own select, offering the two languages the build has strings for, and it
  // writes the pref the first run writes (dev2.5 row خ1)
  assert.match(page, /select\(\s*"sadim-language",\s*t\("sadim-home-language"\),/);
  assert.match(page, /\["en-US", t\("sadim-home-language-en"\)\],\s*\["ar", t\("sadim-home-language-ar"\)\],/);
  assert.match(page, /value => send\(\{ kind: "language", value \}\)/);
  assert.match(feed, /const LANGUAGE_PREF = "intl\.locale\.requested";/);
  assert.match(feed, /const LANGUAGES = \["en-US", "ar"\];/);
  // A page cannot ask for a language the build has no strings for, and nothing is written when it asks for one
  assert.match(feed, /if \(LANGUAGES\.includes\(value\)\) \{\s*Services\.prefs\.setStringPref\(LANGUAGE_PREF, value\);/);
});

test("the bar: the slots in one row, a rule between each pair, Customise last, the credit as its own second line", () => {
  // Hidden from the first paint, with the bar Firefox draws across the top for its search box once the page scrolls
  assert.match(css, /body\.activity-stream #root :is\(\.search-wrapper, \.logo-and-wordmark-wrapper\) \{\s*display: none;/);
  assert.match(css, /body\.activity-stream #root \.nova-outer-wrapper\.stuck-search::before \{\s*content: none;/);
  // One surface: the row of slots and the credit, and nothing above them (no letterhead, no head row)
  assert.match(page, /const sheet = el\("section", \{ class: "sadim-sheet sadim-bar" \}, sponsorStrip, barRow, sheetFoot\);/);
  assert.doesNotMatch(page, /sadim-sheet-head|sadim-sheet-spring/);
  assert.doesNotMatch(css, /\.sadim-sheet-mark \{|\.sadim-sheet-name \{/);
  // Each slot is its own card, and Customise is the last thing in the row (dev2.5 row ج3)
  assert.match(page, /for \(const node of slots\) \{\s*barRow\.append\(el\("div", \{ class: "sadim-card" \}, node\)\);\s*\}/);
  assert.match(page, /sheetFoot\.append\(customise\);/);
  assert.doesNotMatch(page, /sadim-rule/);
  // The credit on one line, cut with an ellipsis; the whole of it in the tooltip
  // A licence credit is never cut: it wraps rather than ending in an ellipsis (owner's report, 2026-12-21)
  assert.match(css, /\.sadim-sheet-credit \{[^}]*white-space: normal;/);
  assert.match(css, /\.sadim-sheet-credit \{[^}]*overflow-wrap: anywhere;/);
  assert.match(page, /credit\.title = credit\.textContent;/);
  // One control on first sight: Customise, which opens the panel; none in a private or Tor window
  assert.match(page, /"aria-haspopup": "dialog",\s*"aria-expanded": "false",\s*onclick: \(\) => openPanel\(\),/);
  assert.match(page, /customise\.hidden = !!state\.private;/);
  // Focused is the page with nothing on it but the search box and the shortcuts, as the owner wrote it
  assert.match(page, /sheet\.hidden = !slots\.length && layoutOf\(state\.settings\) === "focused";/);
});

test("the bar is the only surface: the tokens it stands on, and no slot with a fill, a line or corners of its own", () => {
  const hex = c => `#${c.map(v => v.toString(16).padStart(2, "0")).join("")}`;
  const { light, dark } = SHEET;
  for (const [suffix, key] of [["", "fill"], ["-plain", "plain"], ["-text", "text"], ["-secondary", "secondary"]]) {
    assert.match(css, new RegExp(`--sadim-home-sheet${suffix}: light-dark\\(${hex(light[key])}, ${hex(dark[key])}\\);`), key);
  }
  assert.match(css, new RegExp(`--sadim-focus: light-dark\\(${hex(light.focus)}, ${hex(dark.focus)}\\);`));
  // Glass was refused with the rest of Firefox's new-tab styling; the owner asked for it by name on 2026-12-21 ("he
  // called ours transparent shit and said that is why it looks cheap"): the cards blur the picture behind them now,
  // and the plate behind the text stays for contrast. Everything else in that list is still refused.
  assert.match(css, /backdrop-filter: blur\(20px\) saturate\(1\.1\);/);
  assert.doesNotMatch(css, /--sadim-glass|--sadim-home-search|--sadim-home-card|content-search-handoff-ui/);
  // Anchored on a newline, so ".sadim-sheet {" is the sheet's own rule and not the tail of ".sadim-page > .sadim-sheet {"
  const ruleOf = selector => css.slice(css.indexOf(`\n${selector} {`), css.indexOf("}", css.indexOf(`\n${selector} {`)));
  // The bar is the surface: one fill, one radius, one padding, and no line round it
  const bar = ruleOf(".sadim-sheet");
  assert.match(bar, /background: var\(--sadim-sheet-fill\);/);
  assert.match(bar, /border-radius: var\(--sadim-radius-sheet\);/);
  assert.match(bar, /padding: var\(--sadim-space-4\) var\(--sadim-space-6\);/);
  assert.doesNotMatch(bar, /\bborder(?!-radius)[a-z-]*:/);
  assert.doesNotMatch(bar, /box-shadow|gradient/);
  assert.match(css, /body\.activity-stream:not\(\.sadim-image\) \.sadim-sheet \{\s*--sadim-sheet-fill: var\(--sadim-home-sheet-plain\);/);
  // A slot paints nothing: the bar behind it is the surface (shape 1, section 2)
  const slotRule = ruleOf(".sadim-slot");
  assert.doesNotMatch(slotRule, /background:|border-radius:|\bborder(?!-radius)[a-z-]*:/);
  // The cards are the surface now (dev2.5 row ج3): the tint the ground shows through, the card's radius, and the row
  // scrolls sideways instead of wrapping
  const card = ruleOf(".sadim-card");
  assert.match(card, /background: var\(--sadim-card-tint\);/);
  assert.match(card, /border-radius: var\(--sadim-radius-card\);/);
  assert.doesNotMatch(css, /\.sadim-card-resume \{/);
  // The row's floor keeps the bar's height when a slot comes or goes
  assert.match(css, /\.sadim-bar-row \{[^}]*min-block-size: 60px;/);
  // The gutter between the cards, and the row that scrolls rather than wrapping
  assert.match(css, /\.sadim-bar-row \{[^}]*gap: var\(--sadim-space-4\);/);
  // The row does not scroll: the owner refused it by name on 2026-12-21 (a box round Brave's news card and "no" over
  // ours). The cards fit the column or take another row.
  assert.doesNotMatch(css, /\.sadim-bar-row \{[^}]*overflow-x: auto;/);
  assert.match(css, /\.sadim-bar-row \{[^}]*flex-wrap: wrap;/);
  assert.doesNotMatch(css, /\.sadim-rule \{/);
  // The sheet's text at the frame's 13 px, 15 px in Arabic
  assert.match(css, /--sadim-type-card: 13px;/);
  assert.match(css, /:root:dir\(rtl\) \{[^}]*--sadim-type-card: 15px;/);
  // The slot's label is quiet and its line is one line
  assert.match(css, /\.sadim-slot \.k \{[^}]*color: var\(--sadim-sheet-ink-secondary\);/);
  assert.match(css, /\.sadim-slot \.sadim-line \{[^}]*white-space: nowrap;/);
  // 609 px and under: the content slot goes so the bar stays one row, and Customise is the icon alone
  // At 609 px and under the row scrolls rather than dropping a card (dev2.5 row ج3): nothing is hidden, the gutter
  // narrows and the cards' padding with it
  assert.doesNotMatch(css, /\.sadim-slot-content \{\s*display: none;/);
  assert.match(css, /@media \(max-width: 609px\) \{[\s\S]*?\.sadim-card \{\s*padding: var\(--sadim-space-2\) var\(--sadim-space-3\);/);
  assert.match(css, /@media \(max-width: 609px\) \{[\s\S]*?\.sadim-sheet-customise span:not\(\.sadim-icon\) \{\s*display: none;/);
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
  // The bar has room for one line: the newest item's title, its site or when, and the shipped click
  assert.match(page, /const item = items\[0\];/);
  assert.match(page, /el\("span", \{ class: "sadim-resume-title", dir: "auto", text: item\.title \}\)/);
  assert.match(page, /item\.kind === "later" \? t\("sadim-home-resume-later"\) : when\(item\.at\)/);
  assert.match(feed, /PlacesUtils\.favicons\.getFaviconForPage\(/);
  assert.match(page, /toggle\("sadim-toggle-resume"/);
});

test("the shortcuts keep the tint on the picture, the page's ground in each scheme; the customise panel is a plain surface with one line, no shadow", () => {
  assert.match(css, new RegExp(`--sadim-card-tint: light-dark\\(rgb\\(${CARD.light.color.join(" ")} / ${CARD.light.alpha}\\), rgb\\(${CARD.dark.color.join(" ")} / ${CARD.dark.alpha}\\)\\);`));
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
  assert.match(page, /const figure = formatNumber\(week\.blocked, locale, digits\(\)\);/);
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

test("the sponsors strip draws nothing until a signed document checks out", () => {
  // Owner, dev2, 2026-12-20: a dashboard publishes, the page verifies. Off by default, and never a placeholder.
  const prefs = read("settings/prefs.js");
  for (const pref of ["sadim.home.sponsors.endpoint", "sadim.home.sponsors.cache", "sadim.home.sponsors.key"]) {
    assert.match(prefs, new RegExp(`^pref\\("${pref.replaceAll(".", "\\.")}", ""\\);$`, "m"), `${pref} is empty by default`);
  }
  assert.match(page, /import \{ SPONSOR_LABEL, sponsorsToDraw \} from "\.\/SadimHomeSponsors\.mjs";/);
  const sponsorsAt = page.indexOf("async function renderSponsors()");
  const render = page.slice(sponsorsAt, page.indexOf("function render(", sponsorsAt));
  assert.match(render, /sponsorStrip\.hidden = true;[\s\S]*?if \(!document\?\.payload \|\| !document\.key\) \{\s*return;/, "hidden before anything is checked");
  assert.match(render, /await sponsorsToDraw\(document\.payload, document\.signature, document\.key\)/, "verified in the page");
  assert.match(render, /if \(!campaigns\.length\) \{\s*return;/, "an empty or unverified list draws nothing");
  const feed = read("homepage/lib/SadimHomeFeed.sys.mjs");
  assert.match(feed, /const SPONSORS_CACHE_MS = 30 \* 60000;/, "cached for 30 minutes");
  assert.match(feed, /out\.sponsors = await this\.sponsors\(\);/, "the feed carries the document to the page");
  assert.match(feed, /const response = await this\.fetch\(endpoint\);/, "it goes through the bounded fetch, like the weather");
  assert.match(feed, /sponsors: null,/, "a private window gets none");
});

test("the search field has an edge on a plain page, in both themes", () => {
  // A white field on the plain page is 1.06:1 in the light theme: it had no boundary at all, so on a plain new tab the
  // search box read as a hole rather than a field (owner, 2026-12-20). Assert the measured contrast, not the words.
  const edge = css.match(/--sadim-search-edge:\s*(#[0-9a-f]{6});/i);
  assert.ok(edge, "the edge token");
  const rgb = [1, 3, 5].map(i => parseInt(edge[1].slice(i, i + 2), 16));
  const plain = css.match(/--sadim-home-sheet-plain:\s*light-dark\((#(?:[0-9a-f]{6})),\s*(#(?:[0-9a-f]{6}))\);/i);
  assert.ok(plain, "the plain page's two tones");
  for (const tone of [plain[1], plain[2]]) {
    const ground = [1, 3, 5].map(i => parseInt(tone.slice(i, i + 2), 16));
    assert.ok(contrast(rgb, ground) >= 3, `the edge on ${tone}`);
  }
  assert.match(css, /\.sadim-search \{[^}]*border: 1px solid var\(--sadim-search-edge\);/, "the field uses it");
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

test("the credit and Customise stand on the bar's fill, and hold 4.5:1 in both themes", () => {
  // Shape 1 moved them inside the bar (owner, 2026-12-20): no text on the bare picture any more, so the bar's own ink is
  // the right ink and the shortcuts' tint under white is no longer needed for them.
  assert.match(page, /const sheet = el\("section", \{ class: "sadim-sheet sadim-bar" \}, sponsorStrip, barRow, sheetFoot\);/);
  assert.doesNotMatch(css, /body\.sadim-image \.sadim-sheet-credit \{/);
  assert.doesNotMatch(css, /body\.sadim-image \.sadim-sheet-customise \{/);
  const { light, dark } = SHEET;
  for (const [name, theme] of [["light", light], ["dark", dark]]) {
    assert.ok(contrast(theme.text, theme.fill) >= 4.5, `the bar's ink on its fill, ${name}`);
    assert.ok(contrast(theme.secondary, theme.fill) >= 4.5, `the credit's grey on the bar's fill, ${name}`);
  }
});

test("each of Sadim's drawings ships as the owner drew it", () => {
  // His drawings are the ground in both schemes (dev2.5 row ف14). 7d6257b replaced each one with a light and a dark
  // copy written from tokens.css, and the light copy kept none of his four colours: a white ground, his windows at
  // 0.012 opacity, the drawing gone. The shipped file is his file, byte for byte, so this is a comparison and not a
  // contrast: nothing may rewrite a colour of his, in either scheme.
  for (const drawing of SADIM_BACKGROUNDS) {
    const name = `${drawing}.svg`;
    assert.equal(read(`homepage/lib/${name}`), read(`brand/sadim/${name}`), `${name} is not the owner's drawing`);
  }
});

test("the dates wrap instead of being cut mid-word (row ف4)", () => {
  // The Arabic date is longer than the English one and the sheet has room for it: 34ch cut «الاثنين، ٢١ ديسمبر ٢٠٢٦»
  // to «الاثنين، ٢١ دير…». Each date wraps now, and the column keeps a ceiling but a wider one.
  const block = css.match(/\.sadim-slot \.sadim-dates > bdi \{([^}]*)\}/)[1];
  assert.doesNotMatch(block, /text-overflow: ellipsis/);
  assert.doesNotMatch(block, /white-space: nowrap/);
  assert.match(css, /\.sadim-slot \.sadim-dates \{[^}]*max-inline-size: 40ch;/);
});

test("a Latin run inside an Arabic sentence is isolated (row ف3)", () => {
  // FSI ... PDI round the Latin piece, so the sentence keeps its own direction and the name keeps its own. Without it
  // an engine's name and "SShield" jump to the wrong end of the line and a Latin place pulls the sentence apart
  // (owner, 2026-12-21: «Boardman ضباب م°C»). The weather line isolates its own two Latin pieces where it is built.
  const arText = read("homepage/locales/ar/newtab.ftl");
  const value = id => arText.match(new RegExp(`^${id} = (.*)$`, "m"))?.[1] ?? "";
  for (const id of ["sadim-home-search-placeholder", "sadim-home-search-placeholder-brand", "sadim-home-credit-by"]) {
    assert.match(value(id), /\u2068[\s\S]*\u2069/, `${id} carries a Latin run without an isolate`);
  }
  assert.match(value("sadim-home-shield-open"), /\u2068SShield\u2069/, "SShield in an Arabic sentence is not isolated");
  assert.match(page, /place: isolate\(place\)/, "the weather line's place is not isolated");
  assert.match(page, /temp: isolate\(temperature\(w\.temp\)\)/, "the weather line's temperature is not isolated");
});

test("Sadim's own three backgrounds ship with the page, each one a full-frame drawing", () => {
  // The page points at chrome://newtab/content/sadim/<name>, which is homepage/lib/<name> copied in by
  // scripts/apply.sh: a file that is renamed or not copied is a new tab with no ground at all.
  assert.equal(SADIM_BACKGROUNDS.length, 3);
  for (const drawing of SADIM_BACKGROUNDS) {
    const name = `${drawing}.svg`;
    const svg = read(`homepage/lib/${name}`);
    assert.match(svg, /^<svg xmlns="http:\/\/www\.w3\.org\/2000\/svg" viewBox="0 0 1920 1080"/, name);
    assert.doesNotMatch(svg, /href="http|<image/, `${name} fetches nothing`);
  }
  // And they are the owner's files, not copies someone edited: the script compares them with brand/sadim/backgrounds.
  const check = spawnSync(process.execPath, ["scripts/make-home-backgrounds.mjs", "--check"], {
    cwd: fileURLToPath(new URL("../../", import.meta.url)),
    encoding: "utf8",
  });
  assert.equal(check.status, 0, `the backgrounds differ from the generator's output:\n${check.stderr || check.stdout}`);
  // The page draws them, and the flat placeholder is no longer what it falls back to
  assert.match(page, /import \{[^}]*sadimBackgroundFor/);
  assert.match(page, /url = state\.image\?\.url \?\? sadimGround\(s\.sadimPicture\);/);
  assert.match(page, /\} else if \(s\.background === "sadim"\) \{\s*url = sadimGround\(s\.sadimPicture\);/);
  assert.doesNotMatch(page, /ground\.avif/);
});
