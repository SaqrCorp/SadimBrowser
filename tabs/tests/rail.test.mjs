/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/. */

// The space rail's keyboard (tabs/SadimSpaces.sys.mjs): the arrows move one card and wrap, Home and End go to the
// ends, and in Arabic the rail runs the other way, so Home is the right-hand end there. The rail is the owner's
// answer to a menu of rows (2026-12-20) and the keyboard is why it is allowed to replace one.

import test from "node:test";
import assert from "node:assert/strict";
import { railTarget } from "../SadimTabsModel.sys.mjs";

test("the arrows move one card and wrap at both ends, in English", () => {
  assert.equal(railTarget("ArrowRight", 0, 3, false), 1);
  assert.equal(railTarget("ArrowRight", 2, 3, false), 0);
  assert.equal(railTarget("ArrowLeft", 0, 3, false), 2);
  assert.equal(railTarget("ArrowLeft", 1, 3, false), 0);
});

test("the arrows run the other way in Arabic", () => {
  assert.equal(railTarget("ArrowLeft", 0, 3, true), 1);
  assert.equal(railTarget("ArrowRight", 0, 3, true), 2);
});

test("Home and End are the window's start and end, not the array's", () => {
  assert.equal(railTarget("Home", 2, 4, false), 0);
  assert.equal(railTarget("End", 0, 4, false), 3);
  assert.equal(railTarget("Home", 2, 4, true), 3);
  assert.equal(railTarget("End", 0, 4, true), 0);
});

test("keys the rail does not use move nothing, and an empty rail has nowhere to go", () => {
  assert.equal(railTarget("a", 1, 3, false), null);
  assert.equal(railTarget("Tab", 1, 3, false), null);
  assert.equal(railTarget("ArrowRight", 0, 0, false), null);
});

test("one card wraps onto itself", () => {
  assert.equal(railTarget("ArrowRight", 0, 1, false), 0);
  assert.equal(railTarget("Home", 0, 1, true), 0);
});
