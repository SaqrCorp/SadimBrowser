/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/. */

// about:sadim-tor. A privileged page in the parent process: no web page can
// load it (AboutSadimTor.sys.mjs sets no URI_SAFE_FOR_UNTRUSTED_CONTENT) and
// it answers no message. In the Tor window it shows tor's progress and holds
// the address the user asked for until tor is ready; in a normal window it
// opens a Tor window. Both edit the shared bridge choice.

const { TorWindow } = ChromeUtils.importESModule(
  "resource:///modules/sadimtor/TorWindow.sys.mjs"
);
const { parseBridgeLines } = ChromeUtils.importESModule(
  "resource:///modules/sadimtor/TorConfig.sys.mjs"
);

const ICONS = "chrome://browser/content/sadimtor/icons/";
const $ = id => document.getElementById(id);

// An http(s) address the Tor window was opened with, loaded once tor is ready.
function pendingURL() {
  let url = URL.parse(new URLSearchParams(location.search).get("url") ?? "");
  return url && ["http:", "https:"].includes(url.protocol) ? url : null;
}

function showStatus({ state, progress = 0, warning, error }) {
  $("status").hidden = false;
  $("status").dataset.state = state;
  let l10n = {
    starting: ["sadim-tor-status-starting"],
    connecting: ["sadim-tor-status-connecting", { progress }],
    connected: ["sadim-tor-status-connected"],
    error: ["sadim-tor-status-error"],
    stopped: ["sadim-tor-status-stopped"],
  }[state] ?? ["sadim-tor-status-stopped"];
  document.l10n.setAttributes($("status-text"), ...l10n);
  $("status-icon").src =
    ICONS +
    (state == "error" ? "error.svg" : state == "connected" ? "connected.svg" : "tor-window.svg");
  let shown = state == "connected" ? 100 : state == "error" || state == "stopped" ? 0 : progress;
  $("progress").hidden = state == "error" || state == "stopped";
  $("progress").setAttribute("aria-valuenow", String(shown));
  $("progress-fill").style.inlineSize = `${shown}%`;

  let detail = $("status-detail");
  let pending = pendingURL();
  if (state == "error" && error) {
    document.l10n.setAttributes(detail, "sadim-tor-error-detail", { error });
  } else if (warning) {
    document.l10n.setAttributes(detail, "sadim-tor-warning", { warning });
  } else if (state == "connected") {
    document.l10n.setAttributes(detail, "sadim-tor-ready");
  } else if (pending) {
    document.l10n.setAttributes(detail, "sadim-tor-waiting-for", { host: pending.host });
  } else {
    detail.removeAttribute("data-l10n-id");
    detail.textContent = "";
  }
  $("retry").hidden = state != "error";
}

async function initTorInstance() {
  const { TorProcess } = ChromeUtils.importESModule(
    "resource:///modules/sadimtor/TorProcess.sys.mjs"
  );
  let continued = false;
  let update = () => {
    showStatus(TorProcess.status);
    let pending = pendingURL();
    if (TorProcess.status.state == "connected" && pending && !continued) {
      continued = true;
      let browser = window.browsingContext.embedderElement;
      browser?.loadURI(Services.io.newURI(pending.href), {
        triggeringPrincipal: Services.scriptSecurityManager.getSystemPrincipal(),
      });
    }
  };
  let observer = () => update();
  Services.obs.addObserver(observer, "sadim-tor-status");
  window.addEventListener("unload", () =>
    Services.obs.removeObserver(observer, "sadim-tor-status")
  );
  $("retry").addEventListener("click", () => TorProcess.restart());
  update();
}

async function initMainInstance() {
  document.l10n.setAttributes($("intro"), "sadim-tor-main-intro");
  $("open-section").hidden = false;
  $("open").addEventListener("click", () =>
    TorWindow.open().catch(e => console.error(e))
  );
  let poll = async () => {
    let s = await TorWindow.status();
    if (s.running) {
      showStatus({
        state: s.progress >= 100 ? "connected" : "connecting",
        progress: s.progress,
        warning: s.warning,
      });
    } else {
      $("status").hidden = true;
    }
  };
  poll();
  let timer = setInterval(poll, 2000);
  window.addEventListener("unload", () => clearInterval(timer));
}

async function initBridges() {
  let group = $("bridge-type");
  let custom = $("custom");
  let saved = await TorWindow.readBridges();
  group.value = saved.type;
  custom.value = saved.custom;
  $("save").addEventListener("click", async () => {
    let choice = { type: group.value, custom: custom.value };
    let result = $("bridges-result");
    let { invalid } = parseBridgeLines(choice.custom);
    try {
      await TorWindow.saveBridges(choice);
      if (choice.type == "custom" && invalid.length) {
        document.l10n.setAttributes(result, "sadim-tor-bridges-invalid", {
          count: invalid.length,
        });
      } else {
        document.l10n.setAttributes(result, "sadim-tor-bridges-saved");
      }
      custom.value = (await TorWindow.readBridges()).custom;
    } catch (e) {
      console.error(e);
      document.l10n.setAttributes(result, "sadim-tor-error-detail", {
        error: String(e.message ?? e),
      });
    }
  });
}

if (TorWindow.isTorInstance) {
  initTorInstance();
} else {
  initMainInstance();
}
initBridges();
