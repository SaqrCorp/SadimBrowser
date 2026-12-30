/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/. */

// Wasl's button is Sadim's own since 2026-12-30. Until then the door was the add-on's browser_action, which
// CustomizableUI places in its extension area: it carried the add-on's padding and hover, and in vertical tabs it
// landed after the strip's own buttons instead of at the row's edge. The owner asked for a real button of ours, placed
// by the toolbar's ordering rule beside Sadim's menu, drawn by our stylesheet, and showing whether the panel is open.
// These assertions are on the source, because the module needs a browser window to run.
// Run: node --test features/tests/*.test.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const read = path => readFileSync(new URL(path, import.meta.url), 'utf8');
const panel = read('../SadimWaslPanel.sys.mjs');
const css = read('../../tabs/tabs.css');

/** The body of a method: from its name to the next method at the same indent. */
function method(name) {
  const at = panel.search(new RegExp(`\\n  (?:async )?${name}\\(`));
  if (at < 0) {
    return null;
  }
  const next = panel.indexOf('\n\n  /**', at);
  return panel.slice(at, next < 0 ? undefined : next);
}

test("the button is a toolbar widget of Sadim's, in the nav-bar", () => {
  assert.match(panel, /const BUTTON_ID = "sadim-wasl-button";/, "it has an id of Sadim's, not the add-on's");
  const make = method('initButton');
  assert.ok(make, 'SadimWaslPanel registers it');
  assert.match(make, /if \(buttonMade \|\| !this\.enabled\(\)\)/, 'once, and only while the panel is on');
  assert.match(make, /type: "button"/, 'a toolbarbutton, like the toolbar\'s others');
  assert.match(make, /defaultArea: lazy\.CustomizableUI\.AREA_NAVBAR/, 'it starts in the nav-bar');
  assert.match(make, /l10nId: "sadim-wasl-button"/, 'its name comes from the strings the other buttons use');
  assert.match(
    make,
    /onCommand: event => this\.toggle\(event\.target\.ownerDocument\.defaultView\)/,
    "a press runs the panel's own toggle, in the window it was pressed in"
  );
});

test('the button says whether the panel is open, and the press is a plain toggle', () => {
  const update = method('updateButton');
  assert.ok(update, 'the button is given a state');
  assert.match(update, /const open = this\.isOpen\(win\);/, 'the state is the panel\'s own answer, not a copy');
  assert.match(update, /toggleAttribute\("checked", open\)/, "pressed while the panel is open, which is the toolbar's own state");
  assert.match(update, /aria-pressed/, 'and said for a screen reader');
  // One press opens, the next closes: toggle() reads the panel, so nothing else being open can make it one-way.
  assert.match(method('toggle'), /return this\.isOpen\(win\) \? this\.close\(win\) : this\.open\(win\);/, 'the press is unconditional');
  assert.match(method('open'), /this\.updateButton\(win\);/, 'opening shows on the button');
  assert.match(method('close'), /this\.updateButton\(win\);/, 'and so does closing');
  assert.match(method('initWindow'), /this\.initButton\(\);/, 'a window gets the button with the panel');
});

test("our stylesheet draws it, with the mark the panel's header carries", () => {
  assert.match(
    css,
    /#sadim-wasl-button \{\s*list-style-image: url\("chrome:\/\/browser\/skin\/sadim\/wasl\.svg"\);/,
    'the button takes the Wasl mark, not the add-on\'s padding and hover'
  );
});

test('its name exists in both languages', () => {
  for (const locale of ['en-US', 'ar']) {
    const ftl = read(`../../tabs/locales/${locale}/tabs.ftl`);
    const block = ftl.slice(ftl.indexOf('sadim-wasl-button ='));
    assert.ok(block.length > 0, `${locale} names the button`);
    assert.match(block, /^\s*\.label = .+$/m, `${locale} has a label`);
    assert.match(block, /^\s*\.tooltiptext = .+$/m, `${locale} has a tooltip`);
  }
});
