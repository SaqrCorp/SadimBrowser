/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/. */

import { registerHooks } from "node:module";
import { test } from "node:test";
import assert from "node:assert/strict";

const stub = source => `data:text/javascript,${encodeURIComponent(source)}`;
const MAP = {
  "resource:///modules/sadimtor/TorPaths.sys.mjs": stub(
    "export const TorPaths = { forTorInstance: () => globalThis.fake.paths, forMainInstance: () => globalThis.fake.paths };"
  ),
  "resource:///modules/sadimtor/TorControl.sys.mjs": stub(
    "export const TorControl = { connect: (...args) => globalThis.fake.connect(...args) };" +
      "export const applyBridgesTo = async () => {};"
  ),
  "resource:///modules/sadimtor/TorConfig.sys.mjs": stub(
    "export const parsePortFile = () => 9151;" +
      "export const parseBootstrap = value => globalThis.fake.parseBootstrap(value);" +
      "export const securityLevelPrefs = () => [];" +
      "export const settingsUserJS = () => '';"
  ),
};
registerHooks({
  resolve(specifier, context, next) {
    return MAP[specifier] ? { url: MAP[specifier], shortCircuit: true } : next(specifier, context);
  },
});

globalThis.ChromeUtils = {
  defineESModuleGetters() {},
};
globalThis.Services = {
  prefs: { getBoolPref: () => false },
};
globalThis.IOUtils = {};
globalThis.fake = {
  paths: { portFile: "/tor/control-port", cookie: "/tor/control-cookie" },
  connect: async () => {},
  parseBootstrap: () => ({ progress: 100, tag: "done", summary: "Done", warning: null }),
};

const { TorWindow } = await import("../modules/TorWindow.sys.mjs");

test("a missing control-port file means no Tor window is running", async () => {
  IOUtils.exists = async () => false;
  const status = await TorWindow.status();
  assert.equal(status.running, false);
  assert.equal(status.error, undefined);
});

test("a stale control-port file reports unavailable status instead of no Tor window", async () => {
  IOUtils.exists = async () => true;
  IOUtils.readUTF8 = async () => "PORT=127.0.0.1:9151\n";
  fake.connect = async () => {
    throw new Error("connection refused");
  };
  const status = await TorWindow.status();
  assert.equal(status.running, false);
  assert.equal(status.error, true);
});

test("a control-port query failure closes the connection and reports unavailable status", async () => {
  let closed = false;
  IOUtils.exists = async () => true;
  IOUtils.readUTF8 = async () => "PORT=127.0.0.1:9151\n";
  fake.connect = async () => ({
    getInfo: async () => {
      throw new Error("control query failed");
    },
    close: () => {
      closed = true;
    },
  });
  const status = await TorWindow.status();
  assert.equal(status.running, false);
  assert.equal(status.error, true);
  assert.equal(closed, true);
});

test("a successful control-port query reports bootstrap progress", async () => {
  let closed = false;
  IOUtils.exists = async () => true;
  IOUtils.readUTF8 = async () => "PORT=127.0.0.1:9151\n";
  fake.connect = async () => ({
    getInfo: async () => "BOOTSTRAP PROGRESS=100 TAG=done SUMMARY=\"Done\"",
    close: () => {
      closed = true;
    },
  });
  const status = await TorWindow.status();
  assert.equal(status.running, true);
  assert.equal(status.progress, 100);
  assert.equal(closed, true);
});
