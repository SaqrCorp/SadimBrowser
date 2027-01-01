/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/. */

// The sidebar's settings door: it goes in the bottom row beside Firefox's customiser, it opens Sadim's own section,
// it is added once, and a window without that row is left alone.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { DOOR_ID, DOOR_L10N, DOOR_PANE, SadimSettingsDoor, addDoor, doorRow } from "../SadimSettingsDoor.sys.mjs";

const read = path => readFileSync(new URL(`../../${path}`, import.meta.url), "utf8");

/** A window as far as this module looks at one: a sidebar-main element with a shadow root holding the bottom row. */
function fakeWindow({ row = true } = {}) {
  const children = [];
  const rowNode = {
    children,
    append(node) {
      children.push(node);
    },
    querySelector(selector) {
      return children.find(node => node.id === selector.replace(/^#/, "")) ?? null;
    },
  };
  const created = [];
  const shadowRoot = { querySelector: () => rowNode };
  const document = {
    querySelector: selector => (selector === "sidebar-main" && row ? { shadowRoot } : null),
    createElement: tag => {
      const node = { tag, id: "", attributes: {}, listeners: {}, setAttribute(k, v) { this.attributes[k] = v; }, addEventListener(type, fn) { this.listeners[type] = fn; } };
      created.push(node);
      return node;
    },
    l10n: { setAttributes: (node, id) => { node.attributes["data-l10n-id"] = id; } },
    documentElement: {},
  };
  const opened = [];
  const observed = [];
  const listeners = {};
  let disconnected = false;
  const win = {
    document,
    openPreferences: pane => opened.push(pane),
    MutationObserver: class {
      observe(node, options) {
        observed.push([node, options]);
      }
      disconnect() {
        disconnected = true;
      }
    },
    addEventListener(type, fn) {
      listeners[type] = fn;
    },
  };
  return { window: win, rowNode, created, opened, shadowRoot, observed, listeners, get disconnected() { return disconnected; } };
}

test("the door opens Sadim's own section, not Settings' front page", () => {
  assert.equal(DOOR_PANE, "sync", "patches/0185 puts the sadimOverview group in the sync pane");
});

test("the door is one button in the sidebar's bottom row, named by its tooltip", () => {
  const { window, rowNode, created } = fakeWindow();
  assert.equal(addDoor(window), true);
  assert.equal(rowNode.children.length, 1);
  const button = created[0];
  assert.equal(button.id, DOOR_ID);
  assert.equal(button.attributes.type, "icon ghost");
  assert.equal(button.attributes["data-l10n-id"], DOOR_L10N);
  assert.equal(button.listeners.click instanceof Function, true);
});

test("clicking it opens the pane, and a second add is a no-op", () => {
  const { window, rowNode, created, opened } = fakeWindow();
  addDoor(window);
  created[0].listeners.click();
  assert.deepEqual(opened, [DOOR_PANE]);
  assert.equal(addDoor(window), false, "the door is added once");
  assert.equal(rowNode.children.length, 1);
});

test("a window without the sidebar's bottom row is left alone", () => {
  const { window, created } = fakeWindow({ row: false });
  assert.equal(doorRow(window), null);
  assert.equal(addDoor(window), false);
  assert.equal(created.length, 0);
});

test("init watches the sidebar's shadow root, where the bottom row is rebuilt", () => {
  const ctx = fakeWindow();
  SadimSettingsDoor.init(ctx.window);
  assert.equal(ctx.rowNode.children.length, 1);
  const entry = ctx.observed.find(([node]) => node === ctx.shadowRoot);
  assert.ok(entry, "the shadow root is observed");
  assert.deepEqual(entry[1], { childList: true, subtree: true });
  assert.equal(typeof ctx.listeners.unload, "function");
  ctx.listeners.unload();
  assert.equal(ctx.disconnected, true);
});

test("the tooltip string exists in both languages", () => {
  for (const locale of ["en-US", "ar"]) {
    const ftl = read(`features/locales/${locale}/features.ftl`);
    assert.match(ftl, /^sadim-settings-door =\n\s+\.tooltiptext = .+$/m, locale);
  }
});
