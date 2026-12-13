/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/. */

// The WireGuard bridge. A browser cannot open a WireGuard tunnel without a
// system driver, so Sadim ships wireproxy (ISC, github.com/windtf/wireproxy,
// pinned in vpn/wireproxy.json): a userspace WireGuard client that offers the tunnel as
// a SOCKS5 proxy. Sadim starts one per connection in use, on a free loopback
// port, with a random user name and password, and points the connection's
// scope at it.
//
// The bridge's configuration carries the private key. It is written to the
// profile folder readable by the user only, and deleted as soon as the bridge
// is listening (wireproxy reads it once, at start).

import { AppConstants } from "resource://gre/modules/AppConstants.sys.mjs";
import {
  isBridgeFile,
  randomToken,
  removeEach,
  renderWireproxy,
} from "moz-src:///browser/components/sadimvpn/SadimVPNConfig.sys.mjs";

const lazy = {};
ChromeUtils.defineESModuleGetters(lazy, {
  Subprocess: "resource://gre/modules/Subprocess.sys.mjs",
  setTimeout: "resource://gre/modules/Timer.sys.mjs",
  clearTimeout: "resource://gre/modules/Timer.sys.mjs",
});

const START_TIMEOUT_MS = 10000;

function randomBytes(n) {
  return crypto.getRandomValues(new Uint8Array(n));
}

/** A loopback port nothing listens on at this moment. */
export function freeLoopbackPort() {
  let socket = Cc["@mozilla.org/network/server-socket;1"].createInstance(
    Ci.nsIServerSocket
  );
  socket.init(-1, true, 1);
  let port = socket.port;
  socket.close();
  return port;
}

/**
 * Resolves true once something accepts a TCP connection at host:port, false
 * on refusal or after timeoutMs.
 */
export function tcpReachable(host, port, timeoutMs = 5000) {
  return new Promise(resolve => {
    let settled = false;
    let transport;
    let timer;
    let done = ok => {
      if (settled) {
        return;
      }
      settled = true;
      lazy.clearTimeout(timer);
      try {
        transport?.close(Cr.NS_OK);
      } catch {}
      resolve(ok);
    };
    timer = lazy.setTimeout(() => done(false), timeoutMs);
    try {
      let sts = Cc[
        "@mozilla.org/network/socket-transport-service;1"
      ].getService(Ci.nsISocketTransportService);
      transport = sts.createTransport([], host, port, null, null);
      transport.setEventSink(
        {
          onTransportStatus(_t, status) {
            if (status == Ci.nsISocketTransport.STATUS_CONNECTED_TO) {
              done(true);
            }
          },
        },
        Services.tm.mainThread
      );
      let input = transport
        .openInputStream(0, 0, 0)
        .QueryInterface(Ci.nsIAsyncInputStream);
      input.asyncWait(
        {
          onInputStreamReady(stream) {
            try {
              stream.available();
            } catch {
              done(false);
            }
          },
        },
        0,
        0,
        Services.tm.mainThread
      );
    } catch {
      done(false);
    }
  });
}

/**
 * Deletes bridge configs (they hold the private key) that a crash or a kill
 * left behind. Called once at startup, before any bridge runs.
 */
export async function removeBridgeFiles() {
  let dir = PathUtils.join(PathUtils.profileDir, "sadim-vpn");
  let children = [];
  try {
    children = await IOUtils.getChildren(dir);
  } catch {
    return;
  }
  let leftovers = children.filter(path => isBridgeFile(PathUtils.filename(path)));
  let failed = await removeEach(leftovers, path => IOUtils.remove(path, { ignoreAbsent: true }));
  if (failed.length) {
    console.error("Sadim VPN: could not delete left-over bridge configs", failed);
  }
}

export function bridgePath() {
  let file = Services.dirsvc.get("GreBinD", Ci.nsIFile);
  file.append(AppConstants.platform == "win" ? "sadim-wireproxy.exe" : "sadim-wireproxy");
  return file;
}

export class WireGuardBridge {
  #process = null;
  #stopped = false;
  // Set only by stop(): #stopped is also set when the process exits on its own.
  #stopRequested = false;

  /**
   * @param {object} config Parsed WireGuard configuration (parseWireGuard).
   * @param {() => void} onExit Called if the bridge stops on its own.
   */
  constructor(config, onExit) {
    this.config = config;
    this.onExit = onExit;
    this.port = 0;
    this.username = randomToken(24, randomBytes);
    this.password = randomToken(32, randomBytes);
  }

  get running() {
    return !!this.#process && !this.#stopped;
  }

  /**
   * Starts the bridge and resolves once it is listening. Rejects with an
   * Error whose message is a code: "missing", "start" or "timeout".
   */
  async start() {
    let binary = bridgePath();
    if (!binary.exists()) {
      throw new Error("missing");
    }
    this.port = freeLoopbackPort();
    let dir = PathUtils.join(PathUtils.profileDir, "sadim-vpn");
    await IOUtils.makeDirectory(dir, { permissions: 0o700 });
    if (AppConstants.platform != "win") {
      // makeDirectory leaves an existing folder's mode alone.
      await IOUtils.setPermissions(dir, 0o700);
    }
    let confPath = PathUtils.join(dir, `bridge-${this.port}.conf`);
    await IOUtils.writeUTF8(
      confPath,
      renderWireproxy(this.config, {
        port: this.port,
        username: this.username,
        password: this.password,
      })
    );
    if (AppConstants.platform != "win") {
      await IOUtils.setPermissions(confPath, 0o600);
    }
    let proc;
    try {
      proc = await lazy.Subprocess.call({
        command: binary.path,
        arguments: ["--silent", "--config", confPath],
        stdout: "pipe",
        stderr: "pipe",
      });
    } catch (e) {
      await IOUtils.remove(confPath, { ignoreAbsent: true });
      console.error("Sadim VPN: the WireGuard bridge did not start", e);
      throw new Error("start");
    }
    if (this.#stopped) {
      // stop() ran while the bridge was starting, before it had a process to
      // kill (docs/AUDIT-STABILITY-2026-12.md S-V1).
      try {
        proc.kill();
      } catch {}
      await IOUtils.remove(confPath, { ignoreAbsent: true });
      throw new Error("stopped");
    }
    this.#process = proc;
    let exited = false;
    proc.wait().then(() => {
      exited = true;
      if (!this.#stopped) {
        this.#stopped = true;
        this.onExit?.();
      }
    });
    // Drain output so the bridge never blocks on a full pipe. Even with
    // --silent, wireproxy logs every host name it resolves ("Resolving
    // address for ..."), so its output is never shown, kept or logged, not
    // even when it fails to start.
    let listening = false;
    for (let pipe of [proc.stdout, proc.stderr]) {
      (async () => {
        while (await pipe.readString()) {
          // discarded
        }
      })().catch(() => {});
    }
    let deadline = Date.now() + START_TIMEOUT_MS;
    while (!exited && !this.#stopped && Date.now() < deadline) {
      if (await tcpReachable("127.0.0.1", this.port, 1000)) {
        listening = true;
        break;
      }
      await new Promise(r => lazy.setTimeout(r, 150));
    }
    await IOUtils.remove(confPath, { ignoreAbsent: true });
    if (this.#stopRequested) {
      // The kill can make the process exit before this check, so an exit
      // here is still a stop, not a failed start.
      this.stop();
      throw new Error("stopped");
    }
    if (!listening) {
      this.stop();
      console.error(`Sadim VPN: the WireGuard bridge did not listen (${exited ? "it exited" : "timed out"}).`);
      throw new Error(exited ? "start" : "timeout");
    }
  }

  stop() {
    this.#stopRequested = true;
    this.#stopped = true;
    try {
      this.#process?.kill();
    } catch {}
    this.#process = null;
  }
}
