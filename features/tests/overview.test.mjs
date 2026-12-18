// This Source Code Form is subject to the terms of the Mozilla Public
// License, v. 2.0. If a copy of the MPL was not distributed with this
// file, You can obtain one at http://mozilla.org/MPL/2.0/.

// Settings in Sadim's look (owner, 2026-12-18): "Built into Sadim" (features/sadim-overview.mjs) with short states and
// the keys in tooltips, no Regional tile, the search field without a ring on open (patches/0188), Saqr Icons on the
// Tabs and browsing cards (patches/0185) and nothing that scrolls sideways (settings.css).
// Run: node --test features/tests/
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';

const read = (path) => readFileSync(new URL(path, import.meta.url), 'utf8');

const LOCALES = ['en-US', 'ar'];
const overview = read('../sadim-overview.mjs');
const css = read('../../theme/browser/themes/shared/sadim/settings.css');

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
      for (const name of ['value', 'label', 'description']) {
        if (attrs[name] !== undefined) {
          assert.doesNotMatch(attrs[name], KEYS, `${locale}: ${id}.${name}`);
        }
      }
    }
  }
});

test('the keys are in the tooltip of the tiles that have them, and it says nothing when the window has none', () => {
  const l10nOf = Object.fromEntries(
    [...overview.matchAll(/\{ id: "(sadimOverview\w+)", l10nId: "(sadim-overview-[a-z-]+)"/g)].map((m) => [m[1], m[2]]),
  );
  const withKeys = overview
    .split('Preferences.addSetting({')
    .slice(1)
    .filter((block) => block.includes('shortcutOf('))
    .map((block) => l10nOf[block.match(/id: "(sadimOverview\w+)"/)[1]])
    .sort();
  assert.deepEqual(withKeys, ['sadim-overview-actions', 'sadim-overview-tor', 'sadim-overview-wasl']);
  for (const locale of LOCALES) {
    const titled = Object.keys(tiles[locale]).filter((id) => tiles[locale][id].title !== undefined).sort();
    assert.deepEqual(titled, withKeys, locale);
    for (const id of titled) {
      assert.match(tiles[locale][id].title, /^\[none\] /m, `${locale}: ${id}`);
      assert.match(tiles[locale][id].title, /^\*\[other\] .*\{ \$shortcut \}/m, `${locale}: ${id}`);
    }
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
  const rule = (selector) => {
    const start = css.indexOf(`${selector} {`);
    assert.ok(start >= 0, selector);
    return css.slice(start, css.indexOf('}', start));
  };
  const column = rule(':root#preferences-root:not([lwtheme]) .pane-container');
  assert.match(column, /^\s+min-inline-size: 0;$/m);
  assert.match(column, /^\s+max-inline-size: var\(--sadim-settings-column\);$/m);
  assert.match(column, /^\s+margin-inline: 0;$/m);
  const separator = rule(':root#preferences-root:not([lwtheme]) #categories > .nav-separator');
  assert.match(separator, /^\s+inline-size: auto;$/m);
  // The tiles fall to one a row before they could push the column wider
  assert.match(css, /grid-template-columns: repeat\(auto-fill, minmax\(min\(100%, \d+px\), 1fr\)\);/);
});
