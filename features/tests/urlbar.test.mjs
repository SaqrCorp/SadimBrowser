// This Source Code Form is subject to the terms of the Mozilla Public
// License, v. 2.0. If a copy of the MPL was not distributed with this
// file, You can obtain one at http://mozilla.org/MPL/2.0/.

// Run: node --test features/tests/
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import './shim.mjs';

const { COUNT_CAP, enterIntent, hostOf, recordTotal, shieldState, tallyText } = await import('../SadimUrlbar.sys.mjs');

const repo = resolve(import.meta.dirname, '../..');
const read = (path) => readFileSync(resolve(repo, path), 'utf8');

// UrlbarUtils.RESULT_TYPE in Firefox ESR 153.
const TYPES = { TAB_SWITCH: 1, SEARCH: 2, URL: 3, KEYWORD: 4, OMNIBOX: 5, REMOTE_TAB: 6, TIP: 7, DYNAMIC: 8 };

test('the tally: nothing at 0, the number up to 99, then 99+', () => {
  assert.equal(COUNT_CAP, 99);
  assert.equal(tallyText(0, 'en-US'), '');
  assert.equal(tallyText(undefined, 'en-US'), '');
  assert.equal(tallyText(1, 'en-US'), '1');
  assert.equal(tallyText(99, 'en-US'), '99');
  assert.equal(tallyText(100, 'en-US'), '99+');
  assert.equal(tallyText(4321, 'en-US'), '99+');
});

test("the tally is in the reader's digits: Arabic-Indic in Arabic unless turned off (owner, 2026-12-15)", () => {
  // Services.locale.regionalPrefsLocales gives ar-u-nu-arab by default in Arabic (patches/0132)
  assert.equal(tallyText(12, ['ar-u-nu-arab']), '١٢');
  assert.equal(tallyText(250, ['ar-u-nu-arab']), '٩٩+');
  assert.equal(tallyText(12, ['ar']), new Intl.NumberFormat('ar').format(12));
});

test('the total counts every category and the rest', () => {
  assert.equal(recordTotal(null), 0);
  assert.equal(recordTotal({ counts: { ads: 3, trackers: 4, social: 0 }, other: 2 }), 9);
  assert.equal(recordTotal({ counts: {}, other: 0 }), 0);
});

test('the button: hidden off the web, off when SShield is off anywhere', () => {
  assert.equal(shieldState({ web: false, enabled: true, siteOff: false }), 'hidden');
  assert.equal(shieldState({ web: true, enabled: true, siteOff: false }), 'on');
  assert.equal(shieldState({ web: true, enabled: false, siteOff: false }), 'off');
  assert.equal(shieldState({ web: true, enabled: true, siteOff: true }), 'off');
});

test('Enter says what it will do for each kind of row', () => {
  assert.equal(enterIntent(null, TYPES, 'Nour'), null);
  assert.deepEqual(enterIntent({ type: TYPES.SEARCH, payload: { engine: 'Nour', query: 'x' } }, TYPES, 'Nour'), {
    id: 'sadim-urlbar-enter-search',
    args: { engine: 'Nour' },
  });
  assert.deepEqual(enterIntent({ type: TYPES.SEARCH, payload: {} }, TYPES, 'Nour'), {
    id: 'sadim-urlbar-enter-search',
    args: { engine: 'Nour' },
  });
  assert.deepEqual(enterIntent({ type: TYPES.SEARCH, payload: { engine: 'Wikipedia', providesSearchMode: true } }, TYPES, 'Nour'), {
    id: 'sadim-urlbar-enter-search-mode',
    args: { engine: 'Wikipedia' },
  });
  assert.deepEqual(enterIntent({ type: TYPES.URL, payload: { url: 'https://www.example.com/a?b' } }, TYPES, 'Nour'), {
    id: 'sadim-urlbar-enter-visit',
    args: { host: 'example.com' },
  });
  assert.deepEqual(enterIntent({ type: TYPES.URL, payload: { url: 'about:blank' } }, TYPES, 'Nour'), {
    id: 'sadim-urlbar-enter-open',
  });
  assert.deepEqual(enterIntent({ type: TYPES.TAB_SWITCH, payload: { url: 'https://example.com/' } }, TYPES, 'Nour'), {
    id: 'sadim-urlbar-enter-switch',
  });
  assert.deepEqual(enterIntent({ type: TYPES.DYNAMIC, payload: {} }, TYPES, 'Nour'), { id: 'sadim-urlbar-enter-action' });
  assert.equal(enterIntent({ type: TYPES.TIP, payload: {} }, TYPES, 'Nour'), null);
});

test('hosts drop www. and nothing else', () => {
  assert.equal(hostOf('https://www.nourengine.com/x'), 'nourengine.com');
  assert.equal(hostOf('https://news.example.org/'), 'news.example.org');
  assert.equal(hostOf('not a url'), '');
});

/** Message ids (and id.attr for attributes) of a Fluent file. */
function ids(text) {
  const found = new Set();
  let current = null;
  for (const line of text.split('\n')) {
    let m = /^([a-z][a-z0-9-]*) =/.exec(line);
    if (m) {
      current = m[1];
      found.add(current);
      continue;
    }
    m = /^\s+\.([a-z-]+) =/.exec(line);
    if (m && current) found.add(`${current}.${m[1]}`);
  }
  return found;
}

test('every string the module names is in English and Arabic', () => {
  const source = read('features/SadimUrlbar.sys.mjs');
  // Fluent ids: setAttributes(el, "id"), data-l10n-id, key(text, "id"), and enterIntent's { id: "..." }.
  const named = new Set(
    [...source.matchAll(/(?:setAttributes\([^,]+,\s*|"data-l10n-id": |key\("[^"]*", |id: )"(sadim-urlbar-[a-z-]+)"/g)].map((m) => m[1])
  );
  // The ternary in update() names two more.
  for (const m of source.matchAll(/\? "(sadim-urlbar-[a-z-]+)" : "(sadim-urlbar-[a-z-]+)"/g)) {
    named.add(m[1]);
    named.add(m[2]);
  }
  const en = ids(read('features/locales/en-US/features.ftl'));
  const ar = ids(read('features/locales/ar/features.ftl'));
  assert.ok(named.size >= 15, [...named].join());
  for (const id of named) {
    assert.ok(en.has(id), `${id} in en-US`);
    assert.ok(ar.has(id), `${id} in ar`);
  }
  const ours = (set) => [...set].filter((id) => id.startsWith('sadim-urlbar-')).sort().join();
  assert.equal(ours(en), ours(ar));
});

test('the Arabic count has all six plural forms and isolates its number', () => {
  const ar = read('features/locales/ar/features.ftl');
  const block = ar.slice(ar.indexOf('sadim-urlbar-shield ='), ar.indexOf('sadim-urlbar-shield-site-off'));
  for (const form of ['zero', 'one', 'two', 'few', 'many', '*[other]']) {
    assert.ok(block.includes(form.startsWith('*') ? form : `[${form}]`), form);
  }
  assert.ok(!/[^"]\{ \$count \}/.test(block.replace(/\{ "\\u2068" \}\{ \$count \}\{ "\\u2069" \}/g, '')), 'every $count isolated');
  assert.ok(!ar.includes('لسان'), 'tab is «تبويب»');
});

test('the address bar files have no dashes', () => {
  for (const path of [
    'features/SadimUrlbar.sys.mjs',
    'theme/browser/themes/shared/sadim/urlbar.css',
    'features/locales/en-US/features.ftl',
    'features/locales/ar/features.ftl',
  ]) {
    assert.ok(!/[\u2013\u2014]/.test(read(path)), path);
  }
});

test('the address at rest is one text: the input out of paint while the host label stands in its place', () => {
  const css = read('theme/browser/themes/shared/sadim/browser.css');
  const block = css.slice(
    css.indexOf('#urlbar[sadim-host][pageproxystate="valid"]:not([focused], [open])'),
    css.indexOf('#sadim-urlbar-host {\n      display: block;')
  );
  assert.ok(block, 'the rest state has a block of its own');
  // Opacity alone leaves the text in the paint list: a frame between the label arriving and the input's fade shows
  // both texts, which is the address painted twice.
  assert.match(block, /\.urlbar-input \{\s*opacity: 0;\s*visibility: hidden;\s*\}/);
});
