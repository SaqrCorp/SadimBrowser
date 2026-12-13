/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/. */

// A client for tor's control port (control-spec.txt), on loopback only, with
// cookie authentication. Commands run one at a time; asynchronous events go
// to the onEvent callback.

import {
  ReplyReader,
  bridgeCommands,
  bridgeLinesFor,
  getInfoValue,
  parseCircuits,
  transportPluginsFor,
} from "resource:///modules/sadimtor/TorConfig.sys.mjs";

/**
 * Switch a running tor to the bridges of a saved choice.
 *
 * @param {TorControl} control
 * @param {{type: string, custom?: string}} choice
 * @param {{ptConfig: string, ptRelative: string}} paths
 */
export async function applyBridgesTo(control, choice, paths) {
  let ptConfig = await IOUtils.readJSON(paths.ptConfig);
  let bridges = bridgeLinesFor(choice, ptConfig);
  let plugins = transportPluginsFor(bridges, ptConfig, paths.ptRelative);
  try {
    for (let command of bridgeCommands(bridges, plugins)) {
      await control.command(command);
    }
  } catch (e) {
    // tor refused the new route and keeps the old one: turn the network
    // back on for it.
    await control.command("SETCONF DisableNetwork=0").catch(() => {});
    throw e;
  }
  // Nothing may keep using the old route: close every circuit built over it.
  for (let circuit of parseCircuits(await control.getInfo("circuit-status"))) {
    await control.command(`CLOSECIRCUIT ${circuit.id}`).catch(() => {});
  }
  await control.command("SIGNAL NEWNYM");
}

const lazy = {};
ChromeUtils.defineESModuleGetters(lazy, {
  setTimeout: "resource://gre/modules/Timer.sys.mjs",
  clearTimeout: "resource://gre/modules/Timer.sys.mjs",
});

const COMMAND_TIMEOUT_MS = 20000;

export class TorControl {
  /**
   * Connect to 127.0.0.1:port and authenticate with the cookie file.
   *
   * @param {number} port
   * @param {string} cookiePath
   * @param {(event: string) => void} [onEvent]
   * @returns {Promise<TorControl>}
   */
  static async connect(port, cookiePath, onEvent) {
    let cookie = await IOUtils.read(cookiePath);
    if (cookie.length != 32) {
      throw new Error("tor's control cookie is not 32 bytes");
    }
    let control = new TorControl(port, onEvent);
    let hex = Array.from(cookie, b => b.toString(16).padStart(2, "0")).join("");
    await control.command(`AUTHENTICATE ${hex}`);
    return control;
  }

  constructor(port, onEvent) {
    this.onEvent = onEvent ?? (() => {});
    this.onClose = () => {};
    this.reader = new ReplyReader();
    this.pending = [];
    this.closed = false;
    let sts = Cc["@mozilla.org/network/socket-transport-service;1"].getService(
      Ci.nsISocketTransportService
    );
    this.transport = sts.createTransport([], "127.0.0.1", port, null, null);
    this.output = this.transport.openOutputStream(
      Ci.nsITransport.OPEN_BLOCKING,
      0,
      0
    );
    this.input = this.transport
      .openInputStream(0, 0, 0)
      .QueryInterface(Ci.nsIAsyncInputStream);
    this.scriptable = Cc["@mozilla.org/scriptableinputstream;1"].createInstance(
      Ci.nsIScriptableInputStream
    );
    this.scriptable.init(this.input);
    this._wait();
  }

  _wait() {
    this.input.asyncWait(
      {
        QueryInterface: ChromeUtils.generateQI(["nsIInputStreamCallback"]),
        onInputStreamReady: () => this._read(),
      },
      0,
      0,
      Services.tm.currentThread
    );
  }

  _read() {
    let chunk;
    try {
      let available = this.input.available();
      chunk = available ? this.scriptable.readBytes(available) : "";
    } catch (e) {
      this.close(e);
      return;
    }
    if (!chunk) {
      this.close(new Error("tor closed the control connection"));
      return;
    }
    for (let reply of this.reader.push(chunk)) {
      if (reply.code == 650) {
        for (let line of reply.lines) {
          try {
            this.onEvent(line.text);
          } catch (e) {
            console.error(e);
          }
        }
        continue;
      }
      let waiter = this.pending.shift();
      if (!waiter) {
        continue;
      }
      lazy.clearTimeout(waiter.timer);
      if (reply.code >= 200 && reply.code < 300) {
        waiter.resolve(reply);
      } else {
        waiter.reject(
          new Error(`tor: ${reply.code} ${reply.lines.map(l => l.text).join(" ")}`)
        );
      }
    }
    this._wait();
  }

  /**
   * Send one command and wait for its reply.
   *
   * @param {string} line without the trailing CRLF
   */
  command(line) {
    if (this.closed) {
      return Promise.reject(new Error("tor's control connection is closed"));
    }
    if (/[\r\n]/.test(line)) {
      return Promise.reject(new Error("a control command is one line"));
    }
    return new Promise((resolve, reject) => {
      let waiter = { resolve, reject };
      waiter.timer = lazy.setTimeout(() => {
        reject(new Error(`tor did not answer ${line.split(" ")[0]}`));
        this.close();
      }, COMMAND_TIMEOUT_MS);
      this.pending.push(waiter);
      let bytes = line + "\r\n";
      try {
        this.output.write(bytes, bytes.length);
      } catch (e) {
        this.close(e);
      }
    });
  }

  /** @param {string} key */
  async getInfo(key) {
    return getInfoValue(await this.command(`GETINFO ${key}`), key);
  }

  close(reason) {
    if (this.closed) {
      return;
    }
    this.closed = true;
    for (let waiter of this.pending.splice(0)) {
      lazy.clearTimeout(waiter.timer);
      waiter.reject(reason ?? new Error("tor's control connection closed"));
    }
    try {
      this.input.close();
      this.output.close();
      this.transport.close(Cr.NS_OK);
    } catch (e) {}
    this.onClose(reason);
  }
}
