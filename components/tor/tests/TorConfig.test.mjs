/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/. */

// node --test components/tor/tests/*.test.mjs
import { test } from "node:test";
import assert from "node:assert/strict";
import {
  AUTO_BRIDGES,
  DEFAULT_SETTINGS,
  ReplyReader,
  SECURITY_LEVEL_PREFS,
  bridgeCommands,
  bridgeLinesFor,
  circuitFor,
  getInfoValue,
  isClockSkew,
  isOnionHost,
  isValidBridgeLine,
  nextAutoBridge,
  normalizeSettings,
  onionLocation,
  parseBootstrap,
  parseBridgeLines,
  parseCircuits,
  parsePortFile,
  parseRelay,
  parseSocksListeners,
  problemKind,
  quote,
  securityLevelPrefs,
  settingsUserJS,
  torArguments,
  transportPluginsFor,
} from "../modules/TorConfig.sys.mjs";

const ONION = "duckduckgogg42xjoc72x3sjasowoarfbgcmvfimaftt6twagswzczad.onion";
const FP = "0123456789ABCDEF0123456789ABCDEF01234567";
const PT_CONFIG = {
  pluggableTransports: {
    lyrebird:
      "ClientTransportPlugin meek_lite,obfs2,obfs3,obfs4,scramblesuit,webtunnel exec ${pt_path}lyrebird",
    snowflake: "ClientTransportPlugin snowflake exec ${pt_path}snowflake-client",
  },
  bridges: {
    obfs4: [`obfs4 192.0.2.1:443 ${FP} cert=abc+/= iat-mode=0`],
    snowflake: [
      `snowflake 192.0.2.3:80 ${FP} fingerprint=${FP} url=https://example.net/ fronts=a.example,b.example ice=stun:stun.example:3478`,
    ],
    meek: [`meek_lite 192.0.2.2:80 ${FP} url=https://meek.example/ front=www.example.com`],
  },
};

test("bridge lines: prefixes, comments, transports, junk", () => {
  let { lines, invalid } = parseBridgeLines(
    [
      "# my bridges",
      "",
      `Bridge obfs4 192.0.2.1:443 ${FP} cert=abc iat-mode=0`,
      `  webtunnel [2001:db8::1]:443 ${FP} url=https://example.org/x ver=0.0.1 `,
      "192.0.2.9:9001",
      "obfs4 not-an-address:1",
      "vanilla 192.0.2.1:443",
      'obfs4 192.0.2.1:443 cert="x"',
      "obfs4 192.0.2.1:70000",
    ].join("\r\n")
  );
  assert.deepEqual(lines, [
    `obfs4 192.0.2.1:443 ${FP} cert=abc iat-mode=0`,
    `webtunnel [2001:db8::1]:443 ${FP} url=https://example.org/x ver=0.0.1`,
    "192.0.2.9:9001",
  ]);
  assert.equal(invalid.length, 4);
  assert.equal(isValidBridgeLine("obfs4 192.0.2.1:443\nUseBridges 0"), false);
  assert.equal(isValidBridgeLine("x".repeat(3000)), false);
});

test("bridge lines: at most 64 custom bridges", () => {
  let text = Array.from({ length: 70 }, (_, i) => `192.0.2.${i}:443`).join("\n");
  let { lines, invalid } = parseBridgeLines(text);
  assert.equal(lines.length, 64);
  assert.equal(invalid.length, 6);
});

test("bridge choice to lines and plugins", () => {
  assert.deepEqual(bridgeLinesFor({ type: "none" }, PT_CONFIG), []);
  assert.deepEqual(bridgeLinesFor({ type: "bogus" }, PT_CONFIG), []);
  assert.deepEqual(bridgeLinesFor({ type: "obfs4" }, PT_CONFIG), PT_CONFIG.bridges.obfs4);
  assert.deepEqual(bridgeLinesFor({ type: "meek" }, PT_CONFIG), PT_CONFIG.bridges.meek);
  assert.deepEqual(
    bridgeLinesFor({ type: "custom", custom: "192.0.2.9:9001\njunk" }, PT_CONFIG),
    ["192.0.2.9:9001"]
  );

  let obfs4 = bridgeLinesFor({ type: "obfs4" }, PT_CONFIG);
  assert.deepEqual(transportPluginsFor(obfs4, PT_CONFIG, "pluggable_transports/"), [
    "meek_lite,obfs2,obfs3,obfs4,scramblesuit,webtunnel exec pluggable_transports/lyrebird",
  ]);
  let snow = bridgeLinesFor({ type: "snowflake" }, PT_CONFIG);
  assert.deepEqual(transportPluginsFor(snow, PT_CONFIG, "pluggable_transports\\"), [
    "snowflake exec pluggable_transports\\snowflake-client",
  ]);
  assert.deepEqual(transportPluginsFor(["192.0.2.9:9001"], PT_CONFIG, "p/"), []);
});

test("tor command line reads no torrc and owns its ports", () => {
  let args = torArguments({
    emptyFile: "/e",
    dataDir: "/d",
    portFile: "/d/control-port",
    cookieFile: "/d/cookie",
    ownerPid: 42,
    bridges: ["192.0.2.9:9001"],
    plugins: [],
  });
  let value = name => args[args.indexOf(name) + 1];
  assert.equal(value("--defaults-torrc"), "/e");
  assert.equal(value("-f"), "/e");
  assert.equal(value("--SocksPort"), "auto IsolateSOCKSAuth");
  assert.equal(value("--ControlPort"), "auto");
  assert.equal(value("--__OwningControllerProcess"), "42");
  assert.equal(value("--UseBridges"), "1");
  assert.equal(value("--Bridge"), "192.0.2.9:9001");
  assert.ok(!torArguments({ emptyFile: "/e", dataDir: "/d", portFile: "p", cookieFile: "c", ownerPid: 1 }).includes("--UseBridges"));
});

test("SETCONF commands quote every value", () => {
  assert.deepEqual(bridgeCommands([], []), [
    "SETCONF DisableNetwork=1",
    "SETCONF UseBridges=0",
    "RESETCONF Bridge ClientTransportPlugin",
    "SETCONF DisableNetwork=0",
  ]);
  assert.deepEqual(bridgeCommands(["192.0.2.9:9001"], ["obfs4 exec p/lyrebird"]), [
    "SETCONF DisableNetwork=1",
    'SETCONF ClientTransportPlugin="obfs4 exec p/lyrebird" Bridge="192.0.2.9:9001" UseBridges=1',
    "SETCONF DisableNetwork=0",
  ]);
  assert.equal(quote('a"b\\c\r\nd'), '"a\\"b\\\\cd"');
});

test("control port file and SOCKS listeners accept loopback only", () => {
  assert.equal(parsePortFile("PORT=127.0.0.1:9151\n"), 9151);
  assert.equal(parsePortFile("PORT=[::1]:9151"), 9151);
  assert.equal(parsePortFile("PORT=10.0.0.1:9151"), null);
  assert.equal(parsePortFile(""), null);
  assert.equal(parseSocksListeners('"127.0.0.1:41491"'), 41491);
  assert.equal(parseSocksListeners('"0.0.0.0:41491"'), null);
});

test("bootstrap events and GETINFO answers", () => {
  assert.deepEqual(
    parseBootstrap('NOTICE BOOTSTRAP PROGRESS=75 TAG=enough_dirinfo SUMMARY="Loaded enough directory info"'),
    { progress: 75, tag: "enough_dirinfo", summary: "Loaded enough directory info", warning: null, reason: null }
  );
  let warn = parseBootstrap(
    'STATUS_CLIENT WARN BOOTSTRAP PROGRESS=10 TAG=conn_done SUMMARY="x" WARNING="Connection refused" REASON=CONNECTREFUSED'
  );
  assert.equal(warn.warning, "Connection refused");
  assert.equal(warn.reason, "CONNECTREFUSED");
  assert.equal(parseBootstrap("STATUS_CLIENT NOTICE CIRCUIT_ESTABLISHED"), null);
  assert.equal(parseBootstrap("NOTICE BOOTSTRAP PROGRESS=250")?.progress, 100);

  let reader = new ReplyReader();
  assert.deepEqual(reader.push("250-status/bootstrap-phase=NOTICE BOOTSTRAP PROGRESS=100 TAG=done"), []);
  let [reply] = reader.push(' SUMMARY="Done"\r\n250 OK\r\n');
  assert.equal(reply.code, 250);
  assert.equal(parseBootstrap(getInfoValue(reply, "status/bootstrap-phase")).progress, 100);

  let [multi, event] = reader.push(
    "250+circuit-status=\r\n1 BUILT $A~a,$B~b PURPOSE=GENERAL\r\n..dotted\r\n.\r\n250 OK\r\n650 STATUS_CLIENT NOTICE CIRCUIT_ESTABLISHED\r\n"
  );
  assert.equal(getInfoValue(multi, "circuit-status"), "1 BUILT $A~a,$B~b PURPOSE=GENERAL\n.dotted");
  assert.deepEqual(parseCircuits(getInfoValue(multi, "circuit-status")), [
    { id: "1", status: "BUILT", path: [], purpose: "GENERAL", username: null, password: null },
  ]);
  assert.equal(event.code, 650);
  assert.equal(getInfoValue(multi, "missing"), null);
});

test("onion hosts: v3 only", () => {
  assert.equal(isOnionHost(ONION), true);
  assert.equal(isOnionHost("www." + ONION.toUpperCase()), true);
  assert.equal(isOnionHost("expyuzz4wqqyqhjn.onion"), false);
  assert.equal(isOnionHost(ONION + ".example.com"), false);
  assert.equal(isOnionHost(""), false);
});

test("Onion-Location follows the specification", () => {
  let page = "https://www.example.com/a";
  assert.equal(onionLocation(`http://${ONION}/a?b#c`, page), `http://${ONION}/a?b#c`);
  assert.equal(onionLocation(`https://${ONION}/`, page), `https://${ONION}/`);
  assert.equal(onionLocation(`http://${ONION}/`, "http://www.example.com/"), null);
  assert.equal(onionLocation(`http://${ONION}/`, `https://${ONION}/`), null);
  assert.equal(onionLocation("http://example.com/", page), null);
  assert.equal(onionLocation(`ftp://${ONION}/`, page), null);
  assert.equal(onionLocation(`http://${ONION}/, http://${ONION}/x`, page), null);
  assert.equal(onionLocation(`http://user:pw@${ONION}/`, page), null);
  assert.equal(onionLocation(`javascript:alert(1)//${ONION}`, page), null);
  assert.equal(onionLocation("", page), null);
});

// A circuit-status line as tor 0.4.9.18 wrote it for a stream sent with SOCKS
// user name "siteA.example" and password "noncexyz" (2026-12-13).
const CIRCUITS = [
  '7 BUILT $49F94D73B5695ED4E8A2FAA8509F60BD8A9E9786~drake,$ED2338CAC2711B3E331392E1ED2831219B794024~SEC6xFreeBSD64,$7973986F1C0A5767B1E2CCA7F5D8DC9346046E5F~Quintex297 BUILD_FLAGS=NEED_CAPACITY PURPOSE=GENERAL TIME_CREATED=2026-12-13T00:55:19.953722 SOCKS_USERNAME="siteA.example" SOCKS_PASSWORD="noncexyz"',
  '9 BUILT $49F94D73B5695ED4E8A2FAA8509F60BD8A9E9786~drake,$7973986F1C0A5767B1E2CCA7F5D8DC9346046E5F~Quintex297 PURPOSE=GENERAL SOCKS_USERNAME="siteA.example" SOCKS_PASSWORD="other"',
  '11 EXTENDED $49F94D73B5695ED4E8A2FAA8509F60BD8A9E9786~drake PURPOSE=GENERAL SOCKS_USERNAME="siteA.example" SOCKS_PASSWORD="noncexyz"',
  "3 BUILT $49F94D73B5695ED4E8A2FAA8509F60BD8A9E9786~drake PURPOSE=GENERAL",
].join("\n");

test("circuit-status: relays and the isolation each circuit was built for", () => {
  let circuits = parseCircuits(CIRCUITS);
  assert.equal(circuits.length, 4);
  assert.deepEqual(circuits[0].path.map(h => h.nickname), ["drake", "SEC6xFreeBSD64", "Quintex297"]);
  assert.equal(circuits[0].path[0].fingerprint, "49F94D73B5695ED4E8A2FAA8509F60BD8A9E9786");
  assert.equal(circuits[0].username, "siteA.example");
  assert.equal(circuits[0].password, "noncexyz");
  assert.equal(circuitFor(circuits, "siteA.example", "noncexyz").id, "7");
  assert.equal(circuitFor(circuits, "siteA.example", "other").id, "9");
  assert.equal(circuitFor(circuits, "siteB.example", "noncexyz"), null);
  assert.equal(circuitFor(parseCircuits("12 BUILT $X~y PURPOSE=GENERAL"), "a", "b"), null);
});

test("ns/id answers give the relay's nickname and address", () => {
  assert.deepEqual(
    parseRelay("r drake SflNc7VpXtToovqoUJ9gvYqel4Y WddpygIzbnhVUokc7tlqW2EOxJw 2038-01-01 00:00:00 96.9.98.76 443 0\ns Fast Guard"),
    { nickname: "drake", address: "96.9.98.76" }
  );
  assert.equal(parseRelay(""), null);
});

test("a stuck connection is named by what tor reported", () => {
  assert.equal(problemKind({ progress: 5, reason: null }), "blocked");
  assert.equal(problemKind({ progress: 75, reason: "TIMEOUT" }), "blocked");
  assert.equal(problemKind({ progress: 75, reason: "MISC" }), "other");
  assert.equal(problemKind({ progress: 5, reason: "PT_MISSING" }), "transport");
  assert.equal(problemKind({ progress: 5, clockSkew: true }), "clock");
  assert.equal(isClockSkew("WARN CLOCK_SKEW SKEW=-7200 SOURCE=OR:192.0.2.1:443"), true);
  assert.equal(isClockSkew("NOTICE BOOTSTRAP PROGRESS=5"), false);
});

test("built-in bridges are tried in order, each once", () => {
  assert.deepEqual(AUTO_BRIDGES, ["obfs4", "snowflake", "meek"]);
  assert.equal(nextAutoBridge([]), "obfs4");
  assert.equal(nextAutoBridge(["obfs4"]), "snowflake");
  assert.equal(nextAutoBridge(["obfs4", "snowflake", "meek"]), null);
});

test("security levels only ever turn things off", () => {
  let standard = securityLevelPrefs("standard");
  assert.ok(standard.every(([, v]) => v === null));
  let safer = Object.fromEntries(securityLevelPrefs("safer"));
  let safest = Object.fromEntries(securityLevelPrefs("safest"));
  assert.equal(safer["javascript.options.ion"], false);
  assert.equal(safer["javascript.enabled"], null);
  assert.equal(safest["javascript.enabled"], false);
  assert.equal(safest["svg.disabled"], true);
  // Every value Safer sets, Safest sets the same way.
  for (let [name, value] of Object.entries(safer)) {
    if (value !== null) {
      assert.equal(safest[name], value, name);
    }
  }
  assert.deepEqual(securityLevelPrefs("bogus"), standard);
  for (let values of Object.values(SECURITY_LEVEL_PREFS)) {
    assert.equal(values.length, 3);
  }
});

test("settings: checked fields, and user.js never leaves Firefox's language dialog on", () => {
  assert.deepEqual(normalizeSettings(null), DEFAULT_SETTINGS);
  assert.deepEqual(
    normalizeSettings({ securityLevel: "safest", autoBridges: "yes", englishPages: "no", x: 1 }),
    { securityLevel: "safest", autoBridges: false, englishPages: "no" }
  );
  let unanswered = settingsUserJS(normalizeSettings({}));
  assert.match(unanswered, /^user_pref\("privacy\.spoof_english", 2\);$/m);
  assert.doesNotMatch(unanswered, /javascript\.enabled/);
  let arabic = settingsUserJS(normalizeSettings({ englishPages: "no", securityLevel: "safest" }));
  assert.match(arabic, /^user_pref\("privacy\.spoof_english", 1\);$/m);
  assert.match(arabic, /^user_pref\("javascript\.enabled", false\);$/m);
  assert.match(arabic, /^user_pref\("sadim\.tor\.securityLevel", "safest"\);$/m);
});
