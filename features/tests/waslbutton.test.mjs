/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/. */

// Wasl's button: that it is wired from chrome and not from an attribute, that a
// click opens the add-on's sidebar, and that the packaging lists the module.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { SadimWaslButton, WASL_BUTTON_ID, WASL_SIDEBAR } from "../SadimWaslButton.sys.mjs";

const read = path => readFileSync(new URL(`../../${path}`, import.meta.url), "utf8");

function fakeWindow({ hasSidebar = true } = {}) {
  const listeners = new Map();
  const button = {
    dataset: {},
    addEventListener(type, fn) {
      listeners.set(type, fn);
    },
  };
  const shown = [];
  return {
    listeners,
    shown,
    win: {
      document: { getElementById: id => (id == WASL_BUTTON_ID ? button : null) },
      SidebarController: {
        sidebars: new Map(hasSidebar ? [[WASL_SIDEBAR, {}]] : []),
        show: id => shown.push(id),
      },
    },
  };
}

test("the button is wired from chrome, once, on command and on click", () => {
  const { win, listeners } = fakeWindow();
  SadimWaslButton.init(win);
  assert.ok(listeners.has("command"), "no command listener");
  assert.ok(listeners.has("click"), "no click listener");
  // A second window hook does not add a second pair.
  const before = listeners.size;
  SadimWaslButton.init(win);
  assert.equal(listeners.size, before);
});

test("a click opens the add-on's sidebar", () => {
  const { win, listeners, shown } = fakeWindow();
  SadimWaslButton.init(win);
  listeners.get("command")();
  listeners.get("click")();
  assert.deepEqual(shown, [WASL_SIDEBAR, WASL_SIDEBAR]);
});

test("with the add-on absent it does nothing rather than throw", () => {
  const { win, listeners, shown } = fakeWindow({ hasSidebar: false });
  SadimWaslButton.init(win);
  assert.doesNotThrow(() => listeners.get("command")());
  assert.deepEqual(shown, []);
});

test("no inline event handler is left on the button", () => {
  // The CSP on browser.xhtml blocks inline handlers, so an oncommand attribute
  // there is dead code that reads like wiring (2026-12-24).
  const patch = read("patches/0197-sadim-wasl-button.patch");
  assert.doesNotMatch(patch, /oncommand=/, "patches/0197 still sets oncommand");
  assert.match(patch, /id="wasl-button"/);
});

test("the module is packaged and loaded", () => {
  assert.match(read("features/moz.build"), /"SadimWaslButton\.sys\.mjs"/);
  assert.match(read("features/SadimFeatures.sys.mjs"), /SadimWaslButton\.init\(win\)/);
});
