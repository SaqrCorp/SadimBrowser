// This Source Code Form is subject to the terms of the Mozilla Public
// License, v. 2.0. If a copy of the MPL was not distributed with this
// file, You can obtain one at http://mozilla.org/MPL/2.0/.

// A second init must not duplicate chrome. His row ف2 says the reload button is drawn twice after switching to
// Arabic; a language change is a Firefox restart, and a restored window that initialises twice would double exactly
// this class of thing. This runs the two steps of SadimFeatures.init that were not already once-only, twice, on one
// window, and counts what the window ends up with.
//
// The reload button is not one of them, and cannot be: no module in features/ or tabs/ creates a toolbar button with
// Firefox's id - the last test here holds that, so the day someone starts drawing our own, this says so.
// Run: node --test features/tests/
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { resolve } from 'node:path';
import './shim.mjs';

const { DOOR_WATCH, SadimSettingsDoor } = await import('../SadimSettingsDoor.sys.mjs');
const { SELECTION_WATCH, watchSelection } = await import('../SadimFeatures.sys.mjs');

const repo = resolve(import.meta.dirname, '../..');

/** The smallest node the two functions touch: attributes, listeners, and a row that is not there. */
function node(tag = 'div') {
  return {
    tag,
    attributes: new Map(),
    listeners: [],
    setAttribute(name, value) {
      this.attributes.set(name, value);
    },
    getAttribute(name) {
      return this.attributes.get(name) ?? null;
    },
    hasAttribute(name) {
      return this.attributes.has(name);
    },
    removeAttribute(name) {
      this.attributes.delete(name);
    },
    addEventListener(type, fn) {
      this.listeners.push({ type, fn });
    },
    append() {},
    querySelector() {
      return null;
    },
  };
}

/** A window with a document element, no sidebar row, and an address field: the shape both functions need. */
function window_() {
  const root = node('html');
  const field = node('input');
  const watchers = [];
  class MutationObserver {
    constructor(callback) {
      this.callback = callback;
      watchers.push(this);
    }
    observe() {}
    disconnect() {}
  }
  return {
    watchers,
    document: {
      documentElement: root,
      createElement: tag => node(tag),
      querySelector: () => null,
    },
    gURLBar: { inputField: field },
    MutationObserver,
  };
}

test('the settings door watches the sidebar once, however many times a window initialises', () => {
  const win = window_();
  SadimSettingsDoor.init(win);
  SadimSettingsDoor.init(win);
  SadimSettingsDoor.init(win);
  assert.equal(win.watchers.length, 1, 'a second init added a second observer: every mutation would run twice');
  assert.ok(win.document.documentElement.hasAttribute(DOOR_WATCH), 'the window carries the mark that stops it');
});

test("the address bar's selection hook is added once", () => {
  const win = window_();
  watchSelection(win);
  watchSelection(win);
  const focus = win.gURLBar.inputField.listeners.filter(l => l.type === 'focus');
  assert.equal(focus.length, 1, 'a second init added a second focus listener');
  assert.ok(win.gURLBar.inputField.hasAttribute(SELECTION_WATCH));
});

test('a window with no address field is left alone, not marked', () => {
  const win = { document: { documentElement: node('html') }, gURLBar: undefined };
  watchSelection(win);
  assert.equal(win.document.documentElement.hasAttribute(SELECTION_WATCH), false);
});

test('no module of ours creates a toolbar button with Firefox\'s id', () => {
  // The reload button is Firefox's: browser.xhtml builds it once per window. A second drawing can only come from a
  // second placement, a second window, or something of ours building one - and this is the check for the third.
  const firefox = ['reload-button', 'stop-button', 'back-button', 'forward-button', 'stop-reload-button'];
  const offenders = [];
  for (const dir of ['features', 'tabs']) {
    for (const file of readdirSync(resolve(repo, dir)).filter(f => f.endsWith('.sys.mjs'))) {
      const text = readFileSync(resolve(repo, dir, file), 'utf8');
      for (const id of firefox) {
        if (new RegExp(`\\.id = ["']${id}["']`).test(text)) {
          offenders.push(`${dir}/${file}: ${id}`);
        }
      }
    }
  }
  assert.deepEqual(offenders, []);
});
