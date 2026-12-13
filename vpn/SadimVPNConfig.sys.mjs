/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/. */

// Pure helpers for Sadim's VPN handler: reading a WireGuard file, checking a
// proxy, writing the bridge's configuration, choosing which connection a
// request uses, and reading the exit check. Nothing here touches the network,
// files or Firefox services, so tests/vpn/ runs it under Node.

// Rule values for a scope (all tabs, private windows, a container, a window).
// A connection id, OFF (no VPN in this scope) or INHERIT (use the all-tabs
// rule).
export const OFF = "off";
export const INHERIT = "inherit";

const WG_KEY = /^[A-Za-z0-9+/]{42}[AEIMQUYcgkosw480]=$/;

function splitList(value) {
  return value
    .split(",")
    .map(s => s.trim())
    .filter(Boolean);
}

function isIPv4(s) {
  let parts = s.split(".");
  return (
    parts.length == 4 &&
    parts.every(p => /^\d{1,3}$/.test(p) && Number(p) <= 255)
  );
}

function isIPv6(s) {
  return /^[0-9A-Fa-f:.]+$/.test(s) && s.includes(":") && s.length <= 45;
}

function isHostname(s) {
  return (
    s.length <= 253 &&
    /^(?=.{1,253}$)([A-Za-z0-9](?:[A-Za-z0-9-]{0,61}[A-Za-z0-9])?)(\.[A-Za-z0-9](?:[A-Za-z0-9-]{0,61}[A-Za-z0-9])?)*\.?$/.test(
      s
    )
  );
}

export function isValidHost(host) {
  return typeof host == "string" && !!host && (isIPv4(host) || isIPv6(host) || isHostname(host));
}

export function isValidPort(port) {
  return Number.isInteger(port) && port > 0 && port < 65536;
}

/**
 * Splits "host:port" or "[v6]:port".
 *
 * @param {string} value
 * @returns {{host: string, port: number}|null}
 */
export function splitHostPort(value) {
  let m = /^\[([0-9A-Fa-f:.]+)\]:(\d{1,5})$/.exec(value) || /^([^:\s]+):(\d{1,5})$/.exec(value);
  if (!m) {
    return null;
  }
  let port = Number(m[2]);
  if (!isValidHost(m[1]) || !isValidPort(port)) {
    return null;
  }
  return { host: m[1], port };
}

// An address with an optional prefix length (Address), or with a required one
// (AllowedIPs), as wireproxy reads them (config.go parseCIDRNetIP and
// parseAllowedIPs).
function isCidr(value, needsBits = false) {
  let [addr, bits, extra] = value.split("/");
  if (extra !== undefined || !addr || (needsBits && bits === undefined)) {
    return false;
  }
  if (bits !== undefined && !/^\d{1,3}$/.test(bits)) {
    return false;
  }
  if (isIPv4(addr)) {
    return bits === undefined || Number(bits) <= 32;
  }
  if (isIPv6(addr)) {
    return bits === undefined || Number(bits) <= 128;
  }
  return false;
}

/**
 * Reads a WireGuard configuration file (the wg-quick format a provider gives
 * out). Only the keys the bridge needs are kept; wg-quick's PostUp, PreDown
 * and similar script hooks are dropped, never run. Errors are codes the UI
 * turns into words (sadim-vpn-wg-error-<code>).
 *
 * @param {string} text
 * @returns {{ok: boolean, errors: string[], warnings: string[], config?: object}}
 */
export function parseWireGuard(text) {
  let errors = [];
  let warnings = [];
  if (typeof text != "string" || text.length > 64 * 1024) {
    return { ok: false, errors: ["unreadable"], warnings };
  }
  let iface = null;
  let peers = [];
  let section = null;
  for (let raw of text.split(/\r?\n/)) {
    let line = raw.replace(/[#;].*$/, "").trim();
    if (!line) {
      continue;
    }
    let header = /^\[(\w+)\]$/.exec(line);
    if (header) {
      let name = header[1].toLowerCase();
      if (name == "interface") {
        if (iface) {
          errors.push("two-interfaces");
        }
        iface = { addresses: [], dns: [], dnsSearch: [] };
        section = iface;
      } else if (name == "peer") {
        section = { allowedIPs: [] };
        peers.push(section);
      } else {
        section = null;
      }
      continue;
    }
    let kv = /^([A-Za-z]+)\s*=\s*(.*)$/.exec(line);
    if (!kv || !section) {
      continue;
    }
    let key = kv[1].toLowerCase();
    let value = kv[2].trim();
    if (section === iface) {
      switch (key) {
        case "privatekey":
          iface.privateKey = value;
          break;
        case "address":
          iface.addresses.push(...splitList(value));
          break;
        case "dns":
          // wg-quick allows search domains in DNS; the bridge takes only
          // addresses.
          for (let item of splitList(value)) {
            (isIPv4(item) || isIPv6(item) ? iface.dns : iface.dnsSearch).push(item);
          }
          break;
        case "mtu":
          iface.mtu = Number(value);
          break;
      }
    } else {
      switch (key) {
        case "publickey":
          section.publicKey = value;
          break;
        case "presharedkey":
          section.presharedKey = value;
          break;
        case "endpoint":
          section.endpoint = value;
          break;
        case "allowedips":
          section.allowedIPs.push(...splitList(value));
          break;
        case "persistentkeepalive":
          section.keepalive = Number(value);
          break;
      }
    }
  }

  if (!iface) {
    errors.push("no-interface");
  } else {
    if (!WG_KEY.test(iface.privateKey || "")) {
      errors.push("private-key");
    }
    if (!iface.addresses.length || !iface.addresses.every(v => isCidr(v))) {
      errors.push("address");
    }
    // Without a DNS server the bridge falls back to the system's resolver,
    // outside the tunnel (wireproxy wireguard.go: SystemDNS when DNS is
    // empty). That is a DNS leak, so such a file is refused.
    if (!iface.dns.length) {
      errors.push("no-dns");
    }
    if (iface.mtu !== undefined && !(Number.isInteger(iface.mtu) && iface.mtu >= 576 && iface.mtu <= 9000)) {
      errors.push("mtu");
    }
  }
  if (!peers.length) {
    errors.push("no-peer");
  }
  for (let peer of peers) {
    if (!WG_KEY.test(peer.publicKey || "")) {
      errors.push("public-key");
    }
    if (peer.presharedKey !== undefined && !WG_KEY.test(peer.presharedKey)) {
      errors.push("preshared-key");
    }
    if (!peer.endpoint || !splitHostPort(peer.endpoint)) {
      errors.push("endpoint");
    }
    if (!peer.allowedIPs.every(v => isCidr(v, true))) {
      errors.push("allowed-ips");
    }
    if (peer.keepalive !== undefined && !(Number.isInteger(peer.keepalive) && peer.keepalive >= 0 && peer.keepalive <= 65535)) {
      errors.push("keepalive");
    }
  }
  let full = peers.some(
    p => p.allowedIPs.includes("0.0.0.0/0") && p.allowedIPs.includes("::/0")
  );
  if (peers.length && !full) {
    // Destinations outside AllowedIPs have no route in the tunnel and fail;
    // they never go outside it.
    warnings.push("partial-routes");
  }
  errors = [...new Set(errors)];
  if (errors.length) {
    return { ok: false, errors, warnings };
  }
  return { ok: true, errors, warnings, config: { interface: iface, peers } };
}

/**
 * The parts of a WireGuard configuration that are not secret, for display.
 *
 * @param {object} config From parseWireGuard.
 */
export function describeWireGuard(config) {
  let endpoint = splitHostPort(config.peers[0].endpoint);
  return {
    host: endpoint.host,
    port: endpoint.port,
    addresses: config.interface.addresses,
    dns: config.interface.dns,
  };
}

/**
 * Writes the bridge's configuration (wireproxy's INI format): the tunnel and
 * one SOCKS5 listener on loopback with a fresh user name and password, so no
 * other program on the computer can use the tunnel.
 *
 * @param {object} config From parseWireGuard.
 * @param {{port: number, username: string, password: string}} socks
 * @returns {string}
 */
export function renderWireproxy(config, socks) {
  if (!isValidPort(socks.port) || !/^[A-Za-z0-9]{16,64}$/.test(socks.username) || !/^[A-Za-z0-9]{16,64}$/.test(socks.password)) {
    throw new Error("bad socks listener");
  }
  let i = config.interface;
  let lines = [
    "[Interface]",
    `PrivateKey = ${i.privateKey}`,
    `Address = ${i.addresses.join(", ")}`,
    `DNS = ${i.dns.join(", ")}`,
  ];
  if (i.mtu) {
    lines.push(`MTU = ${i.mtu}`);
  }
  for (let p of config.peers) {
    lines.push("", "[Peer]", `PublicKey = ${p.publicKey}`);
    if (p.presharedKey) {
      lines.push(`PresharedKey = ${p.presharedKey}`);
    }
    lines.push(`Endpoint = ${p.endpoint}`);
    if (p.allowedIPs.length) {
      lines.push(`AllowedIPs = ${p.allowedIPs.join(", ")}`);
    }
    if (p.keepalive) {
      lines.push(`PersistentKeepalive = ${p.keepalive}`);
    }
  }
  lines.push(
    "",
    "[Socks5]",
    `BindAddress = 127.0.0.1:${socks.port}`,
    `Username = ${socks.username}`,
    `Password = ${socks.password}`,
    ""
  );
  return lines.join("\n");
}

/**
 * Checks a proxy entered in Settings, or one pasted as a URL
 * (socks5://user:pass@host:1080).
 *
 * @param {{kind: string, host: string, port: number|string, username?: string, password?: string}} input
 * @returns {{ok: boolean, errors: string[], proxy?: object}}
 */
export function checkProxy(input) {
  let errors = [];
  let kind = input.kind;
  let host = String(input.host || "").trim();
  let port = Number(input.port);
  if (!["socks5", "http", "https"].includes(kind)) {
    errors.push("kind");
  }
  if (host.startsWith("[") && host.endsWith("]")) {
    host = host.slice(1, -1);
  }
  if (!isValidHost(host)) {
    errors.push("host");
  }
  if (!isValidPort(port)) {
    errors.push("port");
  }
  let username = String(input.username || "");
  let password = String(input.password || "");
  if (username.length > 255 || password.length > 255) {
    errors.push("credentials");
  }
  if (password && !username) {
    errors.push("username");
  }
  // Firefox sends a stored proxy password only to HTTPS proxies
  // (nsHttpChannelAuthProvider); a plain HTTP proxy would make it ask for one
  // in a prompt, and would carry it unencrypted.
  if (kind == "http" && username) {
    errors.push("http-credentials");
  }
  if (errors.length) {
    return { ok: false, errors };
  }
  return { ok: true, errors, proxy: { kind, host, port, username, password } };
}

/**
 * @param {string} url socks5://, http:// or https:// with optional user:pass@.
 */
export function parseProxyURL(url) {
  let m = /^(socks5h?|socks|http|https):\/\/(?:([^:@/]*)(?::([^@/]*))?@)?(\[[^\]]+\]|[^:/]+):(\d{1,5})\/?$/i.exec(
    String(url).trim()
  );
  if (!m) {
    return { ok: false, errors: ["url"] };
  }
  let scheme = m[1].toLowerCase();
  let kind = scheme.startsWith("socks") ? "socks5" : scheme;
  let decode = s => {
    try {
      return decodeURIComponent(s || "");
    } catch {
      return null;
    }
  };
  let username = decode(m[2]);
  let password = decode(m[3]);
  if (username === null || password === null) {
    return { ok: false, errors: ["url"] };
  }
  return checkProxy({ kind, host: m[4], port: m[5], username, password });
}

/**
 * The rule that applies to one request. The most specific scope wins: the
 * window, then the container, then private windows, then all tabs. A scope
 * set to INHERIT (or with no rule) falls through to the next; OFF stops with
 * no VPN.
 *
 * @param {{window?: string, userContextId?: number, privateBrowsing?: boolean}} request
 * @param {{profile?: string, private?: string, containers?: object}} rules
 * @returns {string|null} A connection id, or null for no VPN.
 */
export function resolveRule(request, rules) {
  let steps = [
    request.window,
    request.userContextId ? rules.containers?.[request.userContextId] : undefined,
    request.privateBrowsing ? rules.private : undefined,
    rules.profile,
  ];
  for (let value of steps) {
    if (value === undefined || value === null || value === INHERIT) {
      continue;
    }
    return value === OFF ? null : value;
  }
  return null;
}

/**
 * Whether a destination stays on this computer or the local network, which
 * no VPN carries (Firefox's IP Protection makes the same exception,
 * IPPChannelFilter.isLocal).
 *
 * @param {string} host
 */
export function isLocalDestination(host) {
  host = String(host || "").toLowerCase();
  if (host.startsWith("[") && host.endsWith("]")) {
    host = host.slice(1, -1);
  }
  if (host == "localhost" || host.endsWith(".localhost")) {
    return true;
  }
  if (isIPv4(host)) {
    let [a, b] = host.split(".").map(Number);
    return (
      a == 127 ||
      a == 10 ||
      (a == 172 && b >= 16 && b <= 31) ||
      (a == 192 && b == 168) ||
      (a == 169 && b == 254)
    );
  }
  if (isIPv6(host)) {
    return host == "::1" || /^f[cd]/.test(host) || /^fe[89ab]/.test(host);
  }
  return false;
}

/**
 * Reads the exit check's answer (Cloudflare's /cdn-cgi/trace: key=value
 * lines). Returns the exit address and its two-letter country code.
 *
 * @param {string} text
 * @returns {{ip: string, country: string}|null}
 */
export function parseTrace(text) {
  let fields = {};
  for (let line of String(text).split("\n")) {
    let i = line.indexOf("=");
    if (i > 0) {
      fields[line.slice(0, i).trim()] = line.slice(i + 1).trim();
    }
  }
  if (!fields.ip || !(isIPv4(fields.ip) || isIPv6(fields.ip))) {
    return null;
  }
  let country = /^[A-Z]{2}$/.test(fields.loc || "") && fields.loc != "XX" ? fields.loc : "";
  return { ip: fields.ip, country };
}

/**
 * A random [A-Za-z0-9] string from a source of random bytes.
 *
 * @param {number} length
 * @param {(n: number) => Uint8Array} randomBytes
 */
export function randomToken(length, randomBytes) {
  const ALPHABET = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789";
  let out = "";
  while (out.length < length) {
    for (let byte of randomBytes(length)) {
      // 248 = 4 * 62: drop the top values so every character is equally likely.
      if (byte < 248 && out.length < length) {
        out += ALPHABET[byte % 62];
      }
    }
  }
  return out;
}

/**
 * Whether a file name is a bridge's config, bridge-<n>.conf, which holds a private key.
 *
 * @param {string} name
 */
export function isBridgeFile(name) {
  return /^bridge-\d+\.conf$/.test(name);
}

/**
 * Removes each path, going on past a failure, and resolves to the paths that could not be removed. It never rejects,
 * so a file that cannot be deleted never stops the VPN from finishing its start.
 *
 * @param {string[]} paths
 * @param {(path: string) => Promise<void>} remove
 */
export async function removeEach(paths, remove) {
  const failed = [];
  for (const path of paths) {
    try {
      await remove(path);
    } catch {
      failed.push(path);
    }
  }
  return failed;
}

// The watch (SadimVPN.sys.mjs, every 15 seconds) retries a failed connection
// by itself after RETRY_FIRST_MS, then after twice as long each time it fails
// again, up to RETRY_MAX_MS. A failure that trying again cannot fix waits for
// the user: Reconnect, a reload or a change in Settings
// (docs/AUDIT-STABILITY-2026-12.md S-V2).
export const RETRY_FIRST_MS = 15000;
export const RETRY_MAX_MS = 10 * 60 * 1000;
export const NO_RETRY = new Set(["config", "missing"]);

/**
 * How long the watch waits after a failed attempt before trying again by
 * itself, or Infinity when it does not.
 *
 * @param {string} error the failure's code
 * @param {number} failures failed attempts in a row, at least 1
 */
export function retryGap(error, failures) {
  if (NO_RETRY.has(error)) {
    return Infinity;
  }
  return Math.min(RETRY_FIRST_MS * 2 ** Math.max(0, failures - 1), RETRY_MAX_MS);
}
