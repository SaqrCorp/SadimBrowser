// This Source Code Form is subject to the terms of the Mozilla Public
// License, v. 2.0. If a copy of the MPL was not distributed with this
// file, You can obtain one at http://mozilla.org/MPL/2.0/.

// The Spaces picker supports imported Arc profiles with many spaces without
// squeezing the cards or mixing the create action into the listbox.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const read = path => readFileSync(new URL(`../../${path}`, import.meta.url), "utf8");

test("the picker keeps space options and the create action semantically separate", () => {
  const spaces = read("tabs/SadimSpaces.sys.mjs");
  assert.match(spaces, /setAttribute\("aria-haspopup", "listbox"\)/);
  assert.match(spaces, /setAttribute\("role", "listbox"\)/);
  assert.match(spaces, /setAttribute\("aria-selected", String\(selected\)\)/);
  assert.match(spaces, /setAttribute\("tabindex", selected \? "0" : "-1"\)/);
  assert.match(spaces, /rail\.replaceChildren\(\.\.\.cards\)/);
  assert.match(spaces, /content\.append\(add\)/);
  assert.match(spaces, /sadim-space-panel-list/);
});

test("the picker is viewport-bounded and scrolls rather than shrinking its cards", () => {
  const css = read("tabs/tabs.css");
  assert.match(css, /#sadim-space-panel-content\s*\{[^}]*max-inline-size:\s*min\(680px,\s*calc\(100vw - 32px\)\)/);
  assert.match(css, /#sadim-space-panel-content\s*\{[^}]*overflow:\s*auto/);
  assert.match(css, /#sadim-space-rail\s*\{[^}]*flex:\s*none/);
  assert.match(css, /\.sadim-space-card\s*\{[^}]*flex:\s*none/);
  assert.match(css, /\.sadim-space-card\s*\{[^}]*align-items:\s*center/);
});

test("the picker name is localized in English and Arabic", () => {
  for (const [locale, label] of [
    ["en-US", "Spaces"],
    ["ar", "المساحات"],
  ]) {
    const ftl = read(`tabs/locales/${locale}/tabs.ftl`);
    assert.match(ftl, new RegExp(`^sadim-space-panel-list =\\n\\s+\\.aria-label = ${label}$`, "m"));
  }
});
