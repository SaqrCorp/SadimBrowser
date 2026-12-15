/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/. */

// The pieces agree: every string the page asks for exists in English and Arabic, the defaults in settings/prefs.js
// match the rules, every icon the page uses is in lib/icons/, and nothing on the page animates on load.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, existsSync } from "node:fs";
import { CARD, SETTINGS, SHADE, contrast, dayToneOf } from "../lib/SadimHomeRules.mjs";

const read = path => readFileSync(new URL(`../../${path}`, import.meta.url), "utf8");
const ids = ftl => new Set([...ftl.matchAll(/^([a-zA-Z][a-zA-Z0-9_-]*) *=/gm)].map(m => m[1]));
const en = ids(read("homepage/locales/en-US/newtab.ftl"));
const ar = ids(read("homepage/locales/ar/newtab.ftl"));
const page = read("homepage/lib/SadimHome.mjs");
const feed = read("homepage/lib/SadimHomeFeed.sys.mjs");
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
  // By default the Sadim mark shows above the search box, and nothing shows under it: the shortcuts are off.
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

test("no animation but the panel's and the engine menu's 150 ms opening, the switches' 150 ms chevron and 100 ms hover colours, none with reduced motion", () => {
  // One gradient only: the soft shade behind the mark and the greeting (owner, 2026-12-11; row I22)
  assert.doesNotMatch(css.replace("radial-gradient(closest-side, var(--sadim-shade) 70%, transparent)", ""), /@keyframes|animation|box-shadow:\s*[^n]|gradient|scale\(/);
  const transitions = [...css.matchAll(/transition:([^;]+);/g)].map(m => m[1].trim());
  assert.deepEqual(transitions.filter(t => t !== "none"), [
    "rotate 150ms ease-out",
    // Hover and focus change colour only (docs/DESIGN.md, Motion)
    "background-color 100ms ease-out, color 100ms ease-out",
    "opacity 150ms ease-out, translate 150ms ease-out",
    "opacity 150ms ease-out, translate 150ms ease-out",
  ]);
  assert.match(css, /@media \(prefers-reduced-motion: no-preference\) \{\s*\.sadim-switch \.sadim-icon \{\s*transition: rotate 150ms/);
  assert.match(css, /@media \(prefers-reduced-motion: no-preference\) \{\s*:is\([^)]*\) \{\s*transition: background-color 100ms/);
  assert.match(css, /@media \(prefers-reduced-motion: no-preference\) \{\s*\.sadim-panel\.sadim-open \{\s*transition/);
  assert.match(css, /@media \(prefers-reduced-motion: no-preference\) \{\s*\.sadim-engine-menu\.sadim-open \{\s*transition/);
});

test("the search box's engine button is a menu button, hidden in private windows, and its icons come only as data:", () => {
  assert.match(page, /"aria-haspopup": "menu"/);
  assert.match(page, /role: "menuitemradio"/);
  assert.match(feed, /news: null,\s*engines: \[\],\s*defaultId: null,/);
  assert.match(feed, /case "engine": \{[^}]*this\.isPrivate\(/);
  assert.match(feed, /engineIconPlan\(/);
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
  // The fixture that replaces Nour's answer is read only on the test update channel (pull request and hand builds).
  assert.match(feed, /const TEST_CHANNEL = AppConstants\.MOZ_UPDATE_CHANNEL == "test";/);
  assert.match(feed, /const fixture = TEST_CHANNEL \? Services\.prefs\.getStringPref\(HERE_FIXTURE_PREF, ""\) : "";/);
});

test("markets come from Nour beside the news: only with News on, regional only when asked, none in private", () => {
  assert.match(feed, /s\.news \? this\.refreshMarkets\(s\) : false,/);
  assert.match(feed, /new URL\(MARKETS_PATH, endpoint\)/);
  assert.match(feed, /const MARKETS_PATH = "\/api\/v1\/markets";/);
  assert.match(feed, /if \(s\.marketsRegional\) \{\s*url\.searchParams\.set\("regional", "1"\);/);
  assert.match(feed, /engines: \[\],\s*defaultId: null,\s*markets: null,\s*\};/);
  assert.match(feed, /out\.news = this\.news;\s*out\.markets = this\.markets;/);
  assert.match(page, /const on = s\.news && !state\.private;/);
  assert.match(page, /const markets = on \? state\.markets \?\? \[\] : \[\];/);
  assert.match(read("settings/prefs.js"), /^pref\("sadim\.regional\.markets\.enabled", false\);$/m);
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

test("the style sheet's shade and tints are the ones the contrast test checks: no tint over the whole picture, no glow, no blur", () => {
  assert.match(css, new RegExp(`--sadim-shade: rgb\\(${SHADE.color.join(" ")} / ${SHADE.alpha}\\);`));
  assert.match(css, new RegExp(`--sadim-card-tint: rgb\\(${CARD.color.join(" ")} / ${CARD.alpha}\\);`));
  assert.match(css, new RegExp(`--sadim-card-text-secondary: rgb\\(255 255 255 / ${CARD.secondary}\\);`));
  assert.doesNotMatch(css, /\.sadim-background::(before|after)/);
  assert.doesNotMatch(css, /radial-gradient/);
  // Wasl has no glass: the round 2 blur on the clock and weather cards went with them (round 3)
  assert.doesNotMatch(css, /backdrop-filter: blur/);
  // On the picture the day's words sit on one panel of the card tint, and the credit on the tint too
  assert.match(css, /body\.sadim-image \.sadim-hero-panel \{[^}]*background: var\(--sadim-card-tint\);\s*color: #ffffff;/);
  assert.match(css, /\.sadim-credit \{[^}]*background: var\(--sadim-card-tint\);\s*color: #ffffff;/);
});

test("the day's frame is at the top: the greeting, the time, the date and the weather, the picture or the hour's tone, and the credit", () => {
  const rule = selector => css.slice(css.indexOf(`${selector} {`), css.indexOf("}", css.indexOf(`${selector} {`)));
  const hero = rule(".sadim-hero");
  assert.match(hero, /min-block-size: var\(--sadim-hero\);/);
  assert.match(hero, /border-radius: var\(--sadim-radius-card\);/);
  assert.match(hero, /background: var\(--sadim-hero-tone\);/);
  assert.doesNotMatch(hero, /border:/);
  assert.match(css, /--sadim-hero: clamp\(232px, 36vh, 400px\);/);
  // In the page: the picture, then the greeting first in reading order, then the day, then the credit, before Firefox's page
  assert.match(page, /el\("section", \{ class: "sadim-hero" \}, background, heroPanel, credit\)/);
  assert.match(page, /el\("div", \{ class: "sadim-hero-panel" \}, greetBlock, clock\)/);
  assert.match(page, /app\.before\(hero\)/);
  assert.match(page, /box\.after\(switches\)/);
  // The credit is always shown with the picture of the day, never behind a button
  assert.match(page, /credit\.hidden = !image;/);
  assert.doesNotMatch(page, /sadim-credit-button|toggleCredit/);
  // The picture is framed: nothing is fixed behind the whole page
  assert.doesNotMatch(rule(".sadim-background"), /position: fixed/);
  // The plain tone follows the hour, four of them
  assert.match(page, /hero\.dataset\.tone = dayToneOf\(hour\);/);
  // No physical left or right anywhere: logical properties only
  assert.doesNotMatch(css, /\b(margin|padding|inset)-(left|right)\b|\b(left|right):/);
  for (const [name, value] of Object.entries({ "radius-card": "24px", "card-big": "28px", "card-sub": "14px", search: "584px", "type-hero": "40px", "hero-time": "56px" })) {
    assert.match(css, new RegExp(`--sadim-${name}: ${value};`), name);
  }
});

test("each of the frame's plain tones carries its words: ink 13:1 or more, secondary words 7:1 or more, light and dark", () => {
  const rgb = hex => [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16));
  const pair = name => css.match(new RegExp(`--sadim-${name}: light-dark\\((#[0-9a-f]{6}), (#[0-9a-f]{6})\\);`)).slice(1).map(rgb);
  const [ink, inkDark] = pair("hero-ink");
  const [secondary, secondaryDark] = pair("hero-secondary");
  const tones = [...new Set([0, 6, 13, 19, 23].map(dayToneOf))];
  assert.deepEqual(tones, ["night", "morning", "afternoon", "evening"]);
  for (const tone of tones) {
    const [light, dark] = css
      .match(new RegExp(`\\.sadim-hero\\[data-tone="${tone}"\\] \\{\\s*--sadim-hero-tone: light-dark\\((#[0-9a-f]{6}), (#[0-9a-f]{6})\\);`))
      .slice(1)
      .map(rgb);
    assert.ok(contrast(ink, light) >= 13, `${tone} light`);
    assert.ok(contrast(inkDark, dark) >= 13, `${tone} dark`);
    assert.ok(contrast(secondary, light) >= 7, `${tone} light secondary`);
    assert.ok(contrast(secondaryDark, dark) >= 7, `${tone} dark secondary`);
  }
});

test("SShield and your sites sit side by side under the search box and what its switches open, cards on a tone", () => {
  const protection = css.slice(css.indexOf(".sadim-protection {"), css.indexOf("}", css.indexOf(".sadim-protection {")));
  assert.match(protection, /grid-template-columns: repeat\(auto-fit, minmax\(min\(100%, var\(--sadim-column\)\), 1fr\)\);/);
  assert.match(protection, /align-items: stretch;/);
  assert.match(page, /el\("div", \{ class: "sadim-protection" \}, shieldBlock, sitesBlock\)/);
  // The news first, where its switch opens it, then the cards and the protection blocks
  assert.match(page, /after\.after\(news, cards, protection\)/);
  // The blocks: a tone, no line, the card radius
  const block = css.slice(css.indexOf(".sadim-block {"), css.indexOf("}", css.indexOf(".sadim-block {")));
  assert.match(block, /background: var\(--sadim-tone\);/);
  assert.match(block, /border-radius: var\(--sadim-radius-card\);/);
  assert.doesNotMatch(block, /border:/);
});

test("the protection blocks act: turn on, check for updates, turn a site back on, open Settings or the report; none in private", () => {
  for (const op of ["on", "check", "settings", "resume"]) {
    assert.match(feed, new RegExp(`op === "${op}"`), op);
  }
  assert.match(feed, /case "shield": \{\s*\/\/[^\n]*\n\s*if \(this\.isPrivate\(action\._target\?\.browser\)\)/);
  // A site is turned back on only if the page was shown it as off, by its stored principal
  assert.match(feed, /this\.exceptionPrincipals\.get\(site\)/);
  assert.match(feed, /lazy\.SadimShield\.resumeSite\(principal\)/);
  // Private windows get no protection state, and their decisions are never counted
  assert.match(feed, /protection: null,\s*weather: null,\s*here: null,\s*news: null,\s*engines: \[\],/);
  assert.match(feed, /privateBrowsingId > 0/);
  // The ledger stays in the profile; clearing history clears today's sites
  assert.match(feed, /PathUtils\.join\(PathUtils\.profileDir, LEDGER_FILE\)/);
  assert.match(feed, /browser:purge-session-history/);
});

test("the search box is Nour's: 52 px, fully round, focus a 2 px steel line with no glow", () => {
  const content = read("theme/toolkit/themes/shared/sadim/content.css");
  assert.match(content, /--content-search-handoff-ui-border-radius: 26px;/);
  assert.match(content, /:is\(content-search-handoff-ui, \.search-inner-wrapper\) \{\s*block-size: 52px;/);
  assert.match(content, /--content-search-handoff-ui-border-width: 1px;/);
  assert.match(content, /--content-search-handoff-ui-fakefocus-border-color: var\(--sadim-focus, light-dark\(#3a5a7a, #899caf\)\);/);
  assert.match(content, /--content-search-handoff-ui-fakefocus-box-shadow-inner: transparent;/);
  // Focused, the line is 2 px (owner, 2026-12-15)
  assert.match(content, /\.search-wrapper content-search-handoff-ui\[fakefocus\] \{\s*--content-search-handoff-ui-border-width: 2px;/);
  assert.match(css, /--content-search-handoff-ui-fakefocus-border-color: #3a5a7a;/);
});

test("the search box's resting line is 3:1 or more against the plain page and the box, light and dark", () => {
  const content = read("theme/toolkit/themes/shared/sadim/content.css");
  const rgb = hex => [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16));
  const [light, dark] = content
    .match(/--content-search-handoff-ui-unfocused-border-color: light-dark\((#[0-9a-f]{6}), (#[0-9a-f]{6})\);/)
    .slice(1)
    .map(rgb);
  for (const [line, page, box] of [
    [light, "#ffffff", "#ffffff"],
    [dark, "#18191c", "#222328"],
  ]) {
    assert.ok(contrast(line, rgb(page)) >= 3);
    assert.ok(contrast(line, rgb(box)) >= 3);
  }
});

test("the new tab's wordmark shows in both languages, plain: Sadim and «سديم» in the mark's one colour, never hidden", () => {
  const content = read("theme/toolkit/themes/shared/sadim/content.css");
  assert.match(content, /\.logo-and-wordmark \.wordmark::before \{\s*content: "Sadim";\s*color: var\(--newtab-wordmark-color\);/);
  assert.match(content, /:root:lang\(ar\) body\.activity-stream \.logo-and-wordmark \.wordmark::before \{\s*content: "سديم";/);
  assert.match(content, /--newtab-wordmark-color: light-dark\(#000000, #ffffff\);/);
  assert.doesNotMatch(content, /activity-stream[^{]*\.wordmark \{\s*display: none;/);
});

test("the private window's page has the lifted gradient mark and no wordmark (internal identity notes row I30)", () => {
  const content = read("theme/toolkit/themes/shared/sadim/content.css");
  assert.match(content, /:root\.private \.logo-and-wordmark \.wordmark \{\s*display: none;/);
  const hidden = [...content.matchAll(/([^{}]*)\.wordmark \{\s*display: none;/g)].map((m) => m[1].trim());
  assert.deepEqual(hidden, [":root.private .logo-and-wordmark"]);
  assert.match(content, /:root\.private \.logo-and-wordmark \.logo \{\s*background: url\("chrome:\/\/global\/skin\/sadim\/sadim-mark-dark\.svg"\)/);
});

test("the Arabic search box says «ابحث في نور أو أدخل عنوانًا»", () => {
  const ftl = read("l10n/ar/browser/browser/newtab/newtab.ftl");
  assert.match(ftl, /^newtab-search-box-handoff-text = ابحث في \{ \$engine \} أو أدخل عنوانًا$/m);
  assert.match(ftl, /^    \.placeholder = ابحث في \{ \$engine \} أو أدخل عنوانًا$/m);
  assert.doesNotMatch(ftl, /ابحث بـ/);
});

test("Shortcuts and News are buttons that say open or closed, name their section and turn a chevron", () => {
  const page = read("homepage/lib/SadimHome.mjs");
  assert.match(page, /"button",\s*\{\s*class: "sadim-switch",\s*type: "button",\s*id,\s*"aria-expanded": "false",\s*"aria-controls": controls,/);
  // Made once; a state only changes what they say, so the clicked button keeps focus
  assert.match(page, /newsSwitch\.setAttribute\("aria-expanded", String\(!!state\.settings\.news\)\);/);
  assert.match(page, /icon\("chevron-down"\)/);
  assert.match(page, /const news = el\("section", \{ class: "sadim-news", id: "sadim-news" \}\);/);
  assert.match(page, /shortcuts\.id = SHORTCUTS_ID;/);
  assert.doesNotMatch(page, /aria-pressed/);
  assert.match(css, /\.sadim-switch\[aria-expanded="true"\] \{\s*--sadim-turn: 180deg;/);
  assert.doesNotMatch(css, /\.sadim-switch:dir\(rtl\) \.sadim-icon/);
});

test("News opens in place: shown before the parent answers, a note while the stories come, and no block redrawn that did not change", () => {
  // The switch and the panel's toggle both show the news at once, then tell the parent
  const showNews = page.slice(page.indexOf("function showNews("), page.indexOf("}", page.indexOf("function showNews(")));
  assert.match(showNews, /state\.settings\.news = on;\s*renderSwitches\(\);\s*renderCards\(\);\s*place\(\);[\s\S]*set\("news", on\);/);
  assert.match(page, /toggle\("sadim-toggle-news", t\("sadim-home-news"\), s\.news, showNews,/);
  // A state sent before the click does not turn the switch back
  assert.match(page, /if \(state\.settings\.news === newsWanted\) \{\s*newsWanted = null;\s*\} else \{\s*state\.settings\.news = newsWanted;/);
  // On its way while the parent has no news yet; none when Nour has none, which the feed says with an empty list
  assert.match(page, /const waiting = on && state\.news === null;/);
  assert.match(page, /t\(waiting \? "sadim-home-news-loading" : "sadim-home-news-empty"\)/);
  assert.match(feed, /if \(this\.news === null\) \{\s*this\.news = \[\];\s*return true;/);
  // Every block draws through update(), which swaps a part's children only when their markup changed
  assert.match(page, /if \(part\.sadimSignature !== signature\) \{\s*part\.sadimSignature = signature;\s*part\.replaceChildren\(\.\.\.next\);/);
  for (const part of ["credit", "clock", "greetBlock", "shieldBlock", "sitesBlock", "cards", "news", "engineButton"]) {
    assert.match(page, new RegExp(`update\\(${part}, `), part);
    assert.doesNotMatch(page, new RegExp(`\\b${part}\\.replaceChildren\\(`), part);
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
  // No pills on the new tab (owner, 2026-12-15): every control on the 8 px radius
  assert.doesNotMatch(css, /border-radius:\s*(999|100)\d*px|radius-pill|border-radius: 50vh/);
  assert.match(css, /--sadim-radius-small: 8px;/);
  for (const control of ["sadim-customise", "sadim-switch", "sadim-engine", "sadim-action", "sadim-credit"]) {
    const rule = css.slice(css.indexOf(`.${control} {`), css.indexOf("}", css.indexOf(`.${control} {`)));
    assert.match(rule, /border-radius: var\(--sadim-radius-small\);/, control);
  }
});
