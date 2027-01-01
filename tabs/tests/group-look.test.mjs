// This Source Code Form is subject to the terms of the Mozilla Public
// License, v. 2.0. If a copy of the MPL was not distributed with this
// file, You can obtain one at http://mozilla.org/MPL/2.0/.

// A tab group's label in the tab strip: the folder language the sidebar already uses, instead of Firefox's filled pill
// (owner, 2026-12-30: "the groups looks disgusting design", and then "the groups needs more customizations and colors
// same with spaces").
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

test('a tab group in the strip reads as a folder, as it does in the sidebar', () => {
  const label = rule(tabs, '#tabbrowser-tabs[orient="horizontal"] tab-group > .tab-group-label-container .tab-group-label');
  assert.equal(label.get('background-color'), 'transparent');
  assert.equal(label.get('color'), 'var(--toolbox-text-color)');
  assert.equal(label.get('font-weight'), 'var(--font-weight-bold)');
  assert.equal(label.get('text-align'), 'start');
  assert.equal(label.get('background-image'), 'url("chrome://browser/content/sadim/tabs/icons/folder-open.svg")');
  assert.equal(label.get('fill'), 'light-dark(var(--tab-group-color), var(--tab-group-color-invert))');
  // The glyph sits at the row's start, and the label's text clears it in either direction.
  assert.equal(label.get('background-position'), 'center left');
  assert.equal(label.get('padding-inline-start'), 'calc(16px + var(--space-small))');
});

test('a folded group in the strip keeps its pale fill and shows the closed folder', () => {
  const label = rule(
    tabs,
    '#tabbrowser-tabs[orient="horizontal"] tab-group[collapsed] > .tab-group-label-container .tab-group-label'
  );
  assert.equal(label.get('background-image'), 'url("chrome://browser/content/sadim/tabs/icons/folder.svg")');
  assert.equal(label.get('background-color'), 'light-dark(var(--tab-group-color-pale), var(--tab-group-color))');
  assert.equal(label.get('outline-color'), 'transparent');
});

test('the sidebar layout keeps its folder label, so both layouts agree', () => {
  const label = rule(
    tabs,
    '#tabbrowser-tabs[orient="vertical"][expanded] tab-group > .tab-group-label-container .tab-group-label'
  );
  assert.equal(label.get('background-color'), 'transparent');
  assert.equal(label.get('background-image'), 'url("chrome://browser/content/sadim/tabs/icons/folder-open.svg")');
});
