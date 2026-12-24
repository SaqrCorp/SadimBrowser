/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/. */

import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const read = path => readFileSync(new URL(`../../${path}`, import.meta.url), "utf8");

// Row 8: the address bar's focus panel. It arrives by fading, never by moving or growing, and Firefox's own breakout
// animation is off so the two never fight. The render of the panel in the shipped build is on the row; this is the
// half a test can hold.
test('the focus panel fades in and does not move or grow', () => {
  const css = read('theme/browser/themes/shared/sadim/urlbar.css');
  const panel = css.slice(css.indexOf('#urlbar[breakout-extend] > .urlbar-background {'));
  const rule = panel.slice(0, panel.indexOf('}'));
  assert.match(rule, /animation:\s*none\s*!important/, "Firefox's own breakout animation is off");
  assert.match(rule, /box-shadow:/, 'the panel is lifted off the page by a shadow');
  assert.match(panel.slice(0, panel.indexOf('@keyframes')), /animation:\s*sadim-urlbar-panel-in 150ms ease-out/);
  const frames = css.slice(css.indexOf('@keyframes sadim-urlbar-panel-in'));
  const body = frames.slice(0, frames.indexOf('\n}'));
  assert.ok(!/width|height|transform|translate|scale/.test(body), 'the panel must not move or grow while it fades');
  assert.match(body, /opacity/, 'it fades');
});
