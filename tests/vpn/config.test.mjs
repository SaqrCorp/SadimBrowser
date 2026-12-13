// This Source Code Form is subject to the terms of the Mozilla Public
// License, v. 2.0. If a copy of the MPL was not distributed with this
// file, You can obtain one at http://mozilla.org/MPL/2.0/.
//
// Tests for the VPN handler's pure helpers (vpn/SadimVPNConfig.sys.mjs).
// Run: node --test tests/vpn/*.test.mjs
// The keys below are random test values, not anyone's keys.

import { test } from "node:test";
import assert from "node:assert/strict";
import {
  INHERIT,
  NO_RETRY,
  RETRY_FIRST_MS,
  RETRY_MAX_MS,
  retryGap,
  isBridgeFile,
  removeEach,
  OFF,
  checkProxy,
  describeWireGuard,
  isLocalDestination,
  parseProxyURL,
  parseTrace,
  parseWireGuard,
  randomToken,
  renderWireproxy,
  resolveRule,
  splitHostPort,
} from "../../vpn/SadimVPNConfig.sys.mjs";

const PRIV = "il+BKqdg6NRyXOitfPkPZnu+ZVY+ArKPcyxQZgN+2Y8=";
const PUB = "0zFhrU65AOffLQqxOiU+hWT0NQ27t5lKZrbuctZwmkU=";
const PSK = "FlHISQNYaWdXPHg7YnKhxrEFU994e/LBVL6Lkyu+rSU=";

const GOOD = `# A provider's file
[Interface]
PrivateKey = ${PRIV}
Address = 10.66.0.2/32, fd00::2
DNS = 10.66.0.1, example.internal
MTU = 1420

[Peer]
PublicKey = ${PUB}
PresharedKey = ${PSK}
Endpoint = vpn.example.net:51820
AllowedIPs = 0.0.0.0/0, ::/0
PersistentKeepalive = 25
`;

test("a full-tunnel WireGuard file parses", () => {
  let r = parseWireGuard(GOOD);
  assert.equal(r.ok, true, r.errors.join());
  assert.deepEqual(r.warnings, []);
  assert.deepEqual(r.config.interface.dns, ["10.66.0.1"]);
  assert.deepEqual(r.config.interface.dnsSearch, ["example.internal"]);
  assert.deepEqual(describeWireGuard(r.config), {
    host: "vpn.example.net",
    port: 51820,
    addresses: ["10.66.0.2/32", "fd00::2"],
    dns: ["10.66.0.1"],
  });
});

test("Windows line endings and key case are accepted", () => {
  let r = parseWireGuard(GOOD.replace(/\n/g, "\r\n").replace("PrivateKey", "privatekey"));
  assert.equal(r.ok, true, r.errors.join());
});

test("a file without DNS is refused: the bridge would use the system resolver", () => {
  let r = parseWireGuard(GOOD.replace(/^DNS = .*\n/m, ""));
  assert.equal(r.ok, false);
  assert.ok(r.errors.includes("no-dns"));
  // Search domains alone are not a DNS server either.
  r = parseWireGuard(GOOD.replace(/^DNS = .*$/m, "DNS = corp.example"));
  assert.ok(r.errors.includes("no-dns"));
});

test("broken files name each problem", () => {
  assert.deepEqual(parseWireGuard("").errors, ["no-interface", "no-peer"]);
  assert.ok(parseWireGuard(GOOD.replace(PRIV, "short=")).errors.includes("private-key"));
  assert.ok(parseWireGuard(GOOD.replace(PUB, "nope")).errors.includes("public-key"));
  assert.ok(parseWireGuard(GOOD.replace(PSK, "nope")).errors.includes("preshared-key"));
  assert.ok(parseWireGuard(GOOD.replace("vpn.example.net:51820", "vpn.example.net")).errors.includes("endpoint"));
  assert.ok(parseWireGuard(GOOD.replace("10.66.0.2/32,", "10.66.0.2/33,")).errors.includes("address"));
  assert.ok(parseWireGuard(GOOD.replace("MTU = 1420", "MTU = 100")).errors.includes("mtu"));
  assert.ok(parseWireGuard(GOOD.replace("= 25", "= -1")).errors.includes("keepalive"));
  assert.ok(parseWireGuard(GOOD.replace("::/0", "everything")).errors.includes("allowed-ips"));
  assert.ok(parseWireGuard(GOOD.replace("::/0", "2001:db8::1")).errors.includes("allowed-ips"));
  assert.equal(parseWireGuard(GOOD.replace("10.66.0.2/32,", "10.66.0.2,")).ok, true);
  assert.ok(parseWireGuard(GOOD + "[Interface]\n").errors.includes("two-interfaces"));
  assert.deepEqual(parseWireGuard(null).errors, ["unreadable"]);
  assert.deepEqual(parseWireGuard("x".repeat(70000)).errors, ["unreadable"]);
});

test("a split tunnel is allowed with a warning", () => {
  let r = parseWireGuard(GOOD.replace("0.0.0.0/0, ::/0", "10.0.0.0/8"));
  assert.equal(r.ok, true);
  assert.deepEqual(r.warnings, ["partial-routes"]);
});

test("the bridge configuration keeps DNS and adds a private SOCKS listener", () => {
  let { config } = parseWireGuard(GOOD);
  let socks = { port: 41234, username: "a".repeat(24), password: "B".repeat(32) };
  let out = renderWireproxy(config, socks);
  assert.match(out, /^DNS = 10\.66\.0\.1$/m);
  assert.match(out, /^BindAddress = 127\.0\.0\.1:41234$/m);
  assert.match(out, new RegExp(`^Username = a{24}$`, "m"));
  assert.match(out, /^PresharedKey = /m);
  assert.doesNotMatch(out, /example\.internal/);
  // A listener without credentials, or off loopback, is never written.
  assert.throws(() => renderWireproxy(config, { ...socks, username: "" }));
  assert.throws(() => renderWireproxy(config, { ...socks, password: "x y" }));
});

test("proxies are checked", () => {
  assert.equal(checkProxy({ kind: "socks5", host: "127.0.0.1", port: "9050" }).ok, true);
  assert.equal(checkProxy({ kind: "https", host: "[::1]", port: 443 }).proxy.host, "::1");
  assert.deepEqual(checkProxy({ kind: "ftp", host: "x", port: 1 }).errors, ["kind"]);
  assert.deepEqual(checkProxy({ kind: "http", host: "bad host", port: 0 }).errors, ["host", "port"]);
  assert.deepEqual(checkProxy({ kind: "https", host: "p.example", port: 8080, password: "x" }).errors, ["username"]);
  assert.deepEqual(checkProxy({ kind: "http", host: "p.example", port: 8080, username: "me" }).errors, ["http-credentials"]);
  assert.equal(checkProxy({ kind: "https", host: "p.example", port: 443, username: "me", password: "pw" }).ok, true);
});

test("a pasted proxy address fills the fields", () => {
  let r = parseProxyURL("socks5h://me:p%40ss@proxy.example:1080");
  assert.deepEqual(r.proxy, { kind: "socks5", host: "proxy.example", port: 1080, username: "me", password: "p@ss" });
  assert.equal(parseProxyURL("http://[2001:db8::1]:3128/").proxy.host, "2001:db8::1");
  assert.equal(parseProxyURL("proxy.example:1080").ok, false);
  assert.equal(parseProxyURL("socks5://%zz@h:1").ok, false);
});

test("the most specific scope wins and OFF stops the search", () => {
  let rules = { profile: "home", private: INHERIT, containers: { 2: "work", 3: OFF } };
  assert.equal(resolveRule({}, rules), "home");
  assert.equal(resolveRule({ privateBrowsing: true }, rules), "home");
  assert.equal(resolveRule({ privateBrowsing: true }, { ...rules, private: OFF }), null);
  assert.equal(resolveRule({ userContextId: 2 }, rules), "work");
  assert.equal(resolveRule({ userContextId: 3 }, rules), null);
  assert.equal(resolveRule({ userContextId: 9 }, rules), "home");
  assert.equal(resolveRule({ window: "travel", userContextId: 2 }, rules), "travel");
  assert.equal(resolveRule({ window: OFF, userContextId: 2 }, rules), null);
  assert.equal(resolveRule({ window: INHERIT, userContextId: 2 }, rules), "work");
  assert.equal(resolveRule({}, { profile: OFF, containers: {} }), null);
});

test("local destinations stay off the VPN", () => {
  for (let host of ["localhost", "app.localhost", "127.0.0.1", "10.1.2.3", "172.16.0.1", "192.168.1.1", "169.254.1.1", "[::1]", "fd12::1", "fe80::1"]) {
    assert.equal(isLocalDestination(host), true, host);
  }
  for (let host of ["example.com", "8.8.8.8", "172.32.0.1", "2001:db8::1", "localhost.example.com"]) {
    assert.equal(isLocalDestination(host), false, host);
  }
});

test("the exit check reads Cloudflare's trace", () => {
  let text = "fl=1\nh=www.cloudflare.com\nip=203.0.113.7\nts=1\nloc=DE\ncolo=FRA\n";
  assert.deepEqual(parseTrace(text), { ip: "203.0.113.7", country: "DE" });
  assert.deepEqual(parseTrace("ip=2001:db8::7\nloc=XX\n"), { ip: "2001:db8::7", country: "" });
  assert.equal(parseTrace("<html>captive portal</html>"), null);
});

test("host:port splitting and random tokens", () => {
  assert.deepEqual(splitHostPort("[2001:db8::1]:51820"), { host: "2001:db8::1", port: 51820 });
  assert.equal(splitHostPort("host:99999"), null);
  let calls = 0;
  let token = randomToken(32, n => {
    calls++;
    return Uint8Array.from({ length: n }, (_, i) => (i * 37 + calls) % 256);
  });
  assert.match(token, /^[A-Za-z0-9]{32}$/);
});

test("only bridge-<n>.conf files count as left-over bridge configs", () => {
  assert.equal(isBridgeFile("bridge-12.conf"), true);
  for (const name of ["bridge-.conf", "bridge-1.conf.bak", "settings.json", "xbridge-1.conf", "bridge-a.conf"]) {
    assert.equal(isBridgeFile(name), false, name);
  }
});

test("removeEach goes on past a file it cannot delete and never rejects", async () => {
  const removed = [];
  const failed = await removeEach(["a", "b", "c"], async path => {
    if (path === "b") {
      throw new Error("in use");
    }
    removed.push(path);
  });
  assert.deepEqual(removed, ["a", "c"]);
  assert.deepEqual(failed, ["b"]);
  assert.deepEqual(await removeEach([], async () => {}), []);
});

test("a failed connection is retried less and less often", () => {
  assert.equal(retryGap("unreachable", 0), RETRY_FIRST_MS);
  assert.equal(retryGap("unreachable", 1), RETRY_FIRST_MS);
  assert.equal(retryGap("unreachable", 2), 2 * RETRY_FIRST_MS);
  assert.equal(retryGap("bridge-exit", 4), 8 * RETRY_FIRST_MS);
  assert.equal(retryGap("no-internet", 50), RETRY_MAX_MS);
});

test("a failure that retrying cannot fix waits for the user", () => {
  for (const code of ["config", "missing"]) {
    assert.ok(NO_RETRY.has(code));
    assert.equal(retryGap(code, 1), Infinity);
  }
  assert.ok(Number.isFinite(retryGap("unknown", 3)));
});
