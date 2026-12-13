/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/. */

// Pure helpers for the Tor window: tor's command line, bridge lines, control
// port replies and onion addresses. Nothing here touches Gecko, so the same
// file runs under Node in components/tor/tests/.

// The bridge choices the user can make. "none" connects to the Tor network
// directly; the three built-in kinds come from tor's pt_config.json; "custom"
// takes lines the user pasted.
export const BRIDGE_TYPES = ["none", "obfs4", "snowflake", "meek", "custom"];

// pt_config.json names each transport's plugin line with ${pt_path} where the
// folder goes. Which plugin each bridge kind needs.
const PLUGIN_FOR = {
  obfs4: "lyrebird",
  meek_lite: "lyrebird",
  webtunnel: "lyrebird",
  snowflake: "snowflake",
};

const MAX_CUSTOM_BRIDGES = 64;

/**
 * Parse pasted bridge lines. Accepts the "Bridge " prefix tor's own files use,
 * skips blank lines and # comments, and rejects anything that is not a
 * transport tor can run with the bundled lyrebird, or a plain address.
 *
 * @param {string} text
 * @returns {{ lines: string[], invalid: string[] }}
 */
export function parseBridgeLines(text) {
  const lines = [];
  const invalid = [];
  for (let raw of String(text ?? "").split(/\r?\n/)) {
    let line = raw.trim().replace(/^bridge\s+/i, "");
    if (!line || line.startsWith("#")) {
      continue;
    }
    if (isValidBridgeLine(line)) {
      lines.push(line.replace(/\s+/g, " "));
    } else {
      invalid.push(raw.trim());
    }
  }
  if (lines.length > MAX_CUSTOM_BRIDGES) {
    invalid.push(...lines.splice(MAX_CUSTOM_BRIDGES));
  }
  return { lines, invalid };
}

/**
 * A bridge line is "[transport] address:port [fingerprint] [k=v ...]". Control
 * characters and quotes are refused: the line ends up inside a quoted
 * SETCONF value.
 *
 * @param {string} line
 */
export function isValidBridgeLine(line) {
  if (!line || line.length > 2048 || /["\\\x00-\x1f\x7f]/.test(line)) {
    return false;
  }
  let words = line.trim().split(/\s+/);
  if (!isAddrPort(words[0])) {
    let transport = words.shift();
    if (!Object.hasOwn(PLUGIN_FOR, transport)) {
      return false;
    }
  }
  if (!words.length || !isAddrPort(words[0])) {
    return false;
  }
  let rest = words.slice(1);
  if (rest.length && /^[0-9A-Fa-f]{40}$/.test(rest[0])) {
    rest.shift();
  }
  return rest.every(w => /^[A-Za-z0-9_-]+=\S*$/.test(w));
}

function isAddrPort(word) {
  if (!word) {
    return false;
  }
  let m = /^\[([0-9A-Fa-f:.]+)\]:(\d{1,5})$/.exec(word) ||
    /^((?:\d{1,3}\.){3}\d{1,3}):(\d{1,5})$/.exec(word);
  return !!m && Number(m[2]) > 0 && Number(m[2]) < 65536;
}

/** The transport a bridge line uses, or "" for a plain bridge. */
export function bridgeTransport(line) {
  let first = line.trim().split(/\s+/)[0];
  return isAddrPort(first) ? "" : first;
}

/**
 * The bridge lines for a saved choice.
 *
 * @param {{type: string, custom?: string}} choice
 * @param {object} ptConfig the parsed pt_config.json shipped with tor
 * @returns {string[]}
 */
export function bridgeLinesFor(choice, ptConfig) {
  switch (choice?.type) {
    case "obfs4":
    case "snowflake":
    case "meek":
      return [...(ptConfig?.bridges?.[choice.type] ?? [])].filter(isValidBridgeLine);
    case "custom":
      return parseBridgeLines(choice.custom).lines;
    default:
      return [];
  }
}

/**
 * The ClientTransportPlugin lines tor needs to run these bridges, with paths
 * relative to tor's working folder (tor splits the line on spaces, so an
 * absolute path with a space in it would break).
 *
 * @param {string[]} lines bridge lines
 * @param {object} ptConfig
 * @param {string} ptPath folder of the plugins relative to tor's, with a trailing separator
 */
export function transportPluginsFor(lines, ptConfig, ptPath) {
  let needed = new Set();
  for (let line of lines) {
    let transport = bridgeTransport(line);
    if (transport) {
      needed.add(PLUGIN_FOR[transport]);
    }
  }
  let out = [];
  for (let key of ["lyrebird", "snowflake"]) {
    let template = ptConfig?.pluggableTransports?.[key];
    if (needed.has(key) && typeof template == "string") {
      out.push(
        template.replace(/^ClientTransportPlugin\s+/, "").replaceAll("${pt_path}", ptPath)
      );
    }
  }
  return out;
}

/**
 * tor's command line. Nothing is read from a torrc: the defaults file and the
 * torrc are both empty files Sadim owns, so a torrc elsewhere on the machine
 * cannot change the Tor window.
 *
 * @param {object} o
 * @param {string} o.emptyFile an empty file
 * @param {string} o.dataDir tor's data folder (guards and consensus live here)
 * @param {string} o.portFile where tor writes its control port
 * @param {string} o.cookieFile where tor writes the control cookie
 * @param {number} o.ownerPid the Sadim process; tor exits when it goes
 * @param {string[]} [o.bridges]
 * @param {string[]} [o.plugins]
 * @returns {string[]}
 */
export function torArguments(o) {
  let args = [
    "--defaults-torrc", o.emptyFile,
    "-f", o.emptyFile,
    "--ignore-missing-torrc",
    "--DataDirectory", o.dataDir,
    "--ClientOnly", "1",
    "--SocksPort", "auto IsolateSOCKSAuth",
    "--ControlPort", "auto",
    "--ControlPortWriteToFile", o.portFile,
    "--CookieAuthentication", "1",
    "--CookieAuthFile", o.cookieFile,
    "--__OwningControllerProcess", String(o.ownerPid),
    "--AvoidDiskWrites", "1",
    "--DormantCanceledByStartup", "1",
    "--GeoIPFile", "",
    "--GeoIPv6File", "",
    "--Log", "notice stdout",
  ];
  for (let plugin of o.plugins ?? []) {
    args.push("--ClientTransportPlugin", plugin);
  }
  if (o.bridges?.length) {
    args.push("--UseBridges", "1");
    for (let line of o.bridges) {
      args.push("--Bridge", line);
    }
  }
  return args;
}

/**
 * The control port file holds "PORT=127.0.0.1:9151". Only loopback is
 * accepted.
 *
 * @param {string} text
 * @returns {number|null}
 */
export function parsePortFile(text) {
  let m = /^PORT=(127\.0\.0\.1|\[::1\]):(\d{1,5})\s*$/m.exec(String(text ?? ""));
  return m ? Number(m[2]) : null;
}

/**
 * `GETINFO net/listeners/socks` answers with quoted addresses, for example
 * "127.0.0.1:41491". The first loopback port.
 *
 * @param {string} value
 * @returns {number|null}
 */
export function parseSocksListeners(value) {
  for (let m of String(value ?? "").matchAll(/"?(127\.0\.0\.1|\[::1\]):(\d{1,5})"?/g)) {
    return Number(m[2]);
  }
  return null;
}

/**
 * Bootstrap status, from `GETINFO status/bootstrap-phase` or a STATUS_CLIENT
 * BOOTSTRAP event: "NOTICE BOOTSTRAP PROGRESS=75 TAG=enough_dirinfo
 * SUMMARY="Loaded enough directory info to build circuits"".
 *
 * @param {string} line
 * @returns {{progress: number, tag: string, summary: string, warning: string|null}|null}
 */
export function parseBootstrap(line) {
  let s = String(line ?? "");
  if (!/\bBOOTSTRAP\b/.test(s)) {
    return null;
  }
  let kv = parseKeywords(s);
  if (!("PROGRESS" in kv)) {
    return null;
  }
  return {
    progress: Math.max(0, Math.min(100, Number(kv.PROGRESS) || 0)),
    tag: kv.TAG ?? "",
    summary: kv.SUMMARY ?? "",
    warning: /^WARN\b|\bWARN BOOTSTRAP\b/.test(s) ? (kv.WARNING ?? kv.REASON ?? "") : null,
    reason: /^WARN\b|\bWARN BOOTSTRAP\b/.test(s) ? (kv.REASON ?? null) : null,
  };
}

/**
 * True for tor's STATUS_GENERAL CLOCK_SKEW event, sent when a relay or the
 * consensus says this device's clock is far off: "WARN CLOCK_SKEW SKEW=-7200
 * SOURCE=OR:...".
 *
 * @param {string} line
 */
export function isClockSkew(line) {
  return /\bCLOCK_SKEW\b/.test(String(line ?? ""));
}

/** Keyword arguments of a control-port line, unquoting "..." values. */
export function parseKeywords(s) {
  let out = {};
  for (let m of String(s).matchAll(/([A-Za-z_]+)=("(?:[^"\\]|\\.)*"|\S*)/g)) {
    let v = m[2];
    if (v.startsWith('"')) {
      v = v.slice(1, -1).replace(/\\(.)/g, "$1");
    }
    out[m[1]] = v;
  }
  return out;
}

/** Quote a value for SETCONF. */
export function quote(value) {
  return '"' + String(value).replace(/[\\"]/g, "\\$&").replace(/[\r\n]/g, "") + '"';
}

/**
 * The control commands that switch a running tor to these bridges, or back
 * to a direct connection when there are none. The network is off while the
 * route changes: turning it back on starts tor's directory downloads afresh.
 * Without that, a tor that failed to reach the network directly waits out
 * its download backoff before it asks the new bridge for the consensus:
 * connecting over a working obfs4 bridge took 105 seconds here, against 11
 * with the network turned off and on (docs/research/tor-window.md section 7).
 *
 * @param {string[]} bridges
 * @param {string[]} plugins
 * @returns {string[]}
 */
export function bridgeCommands(bridges, plugins) {
  let change;
  if (!bridges.length) {
    change = ["SETCONF UseBridges=0", "RESETCONF Bridge ClientTransportPlugin"];
  } else {
    let conf = [
      ...plugins.map(p => `ClientTransportPlugin=${quote(p)}`),
      ...bridges.map(b => `Bridge=${quote(b)}`),
      "UseBridges=1",
    ];
    change = [`SETCONF ${conf.join(" ")}`];
  }
  return ["SETCONF DisableNetwork=1", ...change, "SETCONF DisableNetwork=0"];
}

/**
 * The circuits in a GETINFO circuit-status value, one per line:
 * "<id> <status> [<path>] <key=value>...". The path is a list of relays,
 * "$FINGERPRINT~nickname"; SOCKS_USERNAME and SOCKS_PASSWORD name the
 * isolation the circuit was built for (the site and its nonce, see
 * TorProcess.sys.mjs).
 *
 * @param {string} text
 * @returns {{id: string, status: string, path: {fingerprint: string, nickname: string}[], purpose: string, username: string|null, password: string|null}[]}
 */
export function parseCircuits(text) {
  let out = [];
  for (let line of String(text ?? "").split(/\r?\n/)) {
    let words = line.trim().split(" ");
    let [id, status, third] = words;
    if (!/^\d+$/.test(id) || !/^[A-Z]+$/.test(status ?? "")) {
      continue;
    }
    let path = [];
    if (third && third.startsWith("$")) {
      for (let hop of third.split(",")) {
        let m = /^\$([0-9A-Fa-f]{40})(?:[~=](\w{1,19}))?$/.exec(hop);
        if (m) {
          path.push({ fingerprint: m[1].toUpperCase(), nickname: m[2] ?? "" });
        }
      }
    }
    let kv = parseKeywords(line);
    out.push({
      id,
      status,
      path,
      purpose: kv.PURPOSE ?? "",
      username: kv.SOCKS_USERNAME ?? null,
      password: kv.SOCKS_PASSWORD ?? null,
    });
  }
  return out;
}

/**
 * The newest built circuit tor uses for one isolation (a site and its nonce),
 * or null. Circuit ids grow, so the highest id is the newest.
 *
 * @param {ReturnType<typeof parseCircuits>} circuits
 * @param {string} username
 * @param {string} password
 */
export function circuitFor(circuits, username, password) {
  let found = null;
  for (let c of circuits) {
    if (
      c.status == "BUILT" &&
      c.username == username &&
      c.password == password &&
      c.path.length &&
      (!found || Number(c.id) > Number(found.id))
    ) {
      found = c;
    }
  }
  return found;
}

/**
 * A relay's nickname and address from a GETINFO ns/id/<fingerprint> value,
 * whose first line is "r <nickname> <identity> <digest> <date> <time> <IP>
 * <ORPort> <DirPort>".
 *
 * @param {string} text
 * @returns {{nickname: string, address: string}|null}
 */
export function parseRelay(text) {
  let m = /^r (\S+) \S+ \S+ \S+ \S+ ([0-9.]+) (\d+)/m.exec(String(text ?? ""));
  return m ? { nickname: m[1], address: m[2] } : null;
}

// What the Tor window does when the direct connection does not get through:
// the bridges built into tor's pt_config.json, in this order. obfs4 is the
// bundle's recommended default; Snowflake and meek reach the network through
// other people's browsers and a content delivery network, which are harder to
// block but slower (docs/research/tor-window.md section 7).
export const AUTO_BRIDGES = ["obfs4", "snowflake", "meek"];

/**
 * The next built-in bridge to try after `tried`, or null when every one was
 * tried.
 *
 * @param {string[]} tried
 */
export function nextAutoBridge(tried) {
  return AUTO_BRIDGES.find(type => !tried.includes(type)) ?? null;
}

// How long a connection may make no progress before the Tor window says it
// is blocked. tor gives up on one relay after about 10 seconds and tries
// another, so 30 seconds is three tries with nothing to show (measured on a
// network that drops every packet: tor stays at 5% for minutes).
export const STALL_MS = 30000;

// The bootstrap REASON values (control-spec.txt, "Status events") that mean
// tor's packets did not get through.
const NETWORK_REASONS = new Set([
  "CONNECTREFUSED",
  "CONNECTRESET",
  "TIMEOUT",
  "NOROUTE",
  "IOERROR",
]);

/**
 * Why a connection is stuck, in words the page can show: "clock" when tor
 * said the clock is wrong, "transport" when a bridge's program is missing or
 * failed, "blocked" when tor could not reach a relay or a bridge, and "other"
 * for the rest.
 *
 * @param {{progress: number, tag?: string, warning?: string|null, reason?: string|null, clockSkew?: boolean}} s
 * @returns {"clock"|"transport"|"blocked"|"other"}
 */
export function problemKind(s) {
  if (s.clockSkew) {
    return "clock";
  }
  if (s.reason == "PT_MISSING" || /\bpluggable transport\b|\bPT\b/i.test(s.warning ?? "")) {
    return "transport";
  }
  if (NETWORK_REASONS.has(s.reason ?? "") || (s.progress ?? 0) < 25) {
    return "blocked";
  }
  return "other";
}

// The security level: what the Tor window turns off to leave pages less to
// attack. Tor Browser's three levels (docs/research/tor-window.md section 7),
// as far as Firefox's own preferences reach: Tor Browser also uses NoScript to
// turn scripts off on http sites, which Sadim does not bundle. null keeps
// Firefox's default.
export const SECURITY_LEVELS = ["standard", "safer", "safest"];

export const SECURITY_LEVEL_PREFS = {
  // Just-in-time compilers, the part of a JavaScript engine most security
  // bugs are found in, and WebAssembly and asm.js, which need them.
  "javascript.options.ion": [null, false, false],
  "javascript.options.baselinejit": [null, false, false],
  "javascript.options.native_regexp": [null, false, false],
  "javascript.options.asmjs": [null, false, false],
  "javascript.options.wasm": [null, false, false],
  // Font features that parse complex data: Graphite and SVG glyphs.
  "gfx.font_rendering.graphite.enabled": [null, false, false],
  "gfx.font_rendering.opentype_svg.enabled": [null, false, false],
  // Maths markup.
  "mathml.disabled": [null, true, true],
  // Audio and video start only when the user presses play.
  "media.autoplay.default": [null, 5, 5],
  "media.autoplay.blocking_policy": [null, 2, 2],
  // Safest: no scripts, no SVG images, no fonts downloaded from sites.
  "javascript.enabled": [null, null, false],
  "svg.disabled": [null, null, true],
  "gfx.downloadable_fonts.enabled": [null, null, false],
};

/**
 * The preferences of one level: [name, value] where value is null for
 * Firefox's default.
 *
 * @param {string} level
 * @returns {[string, boolean|number|null][]}
 */
export function securityLevelPrefs(level) {
  let i = SECURITY_LEVELS.indexOf(level);
  if (i == -1) {
    i = 0;
  }
  return Object.entries(SECURITY_LEVEL_PREFS).map(([name, values]) => [name, values[i]]);
}

// The Tor window's own choices, kept beside bridges.json so the Tor window
// and Settings share them: the security level, whether to try the built-in
// bridges without asking, and the answer to "request English pages?" (""
// until the user answers). There is deliberately no "open onion addresses by
// themselves": Tor Browser removed that option in 13.0.12 over a
// fingerprinting risk in automatic Onion-Location redirects
// (docs/research/tor-window.md section 7), so the ".onion available" button
// waits for the user.
export const DEFAULT_SETTINGS = {
  securityLevel: "standard",
  autoBridges: false,
  englishPages: "",
};

/**
 * A saved settings object with every field checked; anything unknown or of
 * the wrong type falls back to the default.
 *
 * @param {object} saved
 */
export function normalizeSettings(saved) {
  let s = { ...DEFAULT_SETTINGS };
  if (SECURITY_LEVELS.includes(saved?.securityLevel)) {
    s.securityLevel = saved.securityLevel;
  }
  if (typeof saved?.autoBridges == "boolean") {
    s.autoBridges = saved.autoBridges;
  }
  if (["yes", "no"].includes(saved?.englishPages)) {
    s.englishPages = saved.englishPages;
  }
  return s;
}

/**
 * The user.js lines for these settings, written after tor-window-prefs.js
 * at every launch. privacy.spoof_english is always 1 or 2, so Firefox never
 * shows its own language dialog: until the user answers on about:sadim-tor,
 * the window asks for English pages, the choice that tells sites less.
 *
 * @param {object} settings normalized
 * @returns {string}
 */
export function settingsUserJS(settings) {
  let lines = [];
  for (let [name, value] of securityLevelPrefs(settings.securityLevel)) {
    if (value !== null) {
      lines.push(`user_pref(${JSON.stringify(name)}, ${JSON.stringify(value)});`);
    }
  }
  lines.push(`user_pref("privacy.spoof_english", ${settings.englishPages == "no" ? 1 : 2});`);
  lines.push(`user_pref("sadim.tor.securityLevel", ${JSON.stringify(settings.securityLevel)});`);
  return lines.join("\n") + "\n";
}

/**
 * Reads control-port replies out of a byte stream that arrives in pieces.
 * Each reply is { code, lines: [{ text, data? }] }. Asynchronous events (code
 * 650) are returned the same way; the caller tells them apart.
 */
export class ReplyReader {
  constructor() {
    this.buffer = "";
    this.current = [];
    this.data = null;
  }

  /**
   * @param {string} chunk
   * @returns {{code: number, lines: {text: string, data?: string}[]}[]}
   */
  push(chunk) {
    this.buffer += chunk;
    let replies = [];
    let nl;
    while ((nl = this.buffer.indexOf("\r\n")) != -1) {
      let line = this.buffer.slice(0, nl);
      this.buffer = this.buffer.slice(nl + 2);
      if (this.data) {
        if (line == ".") {
          this.current.push({ text: this.data.text, data: this.data.lines.join("\n") });
          this.data = null;
        } else {
          this.data.lines.push(line.startsWith("..") ? line.slice(1) : line);
        }
        continue;
      }
      let code = Number(line.slice(0, 3));
      let sep = line[3];
      let text = line.slice(4);
      if (sep == "+") {
        this.data = { text, lines: [] };
      } else {
        this.current.push({ text });
      }
      if (sep == " ") {
        replies.push({ code, lines: this.current });
        this.current = [];
      }
    }
    return replies;
  }
}

/**
 * The value of one key from a GETINFO reply.
 *
 * @param {{lines: {text: string, data?: string}[]}} reply
 * @param {string} key
 */
export function getInfoValue(reply, key) {
  for (let l of reply.lines) {
    if (l.text.startsWith(key + "=")) {
      return l.data ?? l.text.slice(key.length + 1);
    }
  }
  return null;
}

// v3 onion addresses: 56 base32 characters before ".onion". v2 addresses
// stopped working in 2021 and are not accepted.
const ONION_HOST = /(?:^|\.)[a-z2-7]{56}\.onion$/;

/** @param {string} host */
export function isOnionHost(host) {
  return ONION_HOST.test(String(host ?? "").toLowerCase());
}

/**
 * The address an Onion-Location header points to, or null when the page or
 * the header does not qualify. Following the Tor Project's specification, the
 * page must be HTTPS and not itself an onion site, and the header must be one
 * absolute http or https URL whose host is a v3 onion address.
 *
 * @param {string} header
 * @param {string} pageURL
 * @returns {string|null}
 */
export function onionLocation(header, pageURL) {
  let page = URL.parse(String(pageURL ?? ""));
  if (!page || page.protocol != "https:" || page.hostname.endsWith(".onion")) {
    return null;
  }
  let value = String(header ?? "").trim();
  if (!value || /[\s,]/.test(value)) {
    return null;
  }
  let target = URL.parse(value);
  if (!target || !["http:", "https:"].includes(target.protocol) || !isOnionHost(target.hostname)) {
    return null;
  }
  if (target.username || target.password) {
    return null;
  }
  return target.href;
}
