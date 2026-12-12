/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/. */

// The connection dialog. A WireGuard file is read here, checked, and handed to
// SadimVPN, which encrypts it with the OS key store; it never goes to prefs or
// to sadim-vpn.json. Opened with window.arguments[0] = {kind, id}.

const { SadimVPN, summarizeWireGuard } = ChromeUtils.importESModule(
  "moz-src:///browser/components/sadimvpn/SadimVPN.sys.mjs"
);
const { checkProxy, parseProxyURL } = ChromeUtils.importESModule(
  "moz-src:///browser/components/sadimvpn/SadimVPNConfig.sys.mjs"
);

const MAX_FILE_BYTES = 64 * 1024;
const $ = id => document.getElementById(id);

const params = window.arguments?.[0] || {};
const existing = params.id
  ? SadimVPN.connections.find(c => c.id == params.id) || null
  : null;
const isWireGuard = (existing?.kind || params.kind) == "wireguard";

// The chosen WireGuard file's text, in memory only until Save.
let fileText = null;
let fileDetails = null;

function setTitle() {
  let id = existing
    ? "sadim-vpn-dialog-edit"
    : isWireGuard
      ? "sadim-vpn-dialog-add-wireguard"
      : "sadim-vpn-dialog-add-proxy";
  document.l10n.setAttributes(document.documentElement, id);
}

async function showProblems(bar, ids) {
  if (!ids.length) {
    bar.hidden = true;
    bar.removeAttribute("message");
    return;
  }
  let texts = await document.l10n.formatValues(ids.map(id => ({ id })));
  bar.setAttribute("message", texts.join(" "));
  bar.hidden = false;
}

function describeFile(details) {
  let server = details.host.includes(":")
    ? `[${details.host}]:${details.port}`
    : `${details.host}:${details.port}`;
  document.l10n.setAttributes($("file-summary"), "sadim-vpn-dialog-file-summary", {
    server,
    address: details.addresses.join(", "),
    dns: details.dns.join(", "),
  });
}

async function chooseFile() {
  let picker = Cc["@mozilla.org/filepicker;1"].createInstance(Ci.nsIFilePicker);
  let [title, filter] = await document.l10n.formatValues([
    { id: "sadim-vpn-dialog-file-picker-title" },
    { id: "sadim-vpn-dialog-file-filter" },
  ]);
  picker.init(window.browsingContext, title, Ci.nsIFilePicker.modeOpen);
  picker.appendFilter(filter, "*.conf");
  picker.appendFilters(Ci.nsIFilePicker.filterAll);
  let result = await new Promise(resolve => picker.open(resolve));
  if (result != Ci.nsIFilePicker.returnOK || !picker.file) {
    return;
  }
  let summary;
  if (picker.file.fileSize > MAX_FILE_BYTES) {
    summary = { ok: false, errors: ["unreadable"], warnings: [] };
  } else {
    try {
      let text = await IOUtils.readUTF8(picker.file.path);
      summary = summarizeWireGuard(text);
      fileText = summary.ok ? text : null;
    } catch {
      summary = { ok: false, errors: ["unreadable"], warnings: [] };
    }
  }
  fileDetails = summary.ok ? summary.details : null;
  if (!$("name").value) {
    $("name").value = picker.file.leafName.replace(/\.conf$/i, "");
  }
  if (summary.ok) {
    describeFile(summary.details);
  } else {
    fileText = null;
    document.l10n.setAttributes($("file-summary"), "sadim-vpn-dialog-file-none");
  }
  await showProblems(
    $("problems"),
    summary.errors.map(code => `sadim-vpn-wg-error-${code}`)
  );
  await showProblems(
    $("warnings"),
    summary.warnings.map(code => `sadim-vpn-wg-warning-${code}`)
  );
}

function updateKindNote() {
  $("http-note").hidden = !["http", "https"].includes($("kind").value);
}

/** A pasted proxy address (socks5://user:pass@host:1080) fills the fields. */
function onHostInput() {
  let value = $("host").value.trim();
  if (!value.includes("://")) {
    return;
  }
  let parsed = parseProxyURL(value);
  if (!parsed.ok) {
    return;
  }
  let p = parsed.proxy;
  $("kind").value = p.kind;
  $("host").value = p.host;
  $("port").value = String(p.port);
  $("username").value = p.username;
  $("password").value = p.password;
  updateKindNote();
}

async function save() {
  let name = $("name").value.trim();
  let errors = [];
  if (!name || name.length > 64) {
    errors.push("sadim-vpn-proxy-error-name");
  }
  let connection;
  let secret;
  if (isWireGuard) {
    if (!fileDetails && !existing) {
      errors.push("sadim-vpn-dialog-file-none");
    }
    let details = fileDetails || existing;
    connection = {
      id: existing?.id,
      name,
      kind: "wireguard",
      host: details?.host,
      port: details?.port,
    };
    // Undefined keeps the saved file when no new one was chosen.
    secret = fileText ?? undefined;
  } else {
    let typedPassword = $("password").value;
    let username = $("username").value.trim();
    let keepPassword =
      !typedPassword && existing?.hasSecret && username == existing.username;
    let checked = checkProxy({
      kind: $("kind").value,
      host: $("host").value,
      port: $("port").value,
      username,
      password: keepPassword ? "" : typedPassword,
    });
    errors.push(...checked.errors.map(code => `sadim-vpn-proxy-error-${code}`));
    if (checked.ok) {
      let { kind, host, port } = checked.proxy;
      connection = { id: existing?.id, name, kind, host, port, username };
      secret = keepPassword ? undefined : checked.proxy.password;
    }
  }
  await showProblems($("problems"), errors);
  if (errors.length) {
    return;
  }
  try {
    await SadimVPN.addOrUpdate(connection, secret);
  } catch (e) {
    console.error("Sadim VPN: saving failed", e);
    await showProblems($("problems"), ["sadim-vpn-save-error"]);
    return;
  }
  window.close();
}

function init() {
  setTitle();
  $("name").value = existing?.name || "";
  $("wireguard").hidden = !isWireGuard;
  $("proxy").hidden = isWireGuard;
  if (isWireGuard) {
    document.l10n.setAttributes(
      $("file-summary"),
      existing ? "sadim-vpn-dialog-file-kept" : "sadim-vpn-dialog-file-none"
    );
    $("file-button").addEventListener("click", chooseFile);
  } else {
    $("kind").value = existing?.kind || "socks5";
    $("host").value = existing?.host || "";
    $("port").value = existing?.port ? String(existing.port) : "";
    $("username").value = existing?.username || "";
    if (existing?.hasSecret) {
      document.l10n.setAttributes($("password"), "sadim-vpn-dialog-password-kept");
    }
    $("kind").addEventListener("change", updateKindNote);
    $("host").addEventListener("input", onHostInput);
    updateKindNote();
  }
  // Settings' subdialog sizes itself once, at load; messages and notes shown
  // later would be cut off with the buttons below them.
  new ResizeObserver(() => window.resizeDialog?.()).observe($("sadim-vpn-form"));
  document.addEventListener("dialogaccept", event => {
    event.preventDefault();
    save();
  });
}

window.addEventListener("DOMContentLoaded", init, { once: true });
