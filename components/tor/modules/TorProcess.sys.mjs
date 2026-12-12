/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/. */

// Runs inside the Tor window's own Sadim process only. Starts the bundled
// tor, owns it through the control port (tor exits when this process does),
// points the proxy at tor's SOCKS port once tor has one, and reports progress
// to the about:sadim-tor page through the "sadim-tor-status" notification.

import { AppConstants } from "resource://gre/modules/AppConstants.sys.mjs";
import {
  bridgeLinesFor,
  parseBootstrap,
  parseCircuits,
  parsePortFile,
  parseSocksListeners,
  torArguments,
  transportPluginsFor,
} from "resource:///modules/sadimtor/TorConfig.sys.mjs";
import {
  TorControl,
  applyBridgesTo,
} from "resource:///modules/sadimtor/TorControl.sys.mjs";
import { TorPaths } from "resource:///modules/sadimtor/TorPaths.sys.mjs";

const lazy = {};
ChromeUtils.defineESModuleGetters(lazy, {
  Subprocess: "resource://gre/modules/Subprocess.sys.mjs",
  setTimeout: "resource://gre/modules/Timer.sys.mjs",
});

// Until tor reports its SOCKS port the proxy points here. Nothing listens on
// it, so a page that loads too early fails instead of going direct.
export const CLOSED_PORT = 9;
const PORT_FILE_WAIT_MS = 30000;
const LOG_LINES = 200;

export const TorProcess = {
  /** @type {{state: string, progress: number, tag: string, summary: string, warning: string|null, error: string|null}} */
  status: {
    state: "stopped",
    progress: 0,
    tag: "",
    summary: "",
    warning: null,
    error: null,
  },
  log: [],
  control: null,
  process: null,
  _starting: null,
  _nonce: crypto.randomUUID(),

  _set(update) {
    Object.assign(this.status, update);
    Services.obs.notifyObservers(
      null,
      "sadim-tor-status",
      JSON.stringify(this.status)
    );
  },

  /** Start tor once; later calls wait for the same start. */
  start() {
    if (!this._starting) {
      this._starting = this._start().catch(e => {
        console.error("Sadim Tor:", e);
        this._closePort();
        this._set({ state: "error", error: String(e.message ?? e) });
        this.stop();
      });
    }
    return this._starting;
  },

  async _start() {
    this._closePort();
    this._registerIsolation();
    this._set({
      state: "starting",
      progress: 0,
      tag: "",
      summary: "",
      warning: null,
      error: null,
    });
    let paths = TorPaths.forTorInstance();
    await IOUtils.makeDirectory(paths.data, { permissions: 0o700 });
    await IOUtils.write(paths.empty, new Uint8Array());
    await IOUtils.remove(paths.portFile, { ignoreAbsent: true });

    let ptConfig = await IOUtils.readJSON(paths.ptConfig);
    let choice = await TorPaths.readBridges(paths.bridges);
    let bridges = bridgeLinesFor(choice, ptConfig);
    let args = torArguments({
      emptyFile: paths.empty,
      dataDir: paths.data,
      portFile: paths.portFile,
      cookieFile: paths.cookie,
      ownerPid: Services.appinfo.processID,
      bridges,
      plugins: transportPluginsFor(bridges, ptConfig, paths.ptRelative),
    });

    this.process = await lazy.Subprocess.call({
      command: paths.exe,
      arguments: args,
      workdir: paths.bin,
      environment:
        AppConstants.platform == "linux" ? { LD_LIBRARY_PATH: paths.bin } : {},
      environmentAppend: true,
      stderr: "stdout",
    });
    this._readLog(this.process);
    this.process.wait().then(({ exitCode }) => this._exited(exitCode));

    let port = await this._waitForPortFile(paths.portFile);
    this.control = await TorControl.connect(port, paths.cookie, line =>
      this._event(line)
    );
    this.control.onClose = () => {
      this.control = null;
    };
    // Tor exits as soon as this connection closes, so it never outlives the
    // window, even if Sadim crashes.
    await this.control.command("TAKEOWNERSHIP");
    await this.control.command("RESETCONF __OwningControllerProcess");
    await this.control.command("SETEVENTS STATUS_CLIENT");

    let socks = parseSocksListeners(
      await this.control.getInfo("net/listeners/socks")
    );
    if (!socks) {
      throw new Error("tor has no SOCKS port");
    }
    Services.prefs.setIntPref("network.proxy.socks_port", socks);

    let phase = parseBootstrap(
      await this.control.getInfo("status/bootstrap-phase")
    );
    if (phase) {
      this._bootstrap(phase);
    }
  },

  async _waitForPortFile(path) {
    let deadline = Date.now() + PORT_FILE_WAIT_MS;
    while (Date.now() < deadline) {
      if (!this.process) {
        throw new Error("tor stopped while starting");
      }
      if (await IOUtils.exists(path)) {
        let port = parsePortFile(await IOUtils.readUTF8(path));
        if (port) {
          return port;
        }
      }
      await new Promise(r => lazy.setTimeout(r, 100));
    }
    throw new Error("tor did not open its control port");
  },

  async _readLog(proc) {
    let rest = "";
    let chunk;
    try {
      while ((chunk = await proc.stdout.readString())) {
        let lines = (rest + chunk).split("\n");
        rest = lines.pop();
        this.log.push(...lines);
        this.log.splice(0, Math.max(0, this.log.length - LOG_LINES));
      }
    } catch (e) {}
  },

  _event(line) {
    let phase = parseBootstrap(line);
    if (phase) {
      this._bootstrap(phase);
    }
  },

  _bootstrap(phase) {
    this._set({
      state: phase.progress >= 100 ? "connected" : "connecting",
      progress: phase.progress,
      tag: phase.tag,
      summary: phase.summary,
      warning: phase.warning ?? (phase.progress >= 100 ? null : this.status.warning),
      error: null,
    });
  },

  _exited(exitCode) {
    this.process = null;
    this._closePort();
    if (this.status.state != "stopped") {
      this._set({
        state: "error",
        error: `tor exited (${exitCode})`,
      });
    }
    this._starting = null;
  },

  _closePort() {
    Services.prefs.setIntPref("network.proxy.socks_port", CLOSED_PORT);
  },

  /**
   * Use new bridges now: tor reconnects through them. Called after the user
   * changes the choice on about:sadim-tor or in Settings.
   *
   * @param {{type: string, custom?: string}} choice
   */
  async applyBridges(choice) {
    if (!this.control) {
      return this.start();
    }
    let paths = TorPaths.forTorInstance();
    this._set({ state: "connecting", progress: 0, warning: null, error: null });
    await applyBridgesTo(this.control, choice, paths);
    this._waitForCircuit(this.control);
    return undefined;
  },

  // tor sends no new bootstrap events when it was already connected, so ask
  // until it has built a circuit over the new route (applyBridgesTo closed
  // the old ones).
  async _waitForCircuit(control) {
    while (control == this.control && this.status.state == "connecting") {
      try {
        let phase = parseBootstrap(await control.getInfo("status/bootstrap-phase"));
        let built = parseCircuits(await control.getInfo("circuit-status")).some(
          c => c.status == "BUILT"
        );
        if (phase && (phase.progress < 100 || built)) {
          this._bootstrap(phase);
        }
      } catch (e) {
        return;
      }
      await new Promise(r => lazy.setTimeout(r, 1000));
    }
  },

  /** Retry after an error. */
  async restart() {
    this.stop();
    this._starting = null;
    return this.start();
  },

  stop() {
    this._closePort();
    this.status.state = "stopped";
    this.control?.close();
    this.control = null;
    this.process?.kill();
    this.process = null;
  },

  // Each site gets its own Tor circuit: tor isolates streams by SOCKS user
  // name (IsolateSOCKSAuth), and the user name here is the site of the tab's
  // top-level page.
  _registerIsolation() {
    if (this._filter) {
      return;
    }
    let pps = Cc["@mozilla.org/network/protocol-proxy-service;1"].getService(
      Ci.nsIProtocolProxyService
    );
    this._filter = {
      QueryInterface: ChromeUtils.generateQI(["nsIProtocolProxyChannelFilter"]),
      applyFilter: (channel, proxy, cb) => {
        let port = Services.prefs.getIntPref(
          "network.proxy.socks_port",
          CLOSED_PORT
        );
        cb.onProxyFilterResult(
          pps.newProxyInfoWithAuth(
            "socks",
            "127.0.0.1",
            port,
            isolationKey(channel),
            this._nonce,
            "",
            "",
            Ci.nsIProxyInfo.TRANSPARENT_PROXY_RESOLVES_HOST,
            0xffffffff,
            null
          )
        );
      },
    };
    pps.registerChannelFilter(this._filter, 0);
  },
};

function isolationKey(channel) {
  try {
    let info = channel.loadInfo;
    let uri =
      info?.externalContentPolicyType == Ci.nsIContentPolicy.TYPE_DOCUMENT
        ? channel.URI
        : (info?.browsingContext?.top?.currentURI ??
          info?.loadingPrincipal?.URI ??
          info?.triggeringPrincipal?.URI);
    if (uri?.host) {
      try {
        return Services.eTLD.getSchemelessSite(uri);
      } catch (e) {
        return uri.host;
      }
    }
  } catch (e) {}
  return "--unknown--";
}
