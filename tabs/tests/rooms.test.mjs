// This Source Code Form is subject to the terms of the Mozilla Public
// License, v. 2.0. If a copy of the MPL was not distributed with this
// file, You can obtain one at http://mozilla.org/MPL/2.0/.

// The room (direction B "Rooms", 2026-12-19; docs/design/redesign-2026-12/README.md, Decision): the window is one
// solid room and the page a card in it, with no glass. The room's text keeps 4.5:1 on the room, its islands and its
// hover tone, the muted text 4.5:1 where it sits (the room and the islands; on the hover tone the room's text takes
// its place), the focus line, the chosen tab and the tab loader 3:1, in ink, the neutral frame and every built-in
// theme, light and dark, untinted and tinted by every space colour. Pressed, open and checked keep the hover tone.
// Run: node --test tabs/tests/*.test.mjs

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const read = (path) => readFileSync(new URL(`../../${path}`, import.meta.url), 'utf8');
const strip = (css) => css.replace(/\/\*[\s\S]*?\*\//g, '');
const tokens = strip(read('theme/toolkit/themes/shared/sadim/tokens.css'));
const appearance = strip(read('theme/toolkit/themes/shared/sadim/appearance.css'));
const browser = strip(read('theme/browser/themes/shared/sadim/browser.css'));
const tabs = strip(read('tabs/tabs.css'));
const palettes = JSON.parse(read('components/sadimaddons/palettes.json'));

const hex = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
const lum = ([r, g, b]) => {
  const f = (c) => ((c /= 255) <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
  return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b);
};
const contrast = (a, b) => {
  const [hi, lo] = [lum(a), lum(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
};
/** color-mix(in srgb, a share, b) */
const mix = (a, share, b) => a.map((c, i) => c * share + b[i] * (1 - share));
const WHITE = hex('#ffffff');
const SCHEMES = ['light', 'dark'];

const NAMES = [
  'room-ground',
  'room-island-ground',
  'room-hover-ground',
  'on-room',
  'on-room-muted',
  'room-selected',
  'on-room-selected',
  'room-focus',
];

/** A block's room in light and dark, from its light-dark() pairs and single colours. */
function roomOf(block, label) {
  const room = { light: {}, dark: {} };
  for (const name of NAMES) {
    const m = block.match(new RegExp(`--sadim-${name}: (?:light-dark\\((#[0-9a-f]{6}), (#[0-9a-f]{6})\\)|(#[0-9a-f]{6}));`, 'i'));
    assert.ok(m, `${label}: --sadim-${name}`);
    room.light[name] = hex(m[1] ?? m[3]);
    room.dark[name] = hex(m[2] ?? m[3]);
  }
  return room;
}

const neutralAt = appearance.indexOf('-moz-pref("sadim.appearance.frame", "neutral")');
const themedAt = appearance.lastIndexOf('-moz-pref("extensions.activeThemeID", "dusk@themes.sadim")', neutralAt);
const tintAt = appearance.indexOf('-moz-pref("sadim.appearance.spaceTint")');
const themed = appearance.slice(themedAt, neutralAt);
const tinted = appearance.slice(tintAt);
const THEMES = palettes.themes.filter((theme) => theme.id != 'default-theme@mozilla.org');

/** A built-in theme's room, as appearance.css works it out from the theme's colours. */
function themeRoom(theme) {
  const room = {};
  for (const scheme of SCHEMES) {
    const { primary, text, onPrimary } = theme[scheme];
    const p = hex(primary);
    const ground = scheme == 'light' ? mix(p, 0.55, hex('#16131c')) : mix(p, 0.18, hex('#0f0d14'));
    room[scheme] = {
      'room-ground': ground,
      'room-island-ground': mix(ground, 0.92, WHITE),
      'room-hover-ground': mix(ground, 0.84, WHITE),
      'on-room': mix(p, 0.06, WHITE),
      'room-selected': scheme == 'light' ? WHITE : mix(p, 0.85, WHITE),
      'on-room-selected': hex(scheme == 'light' ? text : onPrimary),
    };
  }
  return room;
}

const TINTS = Object.fromEntries(
  [...tinted.matchAll(/\[sadim-space-color="(\w+)"\] \{ --sadim-space-tint: (#[0-9a-f]{6}); \}/g)].map((m) => [m[1], hex(m[2])])
);

/**
 * What the room draws in one scheme: a block's own muted text and focus line while untinted, else the room's text
 * mixed into the room, 88% for the muted text (also the more-contrast setting's) and 80% for a theme's focus line.
 */
function surfaces(room, scheme, tint, { own }) {
  const share = scheme == 'light' ? 0.2 : 0.18;
  const tone = (ground) => (tint ? mix(tint, share, ground) : ground);
  const r = tone(room['room-ground']);
  const on = room['on-room'];
  return {
    room: r,
    island: tone(room['room-island-ground']),
    hover: tone(room['room-hover-ground']),
    on,
    muted: own && !tint ? room['on-room-muted'] : mix(on, 0.88, r),
    muted88: mix(on, 0.88, r),
    focus: own ? room['room-focus'] : mix(on, 0.8, r),
    selected: room['room-selected'],
    onSelected: room['on-room-selected'],
  };
}

function* rooms() {
  const ink = roomOf(tokens, 'tokens.css');
  const neutral = roomOf(appearance.slice(neutralAt, appearance.indexOf('@media', neutralAt)), 'neutral frame');
  for (const [label, room, own] of [
    ['ink', ink, true],
    ['neutral', neutral, true],
    ...THEMES.map((theme) => [theme.name, themeRoom(theme), false]),
  ]) {
    for (const scheme of SCHEMES) {
      for (const [tintName, tint] of [['untinted', null], ...Object.entries(TINTS)]) {
        yield [`${label} ${scheme} ${tintName}`, surfaces(room[scheme], scheme, tint, { own })];
      }
    }
  }
}

test("every built-in theme has a room, worked out from the theme's own colours", () => {
  assert.ok(neutralAt > 0 && themedAt > 0 && tintAt > neutralAt);
  for (const theme of THEMES) {
    assert.ok(themed.includes(`-moz-pref("extensions.activeThemeID", "${theme.id}")`), theme.id);
  }
  for (const rule of [
    /--sadim-room-ground: light-dark\(\s*color-mix\(in srgb, var\(--sadim-primary\) 55%, #16131c\),\s*color-mix\(in srgb, var\(--sadim-primary\) 18%, #0f0d14\)\s*\);/,
    /--sadim-room-island-ground: color-mix\(in srgb, var\(--sadim-room-ground\), #ffffff 8%\);/,
    /--sadim-room-hover-ground: color-mix\(in srgb, var\(--sadim-room-ground\), #ffffff 16%\);/,
    /--sadim-on-room: color-mix\(in srgb, var\(--sadim-primary\) 6%, #ffffff\);/,
    /--sadim-on-room-muted: color-mix\(in srgb, var\(--sadim-on-room\) 88%, var\(--sadim-room\)\);/,
    /--sadim-room-selected: light-dark\(#ffffff, color-mix\(in srgb, var\(--sadim-primary\) 85%, #ffffff\)\);/,
    /--sadim-on-room-selected: light-dark\(var\(--sadim-text\), var\(--sadim-on-primary\)\);/,
    /--sadim-room-focus: color-mix\(in srgb, var\(--sadim-on-room\) 80%, var\(--sadim-room\)\);/,
  ]) {
    assert.match(themed, rule);
  }
});

test("a space tints the room with its container colour, every colour but gray, and the muted text follows", () => {
  assert.deepEqual(Object.keys(TINTS).sort(), ['blue', 'cyan', 'green', 'orange', 'pink', 'purple', 'red', 'violet', 'yellow']);
  for (const [name, ground] of [
    ['room', 'room-ground'],
    ['room-island', 'room-island-ground'],
    ['room-hover', 'room-hover-ground'],
  ]) {
    assert.match(
      tinted,
      new RegExp(
        `--sadim-${name}: light-dark\\(\\s*color-mix\\(in srgb, var\\(--sadim-space-tint\\) 20%, var\\(--sadim-${ground}\\)\\),\\s*` +
          `color-mix\\(in srgb, var\\(--sadim-space-tint\\) 18%, var\\(--sadim-${ground}\\)\\)\\s*\\);`
      )
    );
  }
  assert.match(tinted, /--sadim-on-room-muted: color-mix\(in srgb, var\(--sadim-on-room\) 88%, var\(--sadim-room\)\);/);
  // The room's three tones are the grounds until a space tints them
  for (const name of ['room', 'room-island', 'room-hover']) {
    assert.match(tokens, new RegExp(`--sadim-${name}: var\\(--sadim-${name}-ground\\);`));
  }
});

test('the room keeps its text, muted text, focus line, chosen tab and loader apart, in every theme and tint', () => {
  const failures = [];
  const need = (label, what, fg, bg, min) => {
    const ratio = contrast(fg, bg);
    if (ratio < min) {
      failures.push(`${label}: ${what} ${ratio.toFixed(2)} < ${min}`);
    }
  };
  let count = 0;
  for (const [label, s] of rooms()) {
    count++;
    need(label, 'text on the room', s.on, s.room, 4.5);
    need(label, 'text on an island', s.on, s.island, 4.5);
    need(label, 'text on the hover tone', s.on, s.hover, 4.5);
    for (const [kind, muted] of [['muted text', s.muted], ['muted text at 88%', s.muted88]]) {
      need(label, `${kind} on the room`, muted, s.room, 4.5);
      need(label, `${kind} on an island`, muted, s.island, 4.5);
    }
    need(label, 'the focus line on the room', s.focus, s.room, 3);
    need(label, 'the focus line on an island', s.focus, s.island, 3);
    need(label, 'text on the chosen tab', s.onSelected, s.selected, 4.5);
    need(label, 'the chosen tab on the room', s.selected, s.room, 3);
    need(label, 'the chosen tab on an island', s.selected, s.island, 3);
    // The loader at 70% of the tab's text, before the page answers (tabs/tabs.css)
    for (const [where, fg, bg] of [['an island', s.on, s.island], ['the hover tone', s.on, s.hover], ['the chosen tab', s.onSelected, s.selected]]) {
      need(label, `the loader on ${where}`, mix(fg, 0.7, bg), bg, 3);
    }
  }
  assert.equal(count, (2 + THEMES.length) * 2 * (1 + Object.keys(TINTS).length));
  assert.deepEqual(failures, []);
  assert.match(tabs, /\.tab-throbber\[busy\] \{\s*fill: currentColor;\s*opacity: 0\.7;/);
  // A tab picked with Ctrl or Shift takes the room's focus line, checked above, not the page's
  assert.match(
    tabs,
    /@media not \(\(forced-colors\) or \(prefers-contrast\)\) \{\s*:root:not\(\[lwtheme\]\) \.tabbrowser-tab\[multiselected\]:not\(\[selected\]\) > \.tab-stack > \.tab-background \{\s*--sadim-picked: var\(--sadim-room-focus\);/
  );
});

test("on the hover tone the room's text takes the muted text's place, and pressed, open and checked keep that tone", () => {
  // A step lighter than the hover tone leaves the room's text at 3.20:1, and the muted text on the hover tone falls to
  // 3.88:1, in a tinted light theme: so the room has no fourth tone, and the muted text never sits on the hover tone
  const urlbar = strip(read('theme/browser/themes/shared/sadim/urlbar.css'));
  assert.match(browser, /--toolbarbutton-background-color-active: var\(--sadim-room-hover\);/);
  assert.match(browser, /--urlbar-box-background-color-active: var\(--sadim-room-hover\);/);
  assert.doesNotMatch(browser, /color-mix\(in srgb, var\(--sadim-on-room\) \d+%, var\(--sadim-room-hover\)\)/);
  // Every use of the muted text, each on the room or an island at rest and in the room's text on the hover tone: the
  // field's placeholder and SShield's Off under the pointer, the sidebar's New tab row, the app menu's shortcut hints
  // (which take it through --text-color-deemphasized on the popup, never on a hover tone), the context menus' row
  // icons, on the island's menu surface (tokens.css hands a highlighted row its own text tone), the row that adds a
  // space under the chip (tabs.css, which gives it the room's text on the hover tone), the address bar's
  // results: the host line and the group label, which are on the panel's island, the spaces switcher's own tone on a
  // light theme (tabs.css, the switcher block that came in with main's panel on 2026-12-22), and the field's own
  // loading tint
  // (one use), which is a shade of the field's background rather than text and never sits on the hover tone, because
  // it mixes into the island (urlbar.css, 2026-12-21: the owner asked for grey rather than the brand tone, and for the
  // loading to stay in the field)
  const uses = [browser, urlbar, tabs].join('\n').match(/var\(--sadim-on-room-muted\b/g);
  assert.equal(uses.length, 10, 'a new use of the muted text: keep it off the hover tone and list it here');
  assert.match(browser, /#urlbar:not\(\[focused\], \[open\]\):hover \.urlbar-input::placeholder \{\s*color: var\(--sadim-on-room\);/);
  assert.match(urlbar, /#urlbar:hover &\[state="off"\],\s*&\[state="off"\]\[open\] \{\s*color: var\(--sadim-on-room\);/);
  assert.match(tabs, /color: var\(--sadim-on-room-muted, var\(--text-color-deemphasized\)\);\s*&:hover \{\s*color: var\(--sadim-on-room, currentColor\);/);
});

test('the window is a room and the page a card in it: 10 px apart, 14 px corners, a hairline in dark only', () => {
  assert.match(browser, /--sadim-inset: 10px;/);
  assert.match(browser, /--sadim-panel-radius: 14px;/);
  assert.match(browser, /#browser \{\s*background-color: var\(--sadim-room\);/);
  assert.match(browser, /#browser \{\s*gap: var\(--sadim-inset\);\s*padding: var\(--sadim-inset\);/);
  const hairline = 'outline: 1px solid light-dark(transparent, color-mix(in srgb, var(--sadim-on-room) 14%, transparent));';
  assert.match(browser, /#tabbrowser-tabbox \{\s*margin: 0;\s*border-radius: var\(--sadim-panel-radius\);\s*overflow: clip;/);
  assert.equal(browser.split(hairline).length - 1, 2, 'the page card and the panel card');
  // The splitters lie over the gaps they resize
  assert.match(browser, /:is\(#sidebar-splitter, #sidebar-launcher-splitter\) \{\s*inline-size: var\(--sadim-inset\);\s*min-inline-size: var\(--sadim-inset\);\s*margin: 0 calc\(-1 \* var\(--sadim-inset\)\);/);
  // Every side panel at the window's end
  assert.match(browser, /@media -moz-pref\("sidebar\.position_start"\) \{\s*#sidebar-splitter \{\s*order: 8 !important;\s*\}\s*#sidebar-box \{\s*order: 9 !important;/);
});

test('no glass is left: no blurred picture, no translucent frame, no shadow in the tab layouts, logical sides only', () => {
  // 2026-12-21: this guard is about the tab layouts, which is what its name says, so it no longer scans
  // homepage/lib/home.css. The home page's cards are glass by design and by the owner's instruction (he called the
  // flat translucency cheap; the tint went 0.62 to 0.86 with contrast measured at 11.6:1 and 6.1:1), so a guard that
  // read that sheet was enforcing a rule about tabs on a surface the rule was never about. Every assertion about
  // tabs.css and the tab layouts below is unchanged.
  for (const [name, css] of [['tokens.css', tokens], ['appearance.css', appearance], ['browser.css', browser], ['tabs.css', tabs]]) {
    // The picture behind the frame is the glass option's, and browser.css carries the rule that makes the frame's
    // surfaces transparent over it (tests/appearance/glass.test.mjs)
    const allowed = name === 'browser.css' ? css.replace(/sadim-frame-picture/g, '') : css;
    assert.doesNotMatch(allowed, /--sadim-glass|sadim-frame-picture|backdrop-filter/, name);
  }
  // The one glass is the option in glass.css: off by default (sadim.appearance.glass, settings/prefs.js), its own
  // sheet, and no blur in it. tests/appearance/glass.test.mjs proves the floor and the switch.
  const glass = strip(read('theme/toolkit/themes/shared/sadim/glass.css'));
  assert.match(glass, /@media -moz-pref\("sadim\.appearance\.glass"\) \{/);
  assert.doesNotMatch(glass, /backdrop-filter/);
  assert.match(read('settings/prefs.js'), /pref\("sadim\.appearance\.glass", false\);/);
  // The frame's own sheet carries one glass rule and no more: the option's light edge on the two cards, inside the
  // switch, because that sheet sets their outline (tests/appearance/glass.test.mjs)
  assert.equal(browser.split('-moz-pref("sadim.appearance.glass")').length - 1, 1, 'one glass rule in browser.css');
  assert.match(browser, /@media -moz-pref\("sadim\.appearance\.glass"\) \{\s*:is\(#tabbrowser-tabbox, #sidebar-box\) \{\s*outline-color: color-mix\(in srgb, var\(--sadim-on-room\) 16%, transparent\);/);
  // The picture behind the frame is the glass option's (sadim.appearance.glass, glass.css): it comes back with the
  // option, never on by default, and tests/appearance/glass.test.mjs proves the floor over a black and a white picture
  assert.match(read('tabs/SadimTabs.sys.mjs'), /initFramePicture\(win\)/);
  assert.match(read('tabs/SadimTabsModel.sys.mjs'), /export function framePictureOf/);
  assert.match(glass, /:root\[sadim-frame-picture\]/);
  assert.doesNotMatch(tabs.replace('--tab-box-shadow: none;', ''), /box-shadow|text-shadow|gradient\(|@keyframes/);
  assert.doesNotMatch(tabs, /(margin|padding|border)-(left|right)\b|\b(left|right):/);
});

test("the space's chip and container label are in the room's text, never a container's colour", () => {
  assert.match(tabs, /> \.sadim-space-chip-icon \{[^}]*fill: currentColor;/);
  assert.doesNotMatch(tabs, /--identity-icon-color|--identity-tab-color/);
  assert.match(browser, /#userContext-label \{\s*color: inherit;\s*\}\s*#userContext-indicator \{\s*fill: currentColor;/);
  // A space's own tabs drop the container line; other containers' tabs keep it
  assert.match(tabs, /\.tabbrowser-tab\[sadim-space-tab\] \.tab-context-line \{\s*display: none;/);
  const spaces = read('tabs/SadimSpaces.sys.mjs');
  assert.match(spaces, /tab\.toggleAttribute\("sadim-space-tab", active !== MAIN_SPACE && tab\.userContextId === active\)/);
  assert.match(spaces, /doc\.documentElement\.setAttribute\("sadim-space-color", space\.color\)/);
});

test("the chip's list of spaces opens with its Fluent names already read", () => {
  const spaces = read('tabs/SadimSpaces.sys.mjs');
  const start = spaces.indexOf('async openChipMenu(win, chip) {');
  // The panel's names are Fluent attributes on XUL labels, so the panel is translated once its cards are in place and
  // before it opens (main's panel, merged 2026-12-22; this test used to require the formatValues pass that read the
  // names before the cards were built, which was the HTML panel this branch carried).
  const translated = spaces.indexOf('await doc.l10n.translateElements([...panel.querySelectorAll("[data-l10n-id]")]);', start);
  assert.ok(start > 0 && translated > start, 'the panel is translated inside openChipMenu');
  assert.ok(translated < spaces.indexOf('panel.openPopup(chip,', start), 'and before it opens');
  assert.ok(translated > spaces.indexOf('rail.replaceChildren(...cards);', start), 'after its cards are in place');
  assert.match(spaces, /this\.run\(win, "Spaces", \(\) => this\.openChipMenu\(win, chip\)\)/);
});



test("a spaces command that fails says which one, where a person can see it", () => {
  const spaces = read('tabs/SadimSpaces.sys.mjs');
  // Both New space items ended in `.catch(console.error)`, which a person never sees: a night of testing read that as
  // an item that does nothing (source audit, 2026-12-21). The reporting is the part worth keeping; the dialog route
  // is the one the audit saw work on a0, so addSpace keeps it.
  assert.equal(
    spaces.split('this.run(win, "New space"').length - 1,
    3,
    "the panel's add card, the sidebar's New space row, and the space menu's item"
  );
  assert.match(spaces, /async run\(win, what, task\) \{/);
  assert.match(spaces, /console\.error\(`Sadim spaces: \$\{what\} failed`, error\)/);
  assert.match(spaces, /appendNotification\(value, \{ label, priority: box\.PRIORITY_WARNING_HIGH \}, \[\]\)/);
  assert.match(read('tabs/locales/en-US/tabs.ftl'), /^sadim-spaces-failed = /m);
  assert.match(read('tabs/locales/ar/tabs.ftl'), /^sadim-spaces-failed = /m);
  // The dialog makes the container, and a dismissal is not a failure
  const start = spaces.indexOf('async addSpace(win) {');
  const add = spaces.slice(start, spaces.indexOf('/** Edit space:', start));
  assert.match(add, /await win\.gDialogBox\.open\(CONTAINER_DIALOG/);
  assert.doesNotMatch(spaces, /this\.onPress\(/);
  assert.doesNotMatch(spaces, /addEventListener\("mousedown"/);
});
