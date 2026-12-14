/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/. */

// node --test components/tor/tests/*.test.mjs
//
// TorProcess's start, stop and restart with fake tor processes: a restart's
// old tor may never clear the new one, a start that is stopped kills what it
// started, and a failed start can be tried again
// (docs/AUDIT-STABILITY-2026-12.md S-T1).
import { registerHooks } from "node:module";
import { test } from "node:test";
import assert from "node:assert/strict";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const modules = path.join(path.dirname(path.dirname(fileURLToPath(import.meta.url))), "modules");
const stub = source => `data:text/javascript,${encodeURIComponent(source)}`;
const MAP = {
  "resource://gre/modules/AppConstants.sys.mjs": stub('export const AppConstants = { platform: "linux" };'),
  "resource:///modules/sadimtor/TorConfig.sys.mjs": pathToFileURL(path.join(modules, "TorConfig.sys.mjs")).href,
  "resource:///modules/sadimtor/TorControl.sys.mjs": stub(
    "export const TorControl = { connect: (...a) => globalThis.fake.connect(...a) };" +
      "export const applyBridgesTo = async () => {};"
  ),
  "resource:///modules/sadimtor/TorPaths.sys.mjs": stub("export const TorPaths = globalThis.fake.paths;"),
};
registerHooks({
  resolve(specifier, context, next) {
    return MAP[specifier] ? { url: MAP[specifier], shortCircuit: true } : next(specifier, context);
  },
});

const prefs = new Map();
const lazyModules = {
  Subprocess: { call: o => globalThis.fake.spawn(o) },
  setTimeout: (f, ms) => setTimeout(f, Math.min(ms, 5)),
  clearTimeout: t => clearTimeout(t),
};
globalThis.ChromeUtils = {
  defineESModuleGetters(target, map) {
    for (const name of Object.keys(map)) {
      Object.defineProperty(target, name, { get: () => lazyModules[name] });
    }
  },
  generateQI: () => () => {},
};
globalThis.Services = {
  prefs: { setIntPref: (k, v) => prefs.set(k, v), getIntPref: (k, d) => prefs.get(k) ?? d },
  obs: { notifyObservers() {} },
  appinfo: { processID: 1 },
};
globalThis.Cc = new Proxy({}, { get: () => ({ getService: () => ({ registerChannelFilter() {} }) }) });
globalThis.Ci = { nsIProtocolProxyService: {} };
globalThis.IOUtils = {
  makeDirectory: async () => {},
  write: async () => {},
  remove: async () => {},
  readJSON: async () => globalThis.fake.ptConfig(),
  exists: async () => true,
  readUTF8: async () => "PORT=127.0.0.1:9151\n",
};

/** A fake tor: wait() resolves when it is killed or exits by itself. */
function fakeProcess() {
  let exit;
  const proc = {
    killed: false,
    exited: new Promise(r => (exit = r)),
    kill() {
      proc.killed = true;
      // Real processes report their exit later, after the caller moved on.
      setTimeout(() => exit({ exitCode: 0 }), 1);
    },
    wait: () => proc.exited,
    stdout: { readString: async () => "" },
  };
  return proc;
}

function fakeControl() {
  const control = {
    closed: false,
    onClose: null,
    close() {
      control.closed = true;
    },
    command: async () => "",
    getInfo: async key => (key == "net/listeners/socks" ? '"127.0.0.1:9150"' : ""),
  };
  return control;
}

globalThis.fake = {
  spawned: [],
  controls: [],
  ptConfig: async () => ({}),
  paths: {
    forTorInstance: () => ({
      data: "/d", empty: "/e", portFile: "/p", ptConfig: "/pt", bridges: "/b", settings: "/s",
      cookie: "/c", exe: "/tor", bin: "/", ptRelative: "pt/",
    }),
    readBridges: async () => ({ type: "none" }),
    readSettings: async () => ({ autoBridges: false }),
    writeBridges: async () => {},
  },
  spawn: async () => {
    const proc = fakeProcess();
    globalThis.fake.spawned.push(proc);
    return proc;
  },
  connect: async () => {
    const control = fakeControl();
    globalThis.fake.controls.push(control);
    return control;
  },
};

const { TorProcess, CLOSED_PORT } = await import("../modules/TorProcess.sys.mjs");
const settle = () => new Promise(r => setTimeout(r, 20));

function reset() {
  TorProcess.stop();
  globalThis.fake.spawned = [];
  globalThis.fake.controls = [];
  globalThis.fake.ptConfig = async () => ({});
}

test("a restart's old tor does not clear the new one", async () => {
  reset();
  await TorProcess.start();
  const [first] = globalThis.fake.spawned;
  await TorProcess.restart();
  await settle(); // the first tor's exit arrives after the new one started
  const second = globalThis.fake.spawned[1];
  assert.ok(first.killed);
  assert.equal(TorProcess.process, second);
  assert.equal(TorProcess.control, globalThis.fake.controls[1]);
  assert.notEqual(TorProcess.status.state, "error");
  assert.equal(prefs.get("network.proxy.socks_port"), 9150);
});

test("the old control connection closing does not clear the new one", async () => {
  reset();
  await TorProcess.start();
  const [oldControl] = globalThis.fake.controls;
  await TorProcess.restart();
  oldControl.onClose();
  assert.equal(TorProcess.control, globalThis.fake.controls[1]);
});

test("a stop while tor starts kills the tor it started", async () => {
  reset();
  let release;
  globalThis.fake.ptConfig = () => new Promise(r => (release = r));
  const starting = TorProcess.start();
  await settle();
  TorProcess.stop();
  globalThis.fake.ptConfig = async () => ({});
  release({});
  await starting;
  assert.equal(globalThis.fake.spawned.length, 0);
  assert.equal(TorProcess.process, null);
  assert.equal(TorProcess.status.state, "stopped");
  assert.equal(prefs.get("network.proxy.socks_port"), CLOSED_PORT);
});

test("a stop after tor spawned kills it and closes the control connection", async () => {
  reset();
  let release;
  const connect = globalThis.fake.connect;
  globalThis.fake.connect = () => new Promise(r => (release = r));
  const starting = TorProcess.start();
  await settle();
  TorProcess.stop();
  const control = fakeControl();
  release(control);
  await starting;
  globalThis.fake.connect = connect;
  assert.ok(globalThis.fake.spawned[0].killed);
  assert.ok(control.closed);
  assert.equal(TorProcess.control, null);
});

test("a failed start can be tried again", async () => {
  reset();
  globalThis.fake.ptConfig = async () => {
    throw new Error("no pt_config.json");
  };
  await TorProcess.start();
  assert.equal(TorProcess.status.state, "stopped");
  globalThis.fake.ptConfig = async () => ({});
  await TorProcess.start();
  assert.equal(globalThis.fake.spawned.length, 1);
  assert.equal(TorProcess.process, globalThis.fake.spawned[0]);
});

test("tor exiting by itself is reported", async () => {
  reset();
  await TorProcess.start();
  const [proc] = globalThis.fake.spawned;
  proc.kill(); // as if tor died
  await settle();
  assert.equal(TorProcess.process, null);
  assert.equal(TorProcess.status.state, "error");
  assert.equal(prefs.get("network.proxy.socks_port"), CLOSED_PORT);
  reset();
});
