/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/. */

// Runs inside the Tor window's own Sadim process only. Starts the bundled
// tor, owns it through the control port (tor exits when this process does),
// points the proxy at tor's SOCKS port once tor has one, and reports progress
// to about:sadim-tor and the toolbar through the "sadim-tor-status"
// notification.
//
// States: starting, connecting, connected, blocked (tor runs but has made no
// progress for STALL_MS, or every built-in bridge was tried), error (tor
// itself failed) and stopped. When the direct connection is blocked the page
// offers the built-in bridges; with the user's "try them without asking" it
// tries them at once. Either way they are tried one by one (AUTO_BRIDGES) and
// the one that connects is saved for the next launch.

import { AppConstants } from "resource://gre/modules/AppConstants.sys.mjs";
import {
  STALL_MS,
  bridgeLinesFor,
  circuitFor,
  isClockSkew,
  nextAutoBridge,
  parseBootstrap,
  parseCircuits,
  parsePortFile,
  parseRelay,
  parseSocksListeners,
  problemKind,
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
  clearTimeout: "resource://gre/modules/Timer.sys.mjs",
});

// Until tor reports its SOCKS port the proxy points here. Nothing listens on
// it, so a page that loads too early fails instead of going direct.
export const CLOSED_PORT = 9;
const PORT_FILE_WAIT_MS = 30000;
const LOG_LINES = 200;

function freshStatus() {
  return {
    state: "stopped",
    progress: 0,
    tag: "",
    summary: "",
    warning: null,
    reason: null,
    error: null,
    // Why a blocked connection is stuck: TorConfig.problemKind, or "bridges"
    // once every built-in bridge was tried.
    problem: null,
    clockSkew: false,
    // The bridge in use: "" for a direct connection.
    bridge: "",
    // Built-in bridges tried in this round, and whether the round runs.
    tried: [],
    trying: false,
    // The built-in bridge that connected in this round, saved for next time.
    found: "",
  };
}

export const TorProcess = {
  status: freshStatus(),
  log: [],
  control: null,
  process: null,
  _starting: null,
  // Raised by every stop(). A start that sees it change stops itself, and
  // only the newest tor process may report its exit, so a restart's old tor
  // can never clear the new one (docs/AUDIT-STABILITY-2026-12.md S-T1).
  _generation: 0,
  _stallTimer: null,
  // The SOCKS password half of each site's isolation. A new nonce for a site
  // gives it a new circuit; a new default nonce gives every site one.
  _nonce: crypto.randomUUID(),
  _siteNonces: new Map(),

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
      let generation = this._generation;
      let starting = this._start(generation).catch(e => {
        if (generation != this._generation) {
          // Stopped while starting: nothing failed.
          return;
        }
        console.error("Sadim Tor:", e);
        this._closePort();
        this._set({ state: "error", error: String(e.message ?? e) });
        // stop() also clears _starting, so the next start() tries again.
        this.stop();
      });
      this._starting = starting;
    }
    return this._starting;
  },

  _checkGeneration(generation) {
    if (generation != this._generation) {
      throw new Error("tor stopped while starting");
    }
  },

  async _start(generation) {
    this._closePort();
    this._registerIsolation();
    let paths = TorPaths.forTorInstance();
    let [choice, settings] = await Promise.all([
      TorPaths.readBridges(paths.bridges),
      TorPaths.readSettings(paths.settings),
    ]);
    this._checkGeneration(generation);
    this.status = freshStatus();
    this._set({
      state: "starting",
      bridge: choice.type == "none" ? "" : choice.type,
      trying: false,
    });
    this._autoBridges = settings.autoBridges;
    await IOUtils.makeDirectory(paths.data, { permissions: 0o700 });
    await IOUtils.write(paths.empty, new Uint8Array());
    await IOUtils.remove(paths.portFile, { ignoreAbsent: true });

    let ptConfig = await IOUtils.readJSON(paths.ptConfig);
    this._checkGeneration(generation);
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

    let proc = await lazy.Subprocess.call({
      command: paths.exe,
      arguments: args,
      workdir: paths.bin,
      environment:
        AppConstants.platform == "linux" ? { LD_LIBRARY_PATH: paths.bin } : {},
      environmentAppend: true,
      stderr: "stdout",
    });
    if (generation != this._generation) {
      proc.kill();
      this._checkGeneration(generation);
    }
    this.process = proc;
    this._readLog(proc);
    proc.wait().then(({ exitCode }) => {
      if (this.process == proc) {
        this._exited(exitCode);
      }
    });

    let port = await this._waitForPortFile(paths.portFile, generation);
    let control = await TorControl.connect(port, paths.cookie, line =>
      this._event(line)
    );
    if (generation != this._generation) {
      control.close();
      this._checkGeneration(generation);
    }
    this.control = control;
    control.onClose = () => {
      if (this.control == control) {
        this.control = null;
      }
    };
    // Tor exits as soon as this connection closes, so it never outlives the
    // window, even if Sadim crashes.
    await control.command("TAKEOWNERSHIP");
    await control.command("RESETCONF __OwningControllerProcess");
    await control.command("SETEVENTS STATUS_CLIENT STATUS_GENERAL");

    let socks = parseSocksListeners(
      await control.getInfo("net/listeners/socks")
    );
    if (!socks) {
      throw new Error("tor has no SOCKS port");
    }
    this._checkGeneration(generation);
    Services.prefs.setIntPref("network.proxy.socks_port", socks);

    let phase = parseBootstrap(
      await control.getInfo("status/bootstrap-phase")
    );
    this._checkGeneration(generation);
    if (phase) {
      this._bootstrap(phase);
    }
    this._watchStall();
  },

  async _waitForPortFile(path, generation) {
    let deadline = Date.now() + PORT_FILE_WAIT_MS;
    while (Date.now() < deadline) {
      this._checkGeneration(generation);
      if (!this.process) {
        throw new Error("tor exited while starting");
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
    if (isClockSkew(line)) {
      this.status.clockSkew = true;
      return;
    }
    let phase = parseBootstrap(line);
    if (phase) {
      this._bootstrap(phase);
    }
  },

  _bootstrap(phase) {
    let moved = phase.progress != this.status.progress;
    let connected = phase.progress >= 100;
    let update = {
      progress: phase.progress,
      tag: phase.tag,
      summary: phase.summary,
      warning: phase.warning ?? (connected ? null : this.status.warning),
      reason: phase.reason ?? (connected ? null : this.status.reason),
      error: null,
    };
    if (connected) {
      update.state = "connected";
      update.problem = null;
      if (this.status.trying) {
        // Remember the bridge that got through, as Tor Browser's Connection
        // Assist does, so the next launch starts with it.
        update.trying = false;
        update.found = this.status.bridge;
        TorPaths.writeBridges(TorPaths.forTorInstance().bridges, {
          type: this.status.bridge,
        }).catch(e => console.error("Sadim Tor:", e));
      }
      this._clearStall();
    } else if (this.status.state != "blocked" || moved) {
      update.state = "connecting";
      update.problem = null;
    }
    this._set(update);
    if (!connected && moved) {
      this._watchStall();
    }
  },

  // Start, or start again, the wait for progress.
  _watchStall() {
    this._clearStall();
    if (this.status.state == "connected") {
      return;
    }
    this._stallTimer = lazy.setTimeout(() => this._stalled(), STALL_MS);
  },

  _clearStall() {
    if (this._stallTimer) {
      lazy.clearTimeout(this._stallTimer);
      this._stallTimer = null;
    }
  },

  _stalled() {
    this._stallTimer = null;
    if (!this.control || !["starting", "connecting"].includes(this.status.state)) {
      return;
    }
    let kind = problemKind(this.status);
    if (kind == "clock") {
      this._set({ state: "blocked", problem: "clock", trying: false });
      return;
    }
    if (this.status.trying || (this._autoBridges && !this.status.bridge)) {
      this._tryNextBridge();
      return;
    }
    this._set({ state: "blocked", problem: kind });
  },

  /**
   * Try the built-in bridges one by one, starting now. Called from the
   * "Connect with a bridge" button, or by itself when the user chose that.
   */
  async tryBridges() {
    if (!this.control) {
      await this.restart();
    }
    let tried = this.status.bridge && this.status.bridge != "custom" ? [this.status.bridge] : [];
    this._set({ trying: true, tried, found: "" });
    return this._tryNextBridge();
  },

  async _tryNextBridge() {
    let type = nextAutoBridge(this.status.tried);
    if (!type || !this.control) {
      this._set({ state: "blocked", problem: "bridges", trying: false });
      return;
    }
    this._set({
      state: "connecting",
      progress: 0,
      warning: null,
      reason: null,
      problem: null,
      bridge: type,
      trying: true,
      tried: [...this.status.tried, type],
    });
    try {
      await applyBridgesTo(this.control, { type }, TorPaths.forTorInstance());
    } catch (e) {
      console.error("Sadim Tor:", e);
    }
    this._watchStall();
    this._waitForCircuit(this.control);
  },

  _exited(exitCode) {
    this.process = null;
    this._closePort();
    this._clearStall();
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
    this._set({
      state: "connecting",
      progress: 0,
      warning: null,
      reason: null,
      error: null,
      problem: null,
      bridge: choice.type == "none" ? "" : choice.type,
      trying: false,
      tried: [],
      found: "",
    });
    await applyBridgesTo(this.control, choice, paths);
    this._watchStall();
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

  /** Retry after an error or a block, with the saved bridge choice. */
  async restart() {
    this.stop();
    return this.start();
  },

  stop() {
    this._generation++;
    this._starting = null;
    this._closePort();
    this._clearStall();
    this.status.state = "stopped";
    this.control?.close();
    this.control = null;
    this.process?.kill();
    this.process = null;
  },

  /** The SOCKS password for a site: its own nonce, or the window's. */
  nonceFor(site) {
    return this._siteNonces.get(site) ?? this._nonce;
  },

  /**
   * "New circuit for this site": the site's next connections go over a new
   * circuit, because tor isolates by SOCKS user name and password. The
   * caller reloads the tab.
   *
   * @param {string} site
   */
  newCircuitFor(site) {
    this._siteNonces.set(site, crypto.randomUUID());
  },

  /**
   * The relays of the circuit a site's pages use now, entry first, or null
   * before it has one.
   *
   * @param {string} site as isolationKey returns it
   * @returns {Promise<{relays: {nickname: string, address: string}[], bridge: string}|null>}
   */
  async circuitForSite(site) {
    let control = this.control;
    if (!control || this.status.state != "connected") {
      return null;
    }
    let circuit = circuitFor(
      parseCircuits(await control.getInfo("circuit-status")),
      site,
      this.nonceFor(site)
    );
    if (!circuit) {
      return null;
    }
    let relays = [];
    for (let hop of circuit.path) {
      let relay = null;
      try {
        relay = parseRelay(await control.getInfo(`ns/id/${hop.fingerprint}`));
      } catch (e) {
        // A bridge is not in the consensus.
      }
      relays.push(relay ?? { nickname: hop.nickname, address: "" });
    }
    return { relays, bridge: this.status.bridge };
  },

  /**
   * New identity: close every Tor window's tabs and open one fresh window,
   * clear everything the session kept (cookies, cache, site data,
   * permissions, history of closed tabs), give every site a new circuit and
   * ask tor for new circuits for everything else (SIGNAL NEWNYM).
   */
  async newIdentity() {
    this._nonce = crypto.randomUUID();
    this._siteNonces.clear();
    let old = [...Services.wm.getEnumerator("navigator:browser")];
    let win = Services.wm.getMostRecentWindow("navigator:browser");
    let fresh = win.OpenBrowserWindow();
    await new Promise(resolve => {
      let observer = subject => {
        if (subject == fresh) {
          Services.obs.removeObserver(observer, "browser-delayed-startup-finished");
          resolve();
        }
      };
      Services.obs.addObserver(observer, "browser-delayed-startup-finished");
    });
    // No page may hold the windows open with a "leave this page?" question.
    Services.prefs.setBoolPref("dom.disable_beforeunload", true);
    try {
      for (let w of old) {
        w.close();
      }
    } finally {
      Services.prefs.clearUserPref("dom.disable_beforeunload");
    }
    Services.obs.notifyObservers(null, "browser:purge-session-history");
    await new Promise(resolve =>
      Services.clearData.deleteData(Ci.nsIClearDataService.CLEAR_ALL, resolve)
    );
    let control = this.control;
    if (control) {
      for (let circuit of parseCircuits(await control.getInfo("circuit-status"))) {
        await control.command(`CLOSECIRCUIT ${circuit.id}`).catch(() => {});
      }
      await control.command("SIGNAL NEWNYM").catch(() => {});
    }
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
        let site = isolationKey(channel);
        cb.onProxyFilterResult(
          pps.newProxyInfoWithAuth(
            "socks",
            "127.0.0.1",
            port,
            site,
            this.nonceFor(site),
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

/**
 * The site a request belongs to: the site of the tab's top-level page.
 *
 * @param {nsIChannel} channel
 */
export function isolationKey(channel) {
  try {
    let info = channel.loadInfo;
    let uri =
      info?.externalContentPolicyType == Ci.nsIContentPolicy.TYPE_DOCUMENT
        ? channel.URI
        : (info?.browsingContext?.top?.currentURI ??
          info?.loadingPrincipal?.URI ??
          info?.triggeringPrincipal?.URI);
    return siteOf(uri);
  } catch (e) {}
  return "--unknown--";
}

/** @param {nsIURI} uri */
export function siteOf(uri) {
  if (uri?.host) {
    try {
      return Services.eTLD.getSchemelessSite(uri);
    } catch (e) {
      return uri.host;
    }
  }
  return "--unknown--";
}
