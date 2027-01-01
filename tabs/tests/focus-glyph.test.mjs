// This Source Code Form is subject to the terms of the Mozilla Public
// License, v. 2.0. If a copy of the MPL was not distributed with this
// file, You can obtain one at http://mozilla.org/MPL/2.0/.

// The focus button's glyph: the one surface the owner called a screenshot icon (2026-12-30), checked where it lives,
// the toolbar's stylesheet and the quick actions' rows.
// Run: node --test tabs/tests/*.test.mjs

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const read = (path) => readFileSync(new URL(`../../${path}`, import.meta.url), 'utf8');
const strip = (css) => css.replace(/\/\*[\s\S]*?\*\//g, '');

/** The declarations of the last rule whose selector is `selector`, as a map. */
function rule(css, selector) {
  const escaped = selector.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const re = new RegExp(`(?:^|\\n)\\s*${escaped} \\{([^}]*)\\}`, 'g');
  let match;
  let last = null;
  while ((match = re.exec(css))) {
    last = match[1];
  }
  assert.ok(last !== null, `no rule for ${selector}`);
  return new Map(
    last
      .split(';')
      .map((d) => {
        const at = d.indexOf(':');
        return at < 0 ? null : [d.slice(0, at).trim(), d.slice(at + 1).trim()];
      })
      .filter(Boolean)
  );
}

const tabs = strip(read('tabs/tabs.css'));
const quickActions = read('features/SadimQuickActions.sys.mjs');

test('the focus button does not draw a screenshot: a window and its top bar, not a scan frame with a dot', () => {
  const focus = rule(tabs, '#sadim-focus-button');
  const image = focus.get('list-style-image');
  assert.equal(image, 'url("chrome://browser/skin/sadim/icons/panel-top.svg")');
  // Saqr Icons' focus is its scan frame plus a centre dot, which is what read as a screenshot button.
  assert.ok(!tabs.includes('sadim/icons/focus.svg'), 'the focus glyph is gone from the stylesheet');
});

test('the toolbar and the quick actions draw the same glyph for focus mode, and no glyph means two things', () => {
  assert.match(quickActions, /"sadim-focus-on":[\s\S]{0,120}panel-top\.svg/);
  assert.match(quickActions, /"sadim-focus-off":[\s\S]{0,120}minimize-2\.svg/);
  // The vertical-tabs row keeps a layout glyph of its own, so panel-top is only focus mode.
  assert.match(quickActions, /"sadim-top-tabs":[\s\S]{0,120}layout-panel-top\.svg/);
  assert.ok(!quickActions.includes('"focus.svg"'), 'the focus glyph is gone from the quick actions');
});
