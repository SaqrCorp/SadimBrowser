/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/. */

// about:sadim-tor. A privileged page in the parent process: no web page can
// load it (AboutSadimTor.sys.mjs sets no URI_SAFE_FOR_UNTRUSTED_CONTENT) and
// it answers no message.
//
// In the Tor window it is the connection: tor's progress, a plain reason and
// the next step when the connection is blocked, the built-in bridges with one
// click, New identity, and the address the user asked for, held until tor is
// ready. In a normal window it is one Connect button, and the place an onion
// address lands (?onion=). Both edit the shared bridge choice and settings.

const { TorWindow } = ChromeUtils.importESModule(
  "resource:///modules/sadimtor/TorWindow.sys.mjs"
);
const { isOnionHost, parseBridgeLines } = ChromeUtils.importESModule(
  "resource:///modules/sadimtor/TorConfig.sys.mjs"
);

const ICONS = "chrome://browser/content/sadimtor/icons/";
const $ = id => document.getElementById(id);
const BRIDGE_NAMES = { obfs4: "obfs4", snowflake: "Snowflake", meek: "meek" };

// tor's bootstrap tags, grouped into the three steps a user can follow.
function stepOf(tag) {
  if (/^(conn|handshake)/.test(tag)) {
    return "sadim-tor-step-relay";
  }
  if (/^(onehop|requesting|loading|enough)/.test(tag)) {
    return "sadim-tor-step-directory";
  }
  if (/^(ap_|circuit)/.test(tag)) {
    return "sadim-tor-step-circuit";
  }
  return "sadim-tor-step-start";
}

// An address from ?url= (held until tor is ready) or ?onion= (an onion site
// opened in a normal window). http and https only.
function addressParam(name) {
  let url = URL.parse(new URLSearchParams(location.search).get(name) ?? "");
  return url && ["http:", "https:"].includes(url.protocol) ? url : null;
}

function show(id, visible) {
  $(id).hidden = !visible;
}

function l10n(el, id, args) {
  document.l10n.setAttributes(el, id, args);
}

/**
 * Draw the connection card for a status from TorProcess (the Tor window) or
 * from the control port (a normal window, which only learns the progress).
 */
function showStatus(s, { torInstance }) {
  let card = $("connection");
  let state = s.state;
  let blocked = state == "blocked";
  card.dataset.state = state;
  let title = $("state-title");
  let detail = $("state-detail");
  let bridgeName = BRIDGE_NAMES[s.bridge];

  switch (state) {
    case "starting":
      l10n(title, "sadim-tor-state-starting");
      l10n(detail, "sadim-tor-detail-starting");
      break;
    case "connecting":
      if (s.trying && bridgeName) {
        l10n(title, "sadim-tor-state-trying", { bridge: bridgeName });
      } else {
        l10n(title, "sadim-tor-state-connecting");
      }
      l10n(detail, stepOf(s.tag), { progress: s.progress });
      break;
    case "connected":
      l10n(title, "sadim-tor-state-connected");
      if (s.found && bridgeName) {
        l10n(detail, "sadim-tor-detail-connected-found", { bridge: bridgeName });
      } else if (s.bridge == "custom") {
        l10n(detail, "sadim-tor-detail-connected-custom");
      } else if (bridgeName) {
        l10n(detail, "sadim-tor-detail-connected-bridge", { bridge: bridgeName });
      } else {
        l10n(detail, "sadim-tor-detail-connected");
      }
      break;
    case "blocked": {
      let problem = s.problem;
      if (problem == "clock") {
        l10n(title, "sadim-tor-state-clock");
        l10n(detail, "sadim-tor-detail-clock");
      } else if (problem == "bridges") {
        l10n(title, "sadim-tor-state-bridges-failed");
        l10n(detail, "sadim-tor-detail-bridges-failed");
      } else if (problem == "transport") {
        l10n(title, "sadim-tor-state-bridge-failed");
        l10n(detail, "sadim-tor-detail-transport");
      } else if (s.bridge) {
        l10n(title, "sadim-tor-state-bridge-failed");
        l10n(detail, "sadim-tor-detail-bridge-failed");
      } else {
        l10n(title, "sadim-tor-state-blocked");
        l10n(detail, "sadim-tor-detail-blocked");
      }
      break;
    }
    case "error":
      l10n(title, "sadim-tor-state-error");
      if (s.error == "status") {
        l10n(detail, "sadim-tor-detail-status-unavailable");
      } else {
        l10n(detail, "sadim-tor-detail-error", { error: s.error ?? "" });
      }
      break;
    default:
      l10n(title, torInstance ? "sadim-tor-state-stopped" : "sadim-tor-state-ready");
      l10n(detail, torInstance ? "sadim-tor-detail-stopped" : "sadim-tor-detail-ready");
  }

  let pending = addressParam("url");
  if (torInstance && pending && ["starting", "connecting"].includes(state)) {
    l10n(detail, "sadim-tor-waiting-for", { host: pending.host });
  }

  $("state-icon").src =
    ICONS +
    (state == "connected"
      ? "connected.svg"
      : blocked || state == "error"
        ? "error.svg"
        : s.trying
          ? "bridge.svg"
          : "tor-window.svg");

  let busy = state == "starting" || state == "connecting";
  show("progress", busy);
  $("progress").setAttribute("aria-valuenow", String(s.progress ?? 0));
  $("progress-fill").style.inlineSize = `${busy ? (s.progress ?? 0) : 0}%`;

  let canBridge = torInstance && blocked && !["clock", "bridges"].includes(s.problem) && !s.trying;
  show("connect", !torInstance && ["stopped", "error"].includes(state));
  show("try-bridges", canBridge);
  show("retry", torInstance && (blocked || state == "error"));
  show("new-identity", torInstance && state == "connected");
  show("open-advanced", torInstance && (blocked || state == "error"));
  show("auto-bridges", torInstance && blocked && !s.bridge);
  if (state != "connected") {
    show("identity-confirm", false);
  }
}

async function initTorInstance() {
  const { TorProcess } = ChromeUtils.importESModule(
    "resource:///modules/sadimtor/TorProcess.sys.mjs"
  );
  let continued = false;
  let update = () => {
    showStatus(TorProcess.status, { torInstance: true });
    let pending = addressParam("url");
    if (TorProcess.status.state == "connected" && pending && !continued) {
      continued = true;
      // The held address loads as the page's own, not as Sadim: a principal
      // with no rights beyond the private window's (docs/SECURITY.md M13).
      let browser = window.browsingContext.embedderElement;
      browser?.loadURI(Services.io.newURI(pending.href), {
        triggeringPrincipal: Services.scriptSecurityManager.createNullPrincipal(
          browser.browsingContext.originAttributes
        ),
      });
    }
  };
  let observer = () => update();
  Services.obs.addObserver(observer, "sadim-tor-status");
  window.addEventListener("unload", () =>
    Services.obs.removeObserver(observer, "sadim-tor-status")
  );
  $("retry").addEventListener("click", () =>
    TorProcess.restart().catch(e => console.error("Sadim Tor:", e))
  );
  $("try-bridges").addEventListener("click", () =>
    TorProcess.tryBridges().catch(e => console.error("Sadim Tor:", e))
  );
  $("new-identity").addEventListener("click", () => {
    show("identity-confirm", true);
    $("identity-go").focus();
  });
  $("identity-cancel").addEventListener("click", () => {
    show("identity-confirm", false);
    $("new-identity").focus();
  });
  $("identity-go").addEventListener("click", () =>
    TorProcess.newIdentity().catch(e => console.error("Sadim Tor:", e))
  );
  $("open-advanced").addEventListener("click", () => {
    let card = $("advanced");
    card.expanded = true;
    card.setAttribute("expanded", "");
    card.scrollIntoView({ block: "start" });
  });
  let auto = $("auto-bridges");
  auto.checked = (await TorWindow.readSettings()).autoBridges;
  auto.addEventListener("change", async () => {
    try {
      await TorWindow.saveSettings({ autoBridges: auto.checked });
      if (auto.checked && TorProcess.status.state == "blocked") {
        TorProcess.tryBridges().catch(e => console.error("Sadim Tor:", e));
      }
    } catch (e) {
      console.error("Sadim Tor:", e);
    }
  });
  update();
}

async function initMainInstance() {
  l10n($("intro"), "sadim-tor-main-intro");
  let open = url => TorWindow.open(url).catch(e => console.error("Sadim Tor:", e));
  $("connect").addEventListener("click", () => open());

  let onion = addressParam("onion");
  if (onion && isOnionHost(onion.hostname)) {
    show("onion", true);
    for (let id of ["connection", "language", "security", "advanced", "promises"]) {
      show(id, false);
    }
    $("onion-host").textContent = onion.hostname;
    $("onion-open").addEventListener("click", () => open(onion.href));
    document.l10n.setAttributes(document.querySelector("title"), "sadim-tor-onion-page-heading");
    return;
  }

  // One request at a time (S-T2): a control-port answer that has not come back
  // by the next tick is still the answer to wait for, and a rejected request is
  // one log line instead of an unhandled rejection (S-A1).
  let polling = false;
  let poll = async () => {
    if (polling) {
      return;
    }
    polling = true;
    try {
      let s = await TorWindow.status();
      let display = s.error
        ? { state: "error", error: "status" }
        : s.running
          ? {
              state: s.progress >= 100 ? "connected" : "connecting",
              progress: s.progress,
              tag: s.tag,
            }
          : { state: "stopped" };
      showStatus(display, { torInstance: false });
    } catch (e) {
      console.error("Sadim Tor:", e);
    } finally {
      polling = false;
    }
  };
  // Ask only while the tab is on screen; a hidden tab stays quiet until shown again.
  let timer = 0;
  let watch = () => {
    if (document.hidden) {
      clearInterval(timer);
      timer = 0;
      return;
    }
    if (timer) {
      return;
    }
    poll();
    timer = setInterval(poll, 2000);
  };
  document.addEventListener("visibilitychange", watch);
  window.addEventListener("unload", () => {
    clearInterval(timer);
    document.removeEventListener("visibilitychange", watch);
  });
  watch();
}

async function initSettings(torInstance) {
  let settings = await TorWindow.readSettings();

  let level = $("security-level");
  level.value = settings.securityLevel;
  let note = $("security-note");
  let noteFor = () =>
    l10n(note, torInstance ? "sadim-tor-security-note" : "sadim-tor-security-note-main");
  level.addEventListener("change", async () => {
    try {
      settings = await TorWindow.saveSettings({ securityLevel: level.value });
      noteFor();
    } catch (e) {
      console.error("Sadim Tor:", e);
    }
  });

  // English, or the interface language: only asked when they differ.
  let english = Services.locale.appLocaleAsBCP47.startsWith("en");
  let pageLanguage = $("page-language");
  if (!english) {
    show("page-language", !!settings.englishPages);
    pageLanguage.value = settings.englishPages || "yes";
    pageLanguage.addEventListener("change", async () => {
      try {
        settings = await TorWindow.saveSettings({ englishPages: pageLanguage.value });
      } catch (e) {
        console.error("Sadim Tor:", e);
      }
    });
    // The question belongs to the Tor window, where it takes effect; a
    // normal window only shows the answer once there is one.
    if (!settings.englishPages && torInstance) {
      show("language", true);
      let answer = async value => {
        try {
          settings = await TorWindow.saveSettings({ englishPages: value });
          pageLanguage.value = value;
          show("language", false);
          show("page-language", true);
          pageLanguage.focus();
        } catch (e) {
          console.error("Sadim Tor:", e);
        }
      };
      $("language-english").addEventListener("click", () => answer("yes"));
      $("language-own").addEventListener("click", () => answer("no"));
    }
  }
}

async function initBridges() {
  let group = $("bridge-type");
  let custom = $("custom");
  let saved = await TorWindow.readBridges();
  group.value = saved.type;
  custom.value = saved.custom;
  // A chosen bridge shows the section open, so the choice is in view.
  if (saved.type != "none") {
    $("advanced").expanded = true;
  }
  $("save").addEventListener("click", async () => {
    let choice = { type: group.value, custom: custom.value };
    let result = $("bridges-result");
    let { invalid } = parseBridgeLines(choice.custom);
    try {
      await TorWindow.saveBridges(choice);
      if (choice.type == "custom" && invalid.length) {
        l10n(result, "sadim-tor-bridges-invalid", { count: invalid.length });
      } else {
        l10n(result, TorWindow.isTorInstance ? "sadim-tor-bridges-saved" : "sadim-tor-bridges-saved-main");
      }
      custom.value = (await TorWindow.readBridges()).custom;
    } catch (e) {
      console.error(e);
      l10n(result, "sadim-tor-error-detail", { error: String(e.message ?? e) });
    }
  });
}

const logError = e => console.error("Sadim Tor:", e);
(TorWindow.isTorInstance ? initTorInstance() : initMainInstance()).catch(logError);
initSettings(TorWindow.isTorInstance).catch(logError);
initBridges().catch(logError);
