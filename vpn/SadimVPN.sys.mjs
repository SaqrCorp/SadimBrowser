/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/. */

// Sadim's VPN handler: the user's own WireGuard file or proxy, applied to all
// tabs, private windows, one container or one window.
//
// Routing is a channel filter on Firefox's proxy service, the mechanism
// Firefox's own IP Protection uses (toolkit/components/ipprotection/
// IPPChannelFilter.sys.mjs). It is registered last, so an add-on's proxy
// cannot override it, and before the first window, so restored tabs never load
// outside it.
//
// Kill switch: a request in a scope with a VPN always gets that VPN's proxy
// and never a direct fallback. When the connection is down it gets a loopback
// port nothing listens on, the load fails with "proxy refused", and the error
// page shows its VPN state (patches/0071). settings/locked-prefs.js locks the three
// prefs that could still send such a request direct:
// network.proxy.failover_direct (Firefox's own requests retry direct after a
// proxy failure), network.proxy.retry_failed_proxies (a failed proxy is
// dropped from the answer) and network.proxy.allow_bypass (a request asks to
// skip proxies).

import { XPCOMUtils } from "resource://gre/modules/XPCOMUtils.sys.mjs";
import {
  INHERIT,
  OFF,
  describeWireGuard,
  isLocalDestination,
  parseTrace,
  parseWireGuard,
  resolveRule,
  retryGap,
} from "moz-src:///browser/components/sadimvpn/SadimVPNConfig.sys.mjs";

const lazy = XPCOMUtils.declareLazy({
  ProxyService: {
    service: "@mozilla.org/network/protocol-proxy-service;1",
    iid: Ci.nsIProtocolProxyService,
  },
  NetUtil: "resource://gre/modules/NetUtil.sys.mjs",
  SadimVPNStore:
    "moz-src:///browser/components/sadimvpn/SadimVPNStore.sys.mjs",
  WireGuardBridge:
    "moz-src:///browser/components/sadimvpn/SadimVPNBridge.sys.mjs",
  freeLoopbackPort:
    "moz-src:///browser/components/sadimvpn/SadimVPNBridge.sys.mjs",
  removeBridgeFiles:
    "moz-src:///browser/components/sadimvpn/SadimVPNBridge.sys.mjs",
  tcpReachable:
    "moz-src:///browser/components/sadimvpn/SadimVPNBridge.sys.mjs",
  setTimeout: "resource://gre/modules/Timer.sys.mjs",
  clearTimeout: "resource://gre/modules/Timer.sys.mjs",
  setInterval: "resource://gre/modules/Timer.sys.mjs",
  clearInterval: "resource://gre/modules/Timer.sys.mjs",
  exitCheckEnabled: { pref: "sadim.vpn.exitCheck", default: true },
  exitCheckURL: {
    pref: "sadim.vpn.exitCheck.url",
    default: "https://www.cloudflare.com/cdn-cgi/trace",
  },
});

export const Status = Object.freeze({
  OFF: "off",
  CONNECTING: "connecting",
  ON: "on",
  FAILED: "failed",
});

const { TRANSPARENT_PROXY_RESOLVES_HOST } = Ci.nsIProxyInfo;
// Run after every other filter, including add-ons' proxy.onRequest (0).
const FILTER_POSITION = 0xffff;
// Seconds before the proxy service tries a failed proxy again. There is no
// failover proxy, so a retry is the same proxy, never a direct connection.
const FAILOVER_TIMEOUT = 5;
const HOLD_MS = 15000;
const WATCH_MS = 15000;
const EXIT_CHECK_EVERY_MS = 5 * 60 * 1000;
const RECONNECT_GAP_MS = 3000;
const ACTIVE_PREF = "sadim.vpn.active";
export const CHANGED_TOPIC = "sadim-vpn-changed";

class Connection {
  status = Status.OFF;
  error = null;
  exit = null;
  proxyInfo = null;
  bridge = null;
  #settled = null;
  lastExitCheck = 0;
  // When an attempt last started, for the reconnect-on-reload throttle.
  lastAttempt = 0;
  // When an attempt last failed; the watch's retryGap counts from here.
  failedAt = 0;
  // Failed attempts in a row, for retryGap.
  failures = 0;
  // Raised by every attempt, so an attempt that a newer one replaced, or that
  // ended with the connection dropped, stops what it started.
  attempt = 0;

  constructor(id) {
    this.id = id;
  }

  /** Resolves when the connection is no longer connecting. */
  settled() {
    if (this.status != Status.CONNECTING) {
      return Promise.resolve();
    }
    this.#settled ??= Promise.withResolvers();
    return this.#settled.promise;
  }

  set(status, error = null) {
    this.status = status;
    this.error = error;
    if (status != Status.CONNECTING && this.#settled) {
      this.#settled.resolve();
      this.#settled = null;
    }
  }
}

class SadimVPNService extends EventTarget {
  #store = null;
  #loaded = null;
  #connections = new Map();
  #windowRules = new WeakMap();
  #windowRuleCount = 0;
  #pending = [];
  #closedPort = 0;
  #blockedInfo = null;
  #watch = null;
  #probes = new Map();
  #filterRegistered = false;
  #loadDone = false;
  #shutDown = false;
  #rules = { profile: OFF, private: INHERIT, containers: {} };
  #speculativeDefaults = null;

  // The service is an EventTarget, a DOM object XPConnect cannot hand to the
  // proxy service as an XPCOM interface, so the filter is a plain object.
  #filter = {
    QueryInterface: ChromeUtils.generateQI(["nsIProtocolProxyChannelFilter"]),
    applyFilter: (channel, proxyInfo, callback) =>
      this.applyFilter(channel, proxyInfo, callback),
  };

  /** Startup (browser-before-ui-startup): register the filter, then load. */
  init() {
    if (this.#filterRegistered) {
      return;
    }
    this.#closedPort = lazy.freeLoopbackPort();
    // The kill switch's dead end. Without TRANSPARENT_PROXY_RESOLVES_HOST,
    // Firefox would look the page's name up itself before trying the port,
    // and the lookup would leave over the user's own network.
    this.#blockedInfo = lazy.ProxyService.newProxyInfo(
      "socks",
      "127.0.0.1",
      this.#closedPort,
      "",
      "",
      TRANSPARENT_PROXY_RESOLVES_HOST,
      FAILOVER_TIMEOUT,
      null
    );
    lazy.ProxyService.registerChannelFilter(this.#filter, FILTER_POSITION);
    this.#filterRegistered = true;
    this.#store = new lazy.SadimVPNStore();
    this.#loaded = this.#store
      .load()
      .catch(e => console.error("Sadim VPN: settings did not load", e))
      .then(() => lazy.removeBridgeFiles())
      .catch(e => console.error("Sadim VPN: left-over bridge configs were not checked", e))
      .then(() => {
        // Whatever failed above, requests held at startup are answered now, never left to time out and be blocked.
        this.#loadDone = true;
        return this.#sync();
      })
      .catch(e => console.error("Sadim VPN: rules did not apply at startup", e));
  }

  uninit() {
    // Windows unload after this; their rules must not start new bridges.
    this.#shutDown = true;
    if (this.#filterRegistered) {
      lazy.ProxyService.unregisterChannelFilter(this.#filter);
      this.#filterRegistered = false;
    }
    for (let c of this.#connections.values()) {
      c.bridge?.stop();
    }
    this.#connections.clear();
    if (this.#watch) {
      lazy.clearInterval(this.#watch);
      this.#watch = null;
    }
  }

  get ready() {
    return this.#loaded;
  }

  get connections() {
    return this.#store?.connections ?? [];
  }

  get rules() {
    return structuredClone(this.#rules);
  }

  /** The state of one connection, for the panel and Settings. */
  state(id) {
    let c = this.#connections.get(id);
    return {
      status: c?.status ?? Status.OFF,
      error: c?.error ?? null,
      exit: c?.exit ?? null,
    };
  }

  windowRule(win) {
    return this.#windowRules.get(win);
  }

  /**
   * The connection a tab in this window and container uses, and which scope
   * decided it.
   *
   * @returns {{id: string|null, scope: "window"|"container"|"private"|"profile"}}
   */
  effective(win, userContextId = 0, privateBrowsing = false) {
    let rules = this.#rules;
    let request = {
      window: this.#windowRules.get(win),
      userContextId,
      privateBrowsing,
    };
    let id = resolveRule(request, rules);
    let scope = "profile";
    let isSet = v => v !== undefined && v !== null && v !== INHERIT;
    if (isSet(request.window)) {
      scope = "window";
    } else if (userContextId && isSet(rules.containers[userContextId])) {
      scope = "container";
    } else if (privateBrowsing && isSet(rules.private)) {
      scope = "private";
    }
    return { id, scope };
  }

  // Editing (Settings and the panel).

  async addOrUpdate(connection, secret) {
    await this.#loaded;
    connection.id ||= crypto.randomUUID();
    await this.#store.put(connection, secret);
    // Settings changed: reconnect with the new values.
    this.#drop(connection.id);
    await this.#sync();
    return connection.id;
  }

  async remove(id) {
    await this.#loaded;
    await this.#store.remove(id);
    this.#drop(id);
    await this.#sync();
  }

  async setRule(scope, value) {
    await this.#loaded;
    await this.#store.setRule(scope, value);
    await this.#sync();
  }

  /** A window's rule lives as long as the window; it is not saved. */
  async setWindowRule(win, value) {
    await this.#loaded;
    let had = this.#windowRules.has(win);
    if (value == null || value === INHERIT) {
      this.#windowRules.delete(win);
      this.#windowRuleCount -= had ? 1 : 0;
    } else {
      this.#windowRules.set(win, value);
      this.#windowRuleCount += had ? 0 : 1;
      win.addEventListener(
        "unload",
        () => {
          if (this.#windowRules.delete(win)) {
            this.#windowRuleCount--;
            this.#sync();
          }
        },
        { once: true }
      );
    }
    await this.#sync();
  }

  /** Reconnect now (the panel's button, or a reload of a blocked page). */
  async reconnect(id) {
    await this.#loaded;
    let c = this.#connections.get(id);
    if (!c || c.status == Status.CONNECTING) {
      return c?.settled();
    }
    c.lastAttempt = Date.now();
    return this.#connect(c);
  }

  // Connection lifecycle.

  #inUse() {
    let rules = this.#rules;
    let ids = new Set(
      [rules.profile, rules.private, ...Object.values(rules.containers)].filter(
        v => v && v != OFF && v != INHERIT
      )
    );
    for (let win of Services.wm.getEnumerator("navigator:browser")) {
      let v = this.#windowRules.get(win);
      if (v && v != OFF && v != INHERIT) {
        ids.add(v);
      }
    }
    return ids;
  }

  async #sync() {
    if (this.#shutDown) {
      return;
    }
    this.#rules = this.#store.rules;
    let wanted = this.#inUse();
    for (let id of [...this.#connections.keys()]) {
      if (!wanted.has(id)) {
        this.#drop(id);
      }
    }
    let starts = [];
    for (let id of wanted) {
      if (!this.#connections.has(id)) {
        let c = new Connection(id);
        this.#connections.set(id, c);
        starts.push(this.#connect(c));
      }
    }
    // The error page reads this to show its VPN state (patches/0071). A
    // default-branch value: never written to the profile.
    Services.prefs
      .getDefaultBranch("")
      .setBoolPref(ACTIVE_PREF, wanted.size > 0);
    this.#speculative(this.#windowRuleCount > 0);
    if (wanted.size && !this.#watch) {
      this.#watch = lazy.setInterval(() => this.#check(), WATCH_MS);
    } else if (!wanted.size && this.#watch) {
      lazy.clearInterval(this.#watch);
      this.#watch = null;
    }
    this.#flushPending();
    this.#changed();
    await Promise.allSettled(starts);
  }

  /**
   * Speculative connections from the address bar carry no window, so a
   * window's rule cannot reach them. While any window has a rule they are
   * off (default branch only, restored after).
   */
  #speculative(off) {
    let branch = Services.prefs.getDefaultBranch("");
    if (off && !this.#speculativeDefaults) {
      this.#speculativeDefaults = {
        limit: branch.getIntPref("network.http.speculative-parallel-limit", 20),
        urlbar: branch.getBoolPref("browser.urlbar.speculativeConnect.enabled", true),
        places: branch.getBoolPref("browser.places.speculativeConnect.enabled", true),
      };
      branch.setIntPref("network.http.speculative-parallel-limit", 0);
      branch.setBoolPref("browser.urlbar.speculativeConnect.enabled", false);
      branch.setBoolPref("browser.places.speculativeConnect.enabled", false);
    } else if (!off && this.#speculativeDefaults) {
      let d = this.#speculativeDefaults;
      branch.setIntPref("network.http.speculative-parallel-limit", d.limit);
      branch.setBoolPref("browser.urlbar.speculativeConnect.enabled", d.urlbar);
      branch.setBoolPref("browser.places.speculativeConnect.enabled", d.places);
      this.#speculativeDefaults = null;
    }
  }

  #drop(id) {
    let c = this.#connections.get(id);
    if (c) {
      c.bridge?.stop();
      c.set(Status.OFF);
      this.#connections.delete(id);
    }
  }

  async #connect(c) {
    if (this.#shutDown) {
      return;
    }
    let entry = this.#store.get(c.id);
    if (!entry) {
      c.set(Status.FAILED, "missing");
      this.#changed();
      return;
    }
    c.bridge?.stop();
    c.bridge = null;
    c.exit = null;
    c.set(Status.CONNECTING);
    this.#changed();
    let attempt = ++c.attempt;
    let current = () =>
      !this.#shutDown && c.attempt == attempt && this.#connections.get(c.id) === c;
    try {
      if (entry.kind == "wireguard") {
        let text = await this.#store.secret(c.id);
        if (!current()) {
          return;
        }
        let parsed = parseWireGuard(text);
        if (!parsed.ok) {
          throw new Error("config");
        }
        let bridge = new lazy.WireGuardBridge(parsed.config, () => {
          if (c.bridge === bridge) {
            c.set(Status.FAILED, "bridge-exit");
            this.#changed();
          }
        });
        c.bridge = bridge;
        try {
          await bridge.start();
        } finally {
          if (!current()) {
            // Dropped, replaced or shut down while the bridge started: it
            // must not keep running with no connection to stop it.
            bridge.stop();
            if (c.bridge === bridge) {
              c.bridge = null;
            }
          }
        }
        if (!current()) {
          return;
        }
        c.proxyInfo = this.#proxyInfo({
          kind: "socks5",
          host: "127.0.0.1",
          port: bridge.port,
          username: bridge.username,
          password: bridge.password,
        });
      } else {
        let password = entry.username ? await this.#store.secret(c.id) : "";
        c.proxyInfo = this.#proxyInfo({ ...entry, password });
        if (!(await lazy.tcpReachable(entry.host, entry.port))) {
          throw new Error("unreachable");
        }
      }
      if (lazy.exitCheckEnabled || entry.kind == "wireguard") {
        await this.#exitCheck(c);
      }
      if (!current()) {
        return;
      }
      c.failures = 0;
      c.set(Status.ON);
    } catch (e) {
      if (!current()) {
        return;
      }
      c.failures++;
      c.failedAt = Date.now();
      let code = String(e?.message || e);
      c.set(Status.FAILED, /^[a-z-]+$/.test(code) ? code : "unknown");
      if (!/^[a-z-]+$/.test(code)) {
        console.error("Sadim VPN:", e);
      }
    }
    this.#flushPending();
    this.#changed();
  }

  /**
   * Requests the exit check through this connection only. It proves pages
   * load through the tunnel and, when the user allows it, names the exit's
   * country. With the check off, a WireGuard connection still needs proof the
   * tunnel carries traffic, so the request is made and only the country is
   * not shown.
   */
  async #exitCheck(c) {
    c.lastExitCheck = Date.now();
    let channel = lazy.NetUtil.newChannel({
      uri: lazy.exitCheckURL,
      loadUsingSystemPrincipal: true,
    });
    channel.loadFlags |=
      Ci.nsIRequest.LOAD_ANONYMOUS |
      Ci.nsIRequest.LOAD_BYPASS_CACHE |
      Ci.nsIRequest.INHIBIT_CACHING;
    let id = channel.QueryInterface(Ci.nsIIdentChannel).channelId;
    this.#probes.set(id, c.id);
    try {
      let text = await new Promise((resolve, reject) => {
        let timer = lazy.setTimeout(() => {
          channel.cancel(Cr.NS_ERROR_NET_TIMEOUT);
        }, 10000);
        lazy.NetUtil.asyncFetch(channel, (stream, status) => {
          lazy.clearTimeout(timer);
          if (!Components.isSuccessCode(status)) {
            reject(new Error("no-internet"));
            return;
          }
          try {
            resolve(
              lazy.NetUtil.readInputStreamToString(stream, stream.available())
            );
          } catch {
            reject(new Error("no-internet"));
          }
        });
      });
      let trace = parseTrace(text);
      if (!trace) {
        throw new Error("no-internet");
      }
      c.exit = lazy.exitCheckEnabled ? { country: trace.country } : null;
    } finally {
      this.#probes.delete(id);
    }
  }

  async #check() {
    for (let c of [...this.#connections.values()]) {
      let entry = this.#store.get(c.id);
      if (!entry || c.status == Status.CONNECTING) {
        continue;
      }
      if (c.status == Status.FAILED) {
        if (Date.now() - c.failedAt >= retryGap(c.error, c.failures)) {
          c.lastAttempt = Date.now();
          await this.#connect(c);
        }
        continue;
      }
      let alive =
        entry.kind == "wireguard"
          ? !!c.bridge?.running &&
            (await lazy.tcpReachable("127.0.0.1", c.bridge.port, 2000))
          : await lazy.tcpReachable(entry.host, entry.port);
      if (!alive) {
        c.set(Status.FAILED, entry.kind == "wireguard" ? "bridge-exit" : "unreachable");
        this.#changed();
        continue;
      }
      let checks = lazy.exitCheckEnabled || entry.kind == "wireguard";
      if (checks && Date.now() - c.lastExitCheck > EXIT_CHECK_EVERY_MS) {
        // Pages keep loading during this check; only a failure changes state.
        try {
          await this.#exitCheck(c);
        } catch {
          c.set(Status.FAILED, "no-internet");
        }
        this.#changed();
      }
    }
  }

  #proxyInfo({ kind, host, port, username, password }) {
    // SOCKS5 with the proxy resolving names (socks5h): no DNS lookup leaves
    // this computer for a page in a VPN scope.
    let type = kind == "socks5" ? "socks" : kind;
    let flags = TRANSPARENT_PROXY_RESOLVES_HOST;
    if (type == "socks" && username) {
      return lazy.ProxyService.newProxyInfoWithAuth(
        type,
        host,
        port,
        username,
        password,
        "",
        "",
        flags,
        FAILOVER_TIMEOUT,
        null
      );
    }
    let header = username
      ? "Basic " + btoa(String.fromCharCode(...new TextEncoder().encode(`${username}:${password}`)))
      : "";
    return lazy.ProxyService.newProxyInfo(
      type,
      host,
      port,
      header,
      "",
      flags,
      FAILOVER_TIMEOUT,
      null
    );
  }

  #changed() {
    this.dispatchEvent(new Event("SadimVPN:Changed"));
    Services.obs.notifyObservers(null, CHANGED_TOPIC);
  }

  // The channel filter (nsIProtocolProxyChannelFilter).

  /**
   * Which connection a channel belongs to: undefined for none, or a
   * connection id. Never throws: a filter that throws makes Firefox fall
   * back to a direct connection.
   */
  #probeOf(channel) {
    return this.#probes.get(
      channel instanceof Ci.nsIIdentChannel ? channel.channelId : -1
    );
  }

  #route(channel) {
    let probe = this.#probeOf(channel);
    if (probe) {
      return probe;
    }
    let uri = channel.URI;
    if (!uri || !["http", "https", "ws", "wss"].includes(uri.scheme)) {
      return undefined;
    }
    if (isLocalDestination(uri.host)) {
      return undefined;
    }
    // DNS over HTTPS bypasses, as in IP Protection: sending it through the
    // proxy can make resolving the proxy's own name depend on itself. Pages
    // in a VPN scope never resolve names here (the proxy does).
    if (channel instanceof Ci.nsIHttpChannelInternal && channel.isTRRServiceChannel) {
      return undefined;
    }
    let loadInfo = channel.loadInfo;
    let oa = loadInfo?.originAttributes ?? {};
    let bc = loadInfo?.targetBrowsingContext || loadInfo?.browsingContext;
    let win = bc?.top?.embedderElement?.ownerDocument?.defaultView;
    let id = resolveRule(
      {
        window: win ? this.#windowRules.get(win) : undefined,
        userContextId: oa.userContextId || 0,
        privateBrowsing: !!oa.privateBrowsingId,
      },
      this.#rules
    );
    return id ?? undefined;
  }

  applyFilter(channel, defaultProxyInfo, callback) {
    if (!this.#loadDone) {
      // Settings are still loading at startup: hold the request so a
      // restored tab never loads before its rule is known.
      this.#hold(channel, defaultProxyInfo, callback);
      return;
    }
    if (!this.#connections.size && !this.#probes.size) {
      callback.onProxyFilterResult(defaultProxyInfo);
      return;
    }
    this.#answer(channel, defaultProxyInfo, callback);
  }

  #answer(channel, defaultProxyInfo, callback, held = false) {
    let id;
    try {
      id = this.#route(channel);
    } catch (e) {
      console.error("Sadim VPN: routing failed, blocking", e);
      callback.onProxyFilterResult(this.#blockedInfo);
      return;
    }
    if (id === undefined) {
      callback.onProxyFilterResult(defaultProxyInfo);
      return;
    }
    let c = this.#connections.get(id);
    // The exit check runs while its connection is still connecting.
    let isProbe = this.#probeOf(channel) == id;
    if ((c?.status == Status.ON || isProbe) && c?.proxyInfo) {
      callback.onProxyFilterResult(c.proxyInfo);
      return;
    }
    if (!held && c) {
      if (c.status == Status.FAILED && channel.isDocument && Date.now() - c.lastAttempt > RECONNECT_GAP_MS) {
        // A reload of the blocked page (the error page's Try Again) is the
        // Reconnect button. #connect marks the connection as connecting
        // before it yields, so this request waits for the result below.
        c.lastAttempt = Date.now();
        this.#connect(c);
      }
      if (c.status == Status.CONNECTING) {
        this.#hold(channel, defaultProxyInfo, callback);
        return;
      }
    }
    callback.onProxyFilterResult(this.#blockedInfo);
  }

  #hold(channel, defaultProxyInfo, callback) {
    let entry = { channel, defaultProxyInfo, callback, done: false };
    entry.timer = lazy.setTimeout(() => this.#release(entry), HOLD_MS);
    this.#pending.push(entry);
  }

  #release(entry) {
    if (entry.done) {
      return;
    }
    entry.done = true;
    lazy.clearTimeout(entry.timer);
    this.#pending = this.#pending.filter(e => e !== entry);
    if (!this.#loadDone) {
      // Settings never loaded: block rather than guess.
      entry.callback.onProxyFilterResult(this.#blockedInfo);
      return;
    }
    this.#answer(entry.channel, entry.defaultProxyInfo, entry.callback, true);
  }

  #flushPending() {
    for (let entry of [...this.#pending]) {
      let id;
      try {
        id = this.#route(entry.channel);
      } catch {
        id = null;
      }
      let c = id ? this.#connections.get(id) : null;
      if (!c || c.status != Status.CONNECTING) {
        this.#release(entry);
      }
    }
  }
}

export const SadimVPN = new SadimVPNService();

/** Describes a WireGuard file for Settings without keeping its keys. */
export function summarizeWireGuard(text) {
  let parsed = parseWireGuard(text);
  return parsed.ok
    ? { ok: true, warnings: parsed.warnings, details: describeWireGuard(parsed.config) }
    : parsed;
}
