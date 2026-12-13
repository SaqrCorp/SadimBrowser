// This Source Code Form is subject to the terms of the Mozilla Public
// License, v. 2.0. If a copy of the MPL was not distributed with this
// file, You can obtain one at http://mozilla.org/MPL/2.0/.
//
// The WireGuard bridge (vpn/SadimVPNBridge.sys.mjs) with a fake wireproxy: a
// stop() while the bridge starts kills the process and deletes its config
// file, so no bridge runs with no connection to stop it
// (docs/AUDIT-STABILITY-2026-12.md S-V1).
// Run: node --test tests/vpn/*.test.mjs

import { registerHooks } from "node:module";
import { test } from "node:test";
import assert from "node:assert/strict";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const repo = path.dirname(path.dirname(path.dirname(fileURLToPath(import.meta.url))));
const MAP = {
  "resource://gre/modules/AppConstants.sys.mjs": `data:text/javascript,${encodeURIComponent(
    'export const AppConstants = { platform: "linux" };'
  )}`,
  "moz-src:///browser/components/sadimvpn/SadimVPNConfig.sys.mjs": pathToFileURL(
    path.join(repo, "vpn", "SadimVPNConfig.sys.mjs")
  ).href,
};
registerHooks({
  resolve(specifier, context, next) {
    return MAP[specifier] ? { url: MAP[specifier], shortCircuit: true } : next(specifier, context);
  },
});

const files = new Set();
const fake = { spawned: [], call: null };
const lazyModules = {
  Subprocess: { call: o => fake.call(o) },
  setTimeout: (f, ms) => setTimeout(f, Math.min(ms, 5)),
  clearTimeout: t => clearTimeout(t),
};
globalThis.ChromeUtils = {
  defineESModuleGetters(target, map) {
    for (const name of Object.keys(map)) {
      Object.defineProperty(target, name, { get: () => lazyModules[name] });
    }
  },
};
globalThis.Cc = {
  "@mozilla.org/network/server-socket;1": {
    createInstance: () => ({ init() {}, port: 40123, close() {} }),
  },
  "@mozilla.org/network/socket-transport-service;1": {
    getService: () => ({
      createTransport() {
        throw new Error("nothing listens in this test");
      },
    }),
  },
};
globalThis.Ci = { nsIServerSocket: {}, nsISocketTransportService: {} };
globalThis.Cr = { NS_OK: 0 };
globalThis.Services = {
  dirsvc: { get: () => ({ append() {}, exists: () => true, path: "/bin/sadim-wireproxy" }) },
  tm: { mainThread: {} },
};
globalThis.PathUtils = { profileDir: "/profile", join: (...p) => p.join("/") };
globalThis.IOUtils = {
  makeDirectory: async () => {},
  setPermissions: async () => {},
  writeUTF8: async p => files.add(p),
  remove: async p => files.delete(p),
};

function fakeProcess() {
  let exit;
  const exited = new Promise(r => (exit = r));
  const proc = {
    killed: false,
    kill() {
      proc.killed = true;
      setTimeout(() => exit({ exitCode: 0 }), 1);
    },
    wait: () => exited,
    stdout: { readString: async () => "" },
    stderr: { readString: async () => "" },
  };
  return proc;
}

const { WireGuardBridge } = await import("../../vpn/SadimVPNBridge.sys.mjs");
const CONFIG = {
  interface: { privateKey: "a".repeat(43) + "=", addresses: ["10.0.0.2/32"], dns: ["10.0.0.1"] },
  peers: [{ publicKey: "b".repeat(43) + "=", endpoint: "198.51.100.1:51820", allowedIPs: ["0.0.0.0/0"] }],
};

test("a stop while wireproxy is being started kills it", async () => {
  files.clear();
  let release;
  fake.call = () => new Promise(r => (release = r));
  const bridge = new WireGuardBridge(CONFIG, () => {});
  const starting = bridge.start();
  await new Promise(r => setTimeout(r, 10));
  bridge.stop();
  const proc = fakeProcess();
  release(proc);
  await assert.rejects(starting, /stopped/);
  assert.ok(proc.killed);
  assert.equal(bridge.running, false);
  assert.equal(files.size, 0, "the config file with the private key is deleted");
});

test("a stop while waiting for wireproxy to listen kills it", async () => {
  files.clear();
  const proc = fakeProcess();
  fake.call = async () => proc;
  const bridge = new WireGuardBridge(CONFIG, () => {});
  const starting = bridge.start();
  await new Promise(r => setTimeout(r, 20));
  bridge.stop();
  await assert.rejects(starting, /stopped/);
  assert.ok(proc.killed);
  assert.equal(files.size, 0);
});
