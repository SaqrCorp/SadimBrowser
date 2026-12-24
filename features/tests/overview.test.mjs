// This Source Code Form is subject to the terms of the Mozilla Public
// License, v. 2.0. If a copy of the MPL was not distributed with this
// file, You can obtain one at http://mozilla.org/MPL/2.0/.

// Settings in Sadim's look: "Built into Sadim" (features/sadim-overview.mjs) with short states, whose keys show on the
// tile on hover and keyboard focus and reach screen readers, and the search field without a ring on open
// (patches/0188), both SadimBrowser #127's choices (docs/research/2026-12-18-settings-look.md); no Regional tile and
// nothing that scrolls sideways (settings.css; owner, 2026-12-18); Saqr Icons on the Tabs and browsing cards
// (patches/0185).
// Run: node --test features/tests/
import { registerHooks } from 'node:module';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';

const read = (path) => readFileSync(new URL(path, import.meta.url), 'utf8');

const LOCALES = ['en-US', 'ar'];
const overview = read('../sadim-overview.mjs');
const css = read('../../theme/browser/themes/shared/sadim/settings.css');

/** The declarations of the first rule in settings.css whose selector is exactly `selector`. */
function rule(selector) {
  const start = css.indexOf(`${selector} {`);
  assert.ok(start >= 0, selector);
  return css.slice(start, css.indexOf('}', start));
}

/**
 * The messages of a Fluent file whose ids start with `prefix`, as { id: { value, attribute: text } }. A comment or a
 * line at the start of a line ends a message; an indented line belongs to the attribute above it.
 */
function messages(text, prefix) {
  const out = {};
  let id = null;
  let attr = null;
  for (const line of text.split('\n')) {
    const start = line.match(/^([a-z][a-z0-9-]*) =\s*(.*)$/);
    if (start) {
      id = start[1].startsWith(prefix) ? start[1] : null;
      attr = 'value';
      if (id) {
        out[id] = { value: start[2] };
      }
      continue;
    }
    if (!/^\s/.test(line)) {
      id = null;
      continue;
    }
    if (!id || line.trim() === '') {
      continue;
    }
    const attribute = line.match(/^\s+\.([a-z][a-z0-9-]*) =\s*(.*)$/);
    if (attribute) {
      attr = attribute[1];
      out[id][attr] = attribute[2];
      continue;
    }
    out[id][attr] += '\n' + line.trim();
  }
  return out;
}

const tiles = Object.fromEntries(
  LOCALES.map((locale) => [locale, messages(read(`../locales/${locale}/features.ftl`), 'sadim-overview-')]),
);

test('"Built into Sadim" has no Regional tile, and the Regional group stays in Languages', () => {
  assert.doesNotMatch(overview, /sadimOverviewRegional|sadim\.regional\./);
  for (const locale of LOCALES) {
    assert.equal(tiles[locale]['sadim-overview-regional'], undefined, locale);
  }
  assert.match(read('../sadim-regional.mjs'), /^\s+sadimRegional: \{$/m);
});

test('every tile has its strings in English and Arabic, with the same attributes', () => {
  const ids = [...overview.matchAll(/l10nId: "(sadim-overview-[a-z-]+)"/g)].map((m) => m[1]);
  // The group and its eight tiles
  assert.equal(ids.length, 9);
  for (const locale of LOCALES) {
    for (const id of ids) {
      assert.ok(tiles[locale][id], `${locale}: ${id}`);
    }
  }
  assert.deepEqual(Object.keys(tiles.ar).sort(), Object.keys(tiles['en-US']).sort());
  for (const id of Object.keys(tiles['en-US'])) {
    assert.deepEqual(Object.keys(tiles.ar[id]).sort(), Object.keys(tiles['en-US'][id]).sort(), id);
  }
});

test("a tile's words never name keys", () => {
  const KEYS = /\b(Ctrl|Control|Alt|Shift|Cmd|Command|Option|F\d{1,2})\b|\$shortcut|[⌘⌥⇧⌃]|\+/;
  for (const locale of LOCALES) {
    for (const [id, attrs] of Object.entries(tiles[locale])) {
      // A "-keys" message is what screen readers hear of the keys, never shown in the tile's words
      if (id.endsWith('-keys')) {
        continue;
      }
      for (const name of ['value', 'label', 'description']) {
        if (attrs[name] !== undefined) {
          assert.doesNotMatch(attrs[name], KEYS, `${locale}: ${id}.${name}`);
        }
      }
    }
  }
});

test('the tiles with keys show them on hover and keyboard focus, and give them to screen readers', () => {
  const l10nOf = Object.fromEntries(
    [...overview.matchAll(/\{ id: "(sadimOverview\w+)", l10nId: "(sadim-overview-[a-z-]+)"/g)].map((m) => [m[1], m[2]]),
  );
  const withKeys = overview
    .split('Preferences.addSetting({')
    .slice(1)
    .filter((block) => block.includes('showKeys('))
    .map((block) => l10nOf[block.match(/id: "(sadimOverview\w+)"/)[1]])
    .sort();
  assert.deepEqual(withKeys, ['sadim-overview-actions', 'sadim-overview-tor', 'sadim-overview-wasl']);
  for (const locale of LOCALES) {
    // What screen readers hear, one "-keys" message a tile, which names no keys when the window has none
    const described = Object.keys(tiles[locale])
      .filter((id) => id.endsWith('-keys'))
      .map((id) => id.slice(0, -'-keys'.length))
      .sort();
    assert.deepEqual(described, withKeys, locale);
    for (const id of described) {
      const { value } = tiles[locale][`${id}-keys`];
      const none = value.match(/^\[none\] (.*)$/m);
      assert.ok(none, `${locale}: ${id}-keys has a [none] variant`);
      assert.doesNotMatch(none[1], /\$shortcut/, `${locale}: ${id}-keys`);
      assert.match(value, /^\*\[other\] .*\{ \$shortcut \}/m, `${locale}: ${id}-keys`);
    }
    // No tooltip: the keys show on the tile itself
    const titled = Object.keys(tiles[locale]).filter((id) => tiles[locale][id].title !== undefined);
    assert.deepEqual(titled, [], locale);
  }
  // The button carries the shortcut and the description; the keys shown sit last in its text, hidden from screen
  // readers, left to right in Arabic too
  for (const code of [
    'button.setAttribute("aria-keyshortcuts", shortcut.aria)',
    'button.setAttribute("aria-describedby", words.id)',
    'button.part.add("sadim-button")',
    'text.part.add("sadim-text")',
    'keys.setAttribute("part", "sadim-keys")',
    'keys.setAttribute("aria-hidden", "true")',
    'keys.dir = "ltr"',
    'text.append(keys)',
  ]) {
    assert.ok(overview.includes(code), code);
  }
  const tile = ':root#preferences-root setting-group[groupid="sadimOverview"] moz-box-button';
  // On the state's line alone: the name's line spans the keys' column, so a name never wraps for them
  const text = rule(`${tile}::part(sadim-text)`);
  assert.match(text, /"icon label label"/);
  assert.match(text, /"description description keys"/);
  const keys = rule(`${tile}::part(sadim-keys)`);
  assert.match(keys, /^\s+grid-area: keys;$/m);
  assert.match(keys, /^\s+color: var\(--text-color-deemphasized\);$/m);
  assert.match(keys, /^\s+opacity: var\(--sadim-keys-opacity, 0\);$/m);
  // Shown on hover and keyboard focus only: a click focuses the tile but not with :focus-visible
  assert.match(rule(`${tile}::part(sadim-button):is(:hover, :focus-visible)`), /^\s+--sadim-keys-opacity: 1;$/m);
  // The fade is 150 ms and only without reduced motion, whose catch-all rule never reaches a shadow part
  const fades = [...css.matchAll(/transition: opacity 150ms;/g)];
  assert.equal(fades.length, 1);
  const media = css.lastIndexOf('@media (prefers-reduced-motion: no-preference) {', fades[0].index);
  assert.ok(media >= 0 && !css.slice(media, fades[0].index).includes('}\n}'), 'the fade sits in a no-preference block');
});

test('aria-keyshortcuts names the keys of a <key> as KeyboardEvent does', async () => {
  const stub = (code) => `data:text/javascript,${encodeURIComponent(code)}`;
  const MAP = {
    'chrome://global/content/preferences/Preferences.mjs': stub('export const Preferences = { addSetting() {} };'),
    'chrome://browser/content/preferences/config/SettingGroupManager.mjs': stub(
      'export const SettingGroupManager = { registerGroups() {} };',
    ),
    'chrome://browser/content/preferences/config/sadim-saqrid.mjs': stub('export {};'),
  };
  registerHooks({
    resolve: (specifier, context, next) =>
      MAP[specifier] ? { url: MAP[specifier], shortCircuit: true } : next(specifier, context),
  });
  await import('./shim.mjs');
  globalThis.document = { l10n: { addResourceIds() {} } };
  const { ariaKeysOf } = await import('../sadim-overview.mjs');
  const key = (attrs) => ({ getAttribute: (name) => attrs[name] ?? null });
  const cases = [
    [{ modifiers: 'accel,alt', key: 'w' }, 'Control+Alt+W', 'Alt+Meta+W'],
    [{ modifiers: 'alt,shift', key: 'N' }, 'Alt+Shift+N', 'Alt+Shift+N'],
    [{ modifiers: 'accel, shift', key: 'p' }, 'Control+Shift+P', 'Shift+Meta+P'],
    [{ keycode: 'VK_F2' }, 'F2', 'F2'],
    [{ modifiers: 'accel,alt', keycode: 'VK_PAGE_DOWN' }, 'Control+Alt+PageDown', 'Alt+Meta+PageDown'],
    [{ keycode: 'VK_UP' }, 'ArrowUp', 'ArrowUp'],
    [{ modifiers: 'access', key: 'x' }, 'Alt+X', 'Control+X'],
    [{}, '', ''],
  ];
  for (const [attrs, others, mac] of cases) {
    assert.equal(ariaKeysOf(key(attrs), false), others, JSON.stringify(attrs));
    assert.equal(ariaKeysOf(key(attrs), true), mac, `${JSON.stringify(attrs)} on macOS`);
  }
});

test('the overview strings have no dashes', () => {
  for (const locale of LOCALES) {
    for (const [id, attrs] of Object.entries(tiles[locale])) {
      for (const [name, text] of Object.entries(attrs)) {
        assert.doesNotMatch(text, /[\u2013\u2014]/, `${locale}: ${id}.${name}`);
      }
    }
  }
});

test('Settings opens with the caret in its search field and no focus line (patches/0188)', () => {
  const patch = read('../../patches/0188-sadim-settings-search-focus.patch');
  assert.match(patch, /^\+\+\+ b\/browser\/components\/preferences\/findInPage\.js$/m);
  assert.match(patch, /^-\s+this\.searchInput\.focus\(\);$/m);
  assert.match(patch, /^\+\s+this\.searchInput\.inputEl\.focus\(\{ focusVisible: false \}\);$/m);
});

test('the Tabs, Page navigation and Performance cards carry Saqr Icons (patches/0185)', () => {
  const patch = read('../../patches/0185-sadim-settings-pages.patch');
  const block = patch
    .split(/^(?=--- a\/)/m)
    .find((part) => part.startsWith('--- a/browser/components/preferences/config/tabs-browsing.mjs'));
  assert.ok(block, 'patch 0185 changes tabs-browsing.mjs');
  for (const icon of ['app-window', 'keyboard', 'gauge']) {
    assert.match(block, new RegExp(`^\\+\\s+iconSrc: "chrome://browser/skin/sadim/icons/${icon}\\.svg",$`, 'm'), icon);
    assert.ok(existsSync(new URL(`../../theme/browser/themes/shared/sadim/icons/${icon}.svg`, import.meta.url)), icon);
  }
});

test('nothing in Settings is wider than its column or the rail', () => {
  const column = rule(':root#preferences-root:not([lwtheme]) .pane-container');
  assert.match(column, /^\s+min-inline-size: 0;$/m);
  assert.match(column, /^\s+max-inline-size: var\(--sadim-settings-column\);$/m);
  assert.match(column, /^\s+margin-inline: 0;$/m);
  const separator = rule(':root#preferences-root:not([lwtheme]) #categories > .nav-separator');
  assert.match(separator, /^\s+inline-size: auto;$/m);
  // The tiles fall to one a row before they could push the column wider
  assert.match(css, /grid-template-columns: repeat\(auto-fill, minmax\(min\(100%, \d+px\), 1fr\)\);/);
});

test("the rail's scrollbar keeps its own gutter, so it cannot sit over the rail's rows", () => {
  const selector = ":root#preferences-root:not([lwtheme]) #categories";
  assert.equal(
    css.split(`${selector} {`).length - 1,
    1,
    "one rule for the rail: two halves of a merge is how the wrong scrollbar came back before"
  );
  const rail = rule(selector);
  // The gutter and the thin bar belong to the scrolling box, the `nav` inside #categories' shadow root, and
  // moz-page-nav.css already sets them there. Neither property is inherited, so declaring them on #categories
  // changes nothing (measured in a build: the inner nav keeps its own values either way). Only the colour
  // crosses the shadow boundary.
  assert.doesNotMatch(rail, /scrollbar-gutter:/, "the gutter is the inner nav's, set by moz-page-nav.css");
  assert.doesNotMatch(rail, /scrollbar-width:/, "the thin bar is the inner nav's, set by moz-page-nav.css");
  assert.match(rail, /scrollbar-color: transparent transparent;/, "the track is invisible until the pointer is over it");
  assert.match(rail, /padding-block: 8px;/, "the last row is held clear of the track's ends");
  const hover = rule(`${selector}:is(:hover, :focus-within)`);
  assert.match(hover, /scrollbar-color: var\(--sadim-line-strong\) transparent;/, "and visible while the reader is in it");
});
