/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/. */

// The QR button: what it will and will not draw, that it goes in the address bar beside SShield's, that its panel is
// a canvas on white, and that its strings and its packaging are there in both languages.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { MAX_BYTES } from "../SadimQr.sys.mjs";
import { QR_BUTTON_ID, QR_CANVAS_ID, QR_PANEL_ID, codeFor, paint, SadimQrButton } from "../SadimQrButton.sys.mjs";

const read = path => readFileSync(new URL(`../../${path}`, import.meta.url), "utf8");

function fakeDoc() {
  const made = { xul: [], html: [], attrs: [] };
  const node = tag => ({
    tag,
    id: "",
    className: "",
    children: [],
    attributes: {},
    listeners: {},
    setAttribute(k, v) {
      this.attributes[k] = v;
    },
    addEventListener(type, fn) {
      this.listeners[type] = fn;
    },
    append(...kids) {
      this.children.push(...kids);
    },
    appendChild(kid) {
      this.children.push(kid);
    },
    querySelector: () => null,
  });
  const actions = node("page-action-buttons");
  const root = node("documentElement");
  return {
    made,
    actions,
    root,
    document: {
      createXULElement: tag => {
        const n = node(tag);
        made.xul.push(n);
        return n;
      },
      createElementNS: (_ns, tag) => {
        const n = node(tag);
        made.html.push(n);
        return n;
      },
      getElementById: id => (id === "page-action-buttons" ? actions : null),
      documentElement: root,
      l10n: { setAttributes: (n, id) => made.attrs.push([n.tag, id]) },
    },
  };
}

test("it draws an address, and refuses what cannot be read", () => {
  assert.equal(codeFor("https://sadim.saqrcorp.tech"), "https://sadim.saqrcorp.tech");
  assert.equal(codeFor("  https://a.example  "), "https://a.example");
  assert.equal(codeFor(""), null);
  assert.equal(codeFor(null), null);
  assert.equal(codeFor("about:newtab"), null);
  assert.equal(codeFor("chrome://browser/content/browser.xhtml"), null);
  // Too long for this encoder: no button rather than a code that cannot be scanned.
  assert.equal(codeFor(`https://a.example/${"x".repeat(MAX_BYTES)}`), null);
});

test("paint draws onto a canvas, and says so when it cannot", () => {
  const calls = [];
  const canvas = {
    width: 0,
    height: 0,
    getContext: () => ({ fillRect: (...args) => calls.push(args), set fillStyle(v) {}, get fillStyle() { return v; } }),
  };
  assert.equal(paint(canvas, "https://sadim.saqrcorp.tech"), true);
  assert.equal(canvas.width, 240);
  assert.equal(canvas.height, 240);
  assert.equal(calls.length > 100, true, "every module is drawn");
  assert.equal(paint(canvas, "about:blank"), false);
  assert.equal(paint(null, "https://a.example"), false);
});

test("the button goes in the address bar, beside SShield's, with its panel", () => {
  const { document, actions, root, made } = fakeDoc();
  SadimQrButton.init({ document, gBrowser: { currentURI: { spec: "https://a.example" } } });
  assert.equal(actions.children.length, 1);
  const button = actions.children[0];
  assert.equal(button.id, QR_BUTTON_ID);
  assert.equal(button.attributes.role, "button");
  assert.equal(typeof button.listeners.command, "function");
  assert.equal(typeof button.listeners.keydown, "function");
  const panel = made.xul.find(n => n.tag === "panel");
  assert.equal(panel.id, QR_PANEL_ID);
  assert.equal(root.children.includes(panel), true, "the panel is in the window, not in the button");
  const canvas = made.html.find(n => n.tag === "canvas");
  assert.equal(canvas.id, QR_CANVAS_ID);
  // The strings it names exist in both languages.
  const ids = made.attrs.map(([, id]) => id);
  for (const id of ["sadim-qr-button", "sadim-qr-panel-title", "sadim-qr-panel-hint"]) {
    assert.equal(ids.includes(id), true, id);
    for (const locale of ["en-US", "ar"]) {
      assert.match(read(`features/locales/${locale}/features.ftl`), new RegExp(`^${id} =`, "m"), `${id} in ${locale}`);
    }
  }
});

test("the button hides when the page cannot be read as a code", () => {
  const { document, actions } = fakeDoc();
  const listeners = {};
  let currentURI = { spec: "https://a.example" };
  const win = {
    document,
    gBrowser: {
      get currentURI() {
        return currentURI;
      },
      addProgressListener(fn) {
        listeners.progress = fn;
      },
      removeProgressListener(fn) {
        listeners.removedProgress = fn;
      },
      tabContainer: {
        addEventListener(type, fn) {
          listeners[type] = fn;
        },
        removeEventListener(type, fn) {
          listeners.removedTab = fn;
        },
      },
    },
    addEventListener(type, fn) {
      listeners[type] = fn;
    },
  };
  SadimQrButton.init(win);
  const button = actions.children[0];
  assert.equal(button.hidden, false);
  currentURI = { spec: "about:newtab" };
  listeners.progress.onLocationChange({ isTopLevel: true });
  assert.equal(button.hidden, true);
  currentURI = { spec: "https://sadim.saqrcorp.tech" };
  listeners.TabSelect();
  assert.equal(button.hidden, false);
  listeners.unload();
  assert.equal(listeners.removedProgress, listeners.progress);
  assert.equal(listeners.removedTab, listeners.TabSelect);
});

test("the QR strings label the button and panel without replacing the panel's contents", () => {
  for (const locale of ["en-US", "ar"]) {
    const ftl = read(`features/locales/${locale}/features.ftl`);
    assert.match(ftl, /^sadim-qr-button =\n    \.tooltiptext = .+\n    \.aria-label = .+$/m, locale);
    assert.match(ftl, /^sadim-qr-panel-title =\n    \.aria-label = .+$/m, locale);
  }
});

test("a window without the address bar's action list is left alone", () => {
  const { document } = fakeDoc();
  document.getElementById = () => null;
  SadimQrButton.init({ document, gBrowser: {} });
  assert.equal(SadimQrButton.init({}), undefined);
});

test("the modules ship, and the button has an icon and a panel style", () => {
  const build = read("features/moz.build");
  assert.match(build, /"SadimQr\.sys\.mjs",/);
  assert.match(build, /"SadimQrButton\.sys\.mjs",/);
  const css = read("theme/browser/themes/shared/sadim/features.css");
  assert.match(css, /#sadim-qr-button \{[\s\S]*?scan\.svg/);
  assert.match(css, /\.sadim-qr-canvas \{[\s\S]*?width: 240px;/);
});
