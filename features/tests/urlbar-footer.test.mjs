/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/. */

import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const read = path => readFileSync(new URL(`../../${path}`, import.meta.url), "utf8");

// Row 113: in a narrow window the footer keys and the label share one row, and the key is what must not give way.
// The key keeps its size and the label is the part that truncates, so a key can never paint its nowrap text over the
// label beside it (reported on 2026-12-20; rendered at 800 wide in the b3 build, keys intact, label truncated).
test('a footer key never shrinks, and the label beside it is what truncates', () => {
  const css = read('theme/browser/themes/shared/sadim/urlbar.css');
  const key = css.slice(css.indexOf('.sadim-urlbar-key {'), css.indexOf('}', css.indexOf('.sadim-urlbar-key {')));
  assert.match(key, /flex:\s*none/, 'the key keeps its size');
  assert.match(key, /min-inline-size:\s*20px/, 'and has a floor of its own');
  const what = css.slice(css.indexOf('.sadim-urlbar-enter-what {'), css.indexOf('}', css.indexOf('.sadim-urlbar-enter-what {')));
  assert.match(what, /text-overflow:\s*ellipsis/, 'the label is the part that gives way');
  assert.match(what, /overflow:\s*hidden/);
});
