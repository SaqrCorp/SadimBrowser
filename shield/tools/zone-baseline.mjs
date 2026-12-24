#!/usr/bin/env node
/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/. */

// Bring Saqr Tech's Cloudflare zone to SShield's baseline
// (SaqrCorp/SShield-Extended's docs/SECURITY-BASELINE.md): HTTPS and TLS settings, security level and
// Browser Integrity Check, HSTS, DNSSEC, CAA, the Free Managed Ruleset, a
// custom rule blocking scanner paths, one rate limiting rule for sign-in
// posts, Email Routing with a dropping catch-all, DMARC, null SPF on hosts
// that send no mail, MTA-STS and TLS reports, Bot Fight Mode (when
// baseline.json says so) and (only when asked) Cloudflare Access for the
// dashboards. Every part is on Cloudflare's free plans. What is wanted is in
// baseline.json; this file only compares and writes. Node only, no packages.
//
//   node tools/zone-baseline.mjs                 read the zone, print what would change
//   node tools/zone-baseline.mjs --apply         make the changes
//   node tools/zone-baseline.mjs --replay f.json plan from saved GET answers, no network
//
//   --with-bot-fight-mode   turn on Bot Fight Mode even when baseline.json's
//                           botFightMode is false (it cannot be skipped for
//                           API clients or the watcher; the tool never turns it off)
//   --with-access           also set up Access apps for the dashboards
//   --dmarc-policy P        none, quarantine or reject (default: baseline.json)
//
// Needs CLOUDFLARE_API_TOKEN with Zone Settings, DNS, Zone WAF, Email
// Routing, DNSSEC (and Bot Management, Access when asked) on the zone and its
// account. CLOUDFLARE_ACCOUNT_ID is optional; the zone names its account.
// Running it twice changes nothing the second time.

import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { CONTACT, ZONE } from "../lib/hosts.mjs";
import { policyText, stsRecord } from "../mail/mta-sts/policy.mjs";

const API = "https://api.cloudflare.com/client/v4";
const TAG = "sshield-baseline";

// The zone's name is server.json's zone, the one place it is written
// (lib/hosts.mjs); baseline.json holds what the zone must have.
const WANTED = JSON.parse(readFileSync(new URL("../baseline.json", import.meta.url), "utf8"));
export const BASELINE = { ...WANTED, zone: { ...WANTED.zone, name: ZONE } };

// ---- Values ----------------------------------------------------------------

/** A TXT record's text with Cloudflare's quoting removed ("a" "b" becomes ab). */
export function txtValue(content) {
  const s = String(content ?? "").trim();
  if (!s.startsWith('"')) {
    return s;
  }
  return [...s.matchAll(/"((?:[^"\\]|\\.)*)"/g)].map(m => m[1].replace(/\\(.)/g, "$1")).join("");
}

/** DMARC tags in order: v=DMARC1; p=none; ... as [name, value] pairs, names lower case. */
export function dmarcTags(record) {
  const out = [];
  for (const part of String(record ?? "").split(";")) {
    const at = part.indexOf("=");
    if (at > 0) {
      out.push([part.slice(0, at).trim().toLowerCase(), part.slice(at + 1).trim()]);
    }
  }
  return out;
}

/**
 * The DMARC record to publish: the existing one's tags kept (rua and ruf
 * above all, which DMARC Management adds), the wanted tags set over them,
 * v=DMARC1 first and p second as RFC 7489 section 6.3 requires.
 */
export function mergeDmarc(existing, wanted) {
  const tags = new Map(dmarcTags(existing).filter(([k]) => k != "v"));
  for (const [k, v] of Object.entries(wanted)) {
    tags.set(k.toLowerCase(), String(v));
  }
  if (!tags.has("p")) {
    tags.set("p", "none");
  }
  const p = tags.get("p");
  tags.delete("p");
  return ["v=DMARC1", `p=${p}`, ...[...tags].map(([k, v]) => `${k}=${v}`)].join("; ");
}

/** The rate limiting rule's filter. The Free plan matches on the path only (no method). */
export function pathExpression(paths) {
  for (const p of paths) {
    if (!/^\/[A-Za-z0-9._~/-]*$/.test(p)) {
      throw new Error(`rate limit: bad path ${JSON.stringify(p)}`);
    }
  }
  return `(http.request.uri.path in {${paths.map(p => JSON.stringify(p)).join(" ")}})`;
}

/**
 * The one rate limiting rule Free allows: counted per address and location,
 * blocked for `timeout` seconds once `requests` arrive within `period`
 * (developers.cloudflare.com/waf/rate-limiting-rules/, read 2026-12-15:
 * Free allows a 10 second period and timeout, and requires cf.colo.id and
 * ip.src as the characteristics).
 */
export function rateLimitRule({ description, paths, requests, period, timeout }) {
  return {
    description,
    expression: pathExpression(paths),
    action: "block",
    enabled: true,
    ratelimit: {
      characteristics: ["cf.colo.id", "ip.src"],
      period,
      requests_per_period: requests,
      mitigation_timeout: timeout,
    },
  };
}

/**
 * The custom rule that blocks paths only scanners ask for (secrets, other
 * platforms' admin pages). contains and lower() are on every plan; matches
 * (regular expressions) is not, so none is used.
 */
export function blockRule({ description, contains }) {
  for (const p of contains) {
    if (!/^\/[a-z0-9._~/-]+$/.test(p)) {
      throw new Error(`block paths: bad path ${JSON.stringify(p)} (lower case, starting with /)`);
    }
  }
  const any = contains.map(p => `lower(http.request.uri.path) contains ${JSON.stringify(p)}`).join(" or ");
  return { description, expression: `(${any}) and not starts_with(http.request.uri.path, "/.well-known/")`, action: "block", enabled: true };
}

/** The rule that runs the Free Managed Ruleset in the zone's managed phase. */
export function managedRule(id) {
  return { description: `${TAG}: Cloudflare Free Managed Ruleset`, expression: "true", action: "execute", action_parameters: { id }, enabled: true };
}

const same = (a, b) => JSON.stringify(a) == JSON.stringify(b);
const sameRule = (have, want) =>
  have.expression == want.expression && have.action == want.action && have.enabled !== false && same(have.ratelimit ?? null, want.ratelimit ?? null) && same(have.action_parameters?.id ?? null, want.action_parameters?.id ?? null);

// ---- Reading ---------------------------------------------------------------

/** A Cloudflare API caller: fetch with the token, or answers read from a replay file. */
export function apiClient({ token, fetchFn = fetch, replay = null }) {
  return async (method, path, body) => {
    if (replay) {
      if (method != "GET") {
        throw new Error("replay: only GET is read from the file");
      }
      const saved = replay[`GET ${path}`];
      if (!saved) {
        return { ok: false, status: 404, result: null, errors: [{ message: "not in the replay file" }], missing: true };
      }
      const b = saved.body ?? saved;
      return { ok: (saved.status ?? 200) < 400 && b.success !== false, status: saved.status ?? 200, result: b.result ?? null, info: b.result_info, errors: b.errors ?? [] };
    }
    const f = fetchFn;
    const res = await f(`${API}${path}`, {
      method,
      headers: { authorization: `Bearer ${token}`, "content-type": "application/json" },
      body: body === undefined ? undefined : JSON.stringify(body),
      signal: AbortSignal.timeout(30_000),
    });
    const b = await res.json().catch(() => ({}));
    return { ok: res.ok && b.success !== false, status: res.status, result: b.result ?? null, info: b.result_info, errors: b.errors ?? [] };
  };
}

async function pages(cf, path) {
  const out = [];
  for (let page = 1; page <= 50; page++) {
    const r = await cf("GET", `${path}${path.includes("?") ? "&" : "?"}per_page=100&page=${page}`);
    if (!r.ok) {
      return { ok: false, status: r.status, result: out, errors: r.errors };
    }
    out.push(...(r.result ?? []));
    if (!r.info || page >= (r.info.total_pages ?? 1)) {
      break;
    }
  }
  return { ok: true, result: out };
}

/** Everything the plan compares, read with GET only. */
export async function readState(cf, { baseline = BASELINE, accountId, withBots = false, withAccess = false } = {}) {
  const z = baseline.zone;
  const zones = await cf("GET", `/zones?name=${encodeURIComponent(z.name)}`);
  const zone = zones.result?.[0];
  if (!zones.ok || !zone) {
    throw new Error(`zone ${z.name}: not found or not readable (HTTP ${zones.status})`);
  }
  const Z = `/zones/${zone.id}`;
  const account = accountId || zone.account?.id;
  const A = `/accounts/${account}`;
  const state = { zone, account, settings: {}, warnings: [] };
  for (const key of [...Object.keys(z.settings), "security_header"]) {
    state.settings[key] = await cf("GET", `${Z}/settings/${key}`);
  }
  state.dnssec = await cf("GET", `${Z}/dnssec`);
  state.dns = await pages(cf, `${Z}/dns_records`);
  state.routing = await cf("GET", `${Z}/email/routing`);
  state.rules = await pages(cf, `${Z}/email/routing/rules`);
  state.catchAll = await cf("GET", `${Z}/email/routing/rules/catch_all`);
  state.addresses = await pages(cf, `${A}/email/routing/addresses`);
  state.ratelimit = await cf("GET", `${Z}/rulesets/phases/http_ratelimit/entrypoint`);
  state.managed = await cf("GET", `${Z}/rulesets/phases/http_request_firewall_managed/entrypoint`);
  state.custom = await cf("GET", `${Z}/rulesets/phases/http_request_firewall_custom/entrypoint`);
  if (withBots || z.botFightMode) {
    state.bots = await cf("GET", `${Z}/bot_management`);
  }
  if (withAccess) {
    state.accessOrg = await cf("GET", `${A}/access/organizations`);
    state.idps = await pages(cf, `${A}/access/identity_providers`);
    state.apps = await pages(cf, `${A}/access/apps`);
  }
  for (const [name, r] of Object.entries({ dnssec: state.dnssec, dns: state.dns, routing: state.routing, addresses: state.addresses, ...state.settings })) {
    if (!r.ok && r.status != 404) {
      state.warnings.push(`${name}: could not read (HTTP ${r.status}${r.errors?.[0]?.message ? `, ${r.errors[0].message}` : ""})`);
    }
  }
  return state;
}

// ---- Planning --------------------------------------------------------------

/**
 * What to change, as API calls, plus what only the owner can do. Pure: the
 * same state always gives the same plan.
 *
 * @returns {Promise<{steps: {area: string, title: string, method: string, path: string, body?: object}[], owner: string[], skipped: string[]}>}
 */
export async function plan(state, { baseline = BASELINE, contact = CONTACT, dmarcPolicy, withBots = false, withAccess = false } = {}) {
  const z = baseline.zone;
  const mail = baseline.email;
  const name = state.zone.name;
  const Z = `/zones/${state.zone.id}`;
  const A = `/accounts/${state.account}`;
  const steps = [];
  const owner = [];
  const skipped = [...state.warnings];
  const step = (area, title, method, path, body) => steps.push({ area, title, method, path, ...(body === undefined ? {} : { body }) });

  if (state.zone.status != "active") {
    owner.push(`The zone is ${state.zone.status}: the registrar must list ${(state.zone.name_servers ?? []).join(" and ")} as its name servers; Cloudflare activates the zone once it sees them, and settings apply to traffic only then.`);
  }

  // Settings and HSTS.
  for (const [key, value] of Object.entries(z.settings)) {
    const have = state.settings[key];
    if (have?.ok && have.result?.value !== value) {
      step("tls", `${key}: ${JSON.stringify(have.result?.value)} to ${JSON.stringify(value)}`, "PATCH", `${Z}/settings/${key}`, { value });
    }
  }
  const sh = state.settings.security_header;
  const wantHsts = z.hsts;
  if (sh?.ok && !same(sh.result?.value?.strict_transport_security ?? null, wantHsts)) {
    step("tls", `HSTS: max-age ${wantHsts.max_age}, subdomains ${wantHsts.include_subdomains}, preload ${wantHsts.preload}`, "PATCH", `${Z}/settings/security_header`, {
      value: { strict_transport_security: wantHsts },
    });
  }

  // DNSSEC: Cloudflare signs; the registrar must publish the DS record.
  if (z.dnssec && state.dnssec.ok) {
    const s = state.dnssec.result?.status;
    if (s != "active" && s != "pending") {
      step("dns", "DNSSEC on", "PATCH", `${Z}/dnssec`, { status: "active" });
    }
    if (s != "active") {
      owner.push(`Add the DS record at the registrar once DNSSEC is on${state.dnssec.result?.ds ? `: ${state.dnssec.result.ds}` : " (Cloudflare shows it under DNS, Settings)"}.`);
    }
  }

  // DNS records.
  const records = state.dns.ok ? state.dns.result : null;
  if (records) {
    const at = host => records.filter(r => r.name == host);
    const txts = host => at(host).filter(r => r.type == "TXT");
    const upsertTxt = (area, host, content, matches) => {
      const have = txts(host).find(r => matches(txtValue(r.content)));
      if (!have) {
        step(area, `${host} TXT ${content}`, "POST", `${Z}/dns_records`, { type: "TXT", name: host, content: JSON.stringify(content), ttl: 1, comment: TAG });
      } else if (txtValue(have.content) != content) {
        step(area, `${host} TXT ${txtValue(have.content)} to ${content}`, "PATCH", `${Z}/dns_records/${have.id}`, { content: JSON.stringify(content) });
      }
    };

    const dmarcHost = `_dmarc.${name}`;
    const old = txts(dmarcHost).find(r => /^v=DMARC1/i.test(txtValue(r.content)));
    const wanted = { ...mail.dmarc, ...(dmarcPolicy ? { p: dmarcPolicy } : {}) };
    upsertTxt("email", dmarcHost, mergeDmarc(old ? txtValue(old.content) : "", wanted), v => /^v=DMARC1/i.test(v));

    for (const label of mail.nullSpf) {
      const host = `${label}.${name}`;
      if (at(host).some(r => r.type == "MX")) {
        skipped.push(`${host}: receives mail (MX), so no null SPF`);
      } else if (!txts(host).some(r => /^v=spf1/i.test(txtValue(r.content)))) {
        step("email", `${host} TXT v=spf1 -all (sends no mail)`, "POST", `${Z}/dns_records`, { type: "TXT", name: host, content: '"v=spf1 -all"', ttl: 1, comment: TAG });
      }
    }

    if (mail.mtaSts) {
      upsertTxt("email", `_mta-sts.${name}`, await stsRecord(policyText()), v => /^v=STSv1/i.test(v));
      upsertTxt("email", `_smtp._tls.${name}`, `v=TLSRPTv1; rua=mailto:${mail.tlsRpt}@${name}`, v => /^v=TLSRPTv1/i.test(v));
      owner.push(`Deploy the MTA-STS Worker after any change to mail/mta-sts/ (the record above follows the policy): npx wrangler@4.173.1 deploy -c mail/mta-sts/wrangler.toml`);
    }

    const caa = at(name).filter(r => r.type == "CAA");
    for (const value of z.caa) {
      if (!caa.some(r => r.data?.tag == "issue" && r.data?.value == value)) {
        step("dns", `CAA issue ${value}`, "POST", `${Z}/dns_records`, { type: "CAA", name, data: { flags: 0, tag: "issue", value }, ttl: 1, comment: TAG });
      }
    }
  }

  // Email Routing.
  if (state.routing.ok) {
    if (!state.routing.result?.enabled) {
      step("email", "Email Routing on (adds its MX, SPF and DKIM records)", "POST", `${Z}/email/routing/enable`, {});
    }
    const addresses = state.addresses.ok ? state.addresses.result : [];
    const rules = state.rules.ok ? state.rules.result : [];
    const ruleFor = to => rules.find(r => r.matchers?.some(m => m.type == "literal" && m.field == "to" && m.value?.toLowerCase() == to));
    // A contact on the zone itself (hello@) is routed, not a destination:
    // the other addresses go where its own rule sends it, else to the one
    // confirmed destination. The inbox is never written in this repository.
    const own = contact.toLowerCase().endsWith(`@${name}`);
    const confirmed = addresses.filter(a => a.verified);
    const target = own ? (ruleFor(contact.toLowerCase())?.actions?.find(a => a.type == "forward")?.value?.[0] ?? (confirmed.length == 1 ? confirmed[0].email : null)) : contact;
    const dest = target && addresses.find(a => a.email?.toLowerCase() == target.toLowerCase());
    if (!target) {
      owner.push(`Add the inbox ${contact} should reach as a destination address (Email, Email Routing, Destination addresses) and confirm it; routing rules are added on the next run.`);
    } else if (!dest) {
      step("email", `destination ${target}`, "POST", `${A}/email/routing/addresses`, { email: target });
      owner.push(`Open the message Cloudflare sends to ${target} and confirm it; routing rules are added on the next run.`);
    } else if (!dest.verified) {
      owner.push(`Confirm ${target} from Cloudflare's message; routing rules are added on the next run.`);
    }
    for (const local of mail.addresses) {
      const to = `${local}@${name}`;
      if (ruleFor(to)) {
        continue;
      }
      if (!dest?.verified) {
        skipped.push(`${to}: waits for ${target ?? "a destination"} to be confirmed`);
        continue;
      }
      step("email", `${to} forwards to ${own ? `${contact}'s inbox` : target}`, "POST", `${Z}/email/routing/rules`, {
        name: `${TAG}: ${local}`,
        enabled: true,
        matchers: [{ type: "literal", field: "to", value: to }],
        actions: [{ type: "forward", value: [target] }],
      });
    }
    const ca = state.catchAll.ok ? state.catchAll.result : null;
    if (mail.catchAll == "drop" && !(ca?.enabled && ca.actions?.[0]?.type == "drop")) {
      step("email", "catch-all drops mail to any other address", "PUT", `${Z}/email/routing/rules/catch_all`, {
        name: `${TAG}: drop the rest`,
        enabled: true,
        matchers: [{ type: "all" }],
        actions: [{ type: "drop" }],
      });
    }
    owner.push("Turn on DMARC Management (Email, DMARC Management) to receive the aggregate reports; this tool keeps the rua it adds.");
  }

  // WAF: the managed ruleset, the scanner paths and the rate limit.
  const want = { managed: managedRule(z.managedRuleset), custom: blockRule(z.blockPaths), ratelimit: rateLimitRule(z.rateLimit) };
  for (const [key, phase] of [
    ["managed", "http_request_firewall_managed"],
    ["custom", "http_request_firewall_custom"],
    ["ratelimit", "http_ratelimit"],
  ]) {
    const r = state[key];
    const rule = want[key];
    if (r.status == 404) {
      step("waf", `${phase}: ${rule.description}`, "PUT", `${Z}/rulesets/phases/${phase}/entrypoint`, { rules: [rule] });
      continue;
    }
    if (!r.ok) {
      skipped.push(`${phase}: could not read (HTTP ${r.status})`);
      continue;
    }
    const rules = r.result?.rules ?? [];
    const mine = rules.find(x => x.description == rule.description || (key == "managed" && x.action == "execute" && x.action_parameters?.id == z.managedRuleset));
    if (mine && sameRule(mine, rule)) {
      continue;
    }
    if (mine) {
      step("waf", `${phase}: update ${rule.description}`, "PATCH", `${Z}/rulesets/${r.result.id}/rules/${mine.id}`, rule);
    } else if (key == "ratelimit" && rules.length) {
      skipped.push(`${phase}: the plan's one rule is taken by "${rules[0].description}"; not replaced`);
    } else {
      step("waf", `${phase}: ${rule.description}`, "POST", `${Z}/rulesets/${r.result.id}/rules`, rule);
    }
  }

  if ((withBots || z.botFightMode) && state.bots?.ok && !state.bots.result?.fight_mode) {
    step("bots", "Bot Fight Mode on", "PUT", `${Z}/bot_management`, { fight_mode: true });
  }

  if (withAccess) {
    const access = baseline.access;
    if (!state.accessOrg?.ok || !state.accessOrg.result) {
      owner.push("Access needs a Zero Trust organisation, and Cloudflare asks for a payment method even on the free plan. Create one, then run with --with-access again.");
    } else {
      const otp = state.idps.result?.find(i => i.type == "onetimepin");
      if (!otp) {
        step("access", "one-time PIN sign-in", "POST", `${A}/access/identity_providers`, { type: "onetimepin", name: "One-time PIN", config: {} });
      }
      // The same people as the app the owner set up by hand, so no address is written in this repository.
      const source = access.policyFrom && state.apps.result?.find(a => a.name == access.policyFrom);
      const copied = (source?.policies ?? []).filter(p => p.decision == "allow").flatMap(p => p.include ?? []);
      const include = copied.length ? copied : [...new Set([contact, ...access.emails])].map(email => ({ email: { email } }));
      if (access.policyFrom && !copied.length) {
        skipped.push(`access: no allow policy on "${access.policyFrom}", so the apps let in ${contact} only`);
      }
      for (const app of access.apps) {
        if (state.apps.result?.some(a => a.name == app.name)) {
          continue;
        }
        step("access", `${app.name}: ${app.domains.join(", ")}`, "POST", `${A}/access/apps`, {
          type: "self_hosted",
          name: app.name,
          domain: app.domains[0],
          self_hosted_domains: app.domains,
          session_duration: access.sessionDuration,
          app_launcher_visible: false,
          ...(otp ? { allowed_idps: [otp.id], auto_redirect_to_identity: true } : {}),
          policies: [{ name: `${TAG}: owners`, decision: "allow", include, precedence: 1 }],
        });
      }
    }
  }

  return { steps, owner: [...new Set(owner)], skipped };
}

// ---- Command line ----------------------------------------------------------

function show(text, zoneId, accountId) {
  return text.replaceAll(zoneId, ":zone").replaceAll(accountId, ":account");
}

export async function main(argv = process.argv.slice(2), { env = process.env, log = console.log } = {}) {
  const flag = f => argv.includes(f);
  const value = f => (argv.indexOf(f) >= 0 ? argv[argv.indexOf(f) + 1] : undefined);
  const replayFile = value("--replay");
  const apply = flag("--apply");
  const dmarcPolicy = value("--dmarc-policy");
  if (dmarcPolicy && !["none", "quarantine", "reject"].includes(dmarcPolicy)) {
    throw new Error("--dmarc-policy is none, quarantine or reject");
  }
  if (apply && replayFile) {
    throw new Error("--apply writes to Cloudflare; it cannot run from a replay file");
  }
  const token = env.CLOUDFLARE_API_TOKEN;
  if (!replayFile && !token) {
    throw new Error("CLOUDFLARE_API_TOKEN is not set (or pass --replay <file>)");
  }
  const opts = { withBots: flag("--with-bot-fight-mode"), withAccess: flag("--with-access"), dmarcPolicy };
  const replay = replayFile ? JSON.parse(readFileSync(replayFile, "utf8")) : null;
  const cf = apiClient({ token, replay });
  const state = await readState(cf, { accountId: env.CLOUDFLARE_ACCOUNT_ID, ...opts });
  const result = await plan(state, opts);
  const out = t => log(show(t, state.zone.id, state.account));
  out(`Zone ${state.zone.name} (${state.zone.status}, ${state.zone.plan?.name ?? "plan unknown"})`);
  out(result.steps.length ? `${apply ? "Changing" : "Would change"} ${result.steps.length}:` : "Nothing to change.");
  for (const s of result.steps) {
    out(`  [${s.area}] ${s.title}\n      ${s.method} ${s.path}${s.body ? ` ${JSON.stringify(s.body)}` : ""}`);
  }
  for (const s of result.skipped) {
    out(`  skipped: ${s}`);
  }
  if (result.owner.length) {
    out("For the owner:");
    for (const o of result.owner) {
      out(`  - ${o}`);
    }
  }
  if (!apply) {
    return 0;
  }
  for (const s of result.steps) {
    const r = await cf(s.method, s.path, s.body);
    if (!r.ok) {
      out(`FAILED [${s.area}] ${s.title}: HTTP ${r.status} ${JSON.stringify(r.errors)}`);
      return 1;
    }
    out(`done [${s.area}] ${s.title}`);
  }
  return 0;
}

if (process.argv[1] && fileURLToPath(import.meta.url) == process.argv[1]) {
  main().then(
    code => process.exit(code),
    err => {
      console.error(`zone-baseline: ${err.message}`);
      process.exit(1);
    },
  );
}
