/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this file,
 * You can obtain one at http://mozilla.org/MPL/2.0/. */

// Settings, VPN section (about:preferences#sadimVpn, registered by
// patches/0072): the user's connections, where each is used, and the exit
// check. Built from Firefox's setting groups, like the Containers section
// (browser/components/preferences/config/containers.mjs).

import { Preferences } from "chrome://global/content/preferences/Preferences.mjs";
import { SettingGroupManager } from "chrome://browser/content/preferences/config/SettingGroupManager.mjs";

const lazy = {};
ChromeUtils.defineESModuleGetters(lazy, {
  CHANGED_TOPIC: "moz-src:///browser/components/sadimvpn/SadimVPN.sys.mjs",
  ContextualIdentityService:
    "resource://gre/modules/ContextualIdentityService.sys.mjs",
  INHERIT: "moz-src:///browser/components/sadimvpn/SadimVPNConfig.sys.mjs",
  OFF: "moz-src:///browser/components/sadimvpn/SadimVPNConfig.sys.mjs",
  SadimVPN: "moz-src:///browser/components/sadimvpn/SadimVPN.sys.mjs",
});

const PICK_TOPIC = "sadim-vpn-settings-container-picked";
const ICONS = "chrome://browser/skin/sadimvpn/";

Preferences.addAll([{ id: "sadim.vpn.exitCheck", type: "bool" }]);

function openDialog(params) {
  window.gSubDialog.open(
    "chrome://browser/content/sadimvpn/connection-dialog.xhtml",
    undefined,
    params
  );
}

async function removeConnection(id) {
  let connection = lazy.SadimVPN.connections.find(c => c.id == id);
  if (!connection) {
    return;
  }
  let [title, message, ok, cancel] = await document.l10n.formatValues([
    { id: "sadim-vpn-remove-title", args: { name: connection.name } },
    { id: "sadim-vpn-remove-message" },
    { id: "sadim-vpn-remove-ok" },
    { id: "sadim-vpn-remove-cancel" },
  ]);
  let flags =
    Ci.nsIPrompt.BUTTON_TITLE_IS_STRING * Ci.nsIPrompt.BUTTON_POS_0 +
    Ci.nsIPrompt.BUTTON_TITLE_IS_STRING * Ci.nsIPrompt.BUTTON_POS_1 +
    Ci.nsIPrompt.BUTTON_POS_1_DEFAULT;
  let choice = Services.prompt.confirmEx(
    window,
    title,
    message,
    flags,
    ok,
    cancel,
    null,
    null,
    {}
  );
  if (choice == 0) {
    await lazy.SadimVPN.remove(id);
  }
}

/**
 * Refreshes a setting whenever one of the topics fires; returns the teardown.
 * Each setting class extends Preferences.AsyncSetting directly, because
 * Setting.mjs treats only direct subclasses as async settings.
 */
function watch(setting, topics = [lazy.CHANGED_TOPIC]) {
  for (let topic of topics) {
    Services.obs.addObserver(setting.emitChange, topic);
  }
  return () => {
    for (let topic of topics) {
      Services.obs.removeObserver(setting.emitChange, topic);
    }
  };
}

function connectionOptions(withInherit) {
  let options = [];
  if (withInherit) {
    options.push({ value: lazy.INHERIT, l10nId: "sadim-vpn-rule-inherit" });
  }
  options.push({ value: lazy.OFF, l10nId: "sadim-vpn-rule-off" });
  for (let c of lazy.SadimVPN.connections) {
    options.push({ value: c.id, controlAttrs: { label: c.name } });
  }
  return options;
}

Preferences.addSetting({
  id: "sadim-vpn-add-wireguard",
  onUserClick() {
    openDialog({ kind: "wireguard" });
  },
});

Preferences.addSetting({
  id: "sadim-vpn-add-proxy",
  onUserClick() {
    openDialog({ kind: "socks5" });
  },
});

Preferences.addSetting(
  class extends Preferences.AsyncSetting {
    static id = "sadim-vpn-list";

    setup() {
      return watch(this);
    }

    async getControlConfig() {
      await lazy.SadimVPN.ready;
      let connections = lazy.SadimVPN.connections;
      if (!connections.length) {
        return {
          options: [
            {
              control: "moz-box-item",
              l10nId: "sadim-vpn-connections-empty",
            },
          ],
        };
      }
      return {
        options: connections.map(c => ({
          control: "moz-box-item",
          iconSrc: ICONS + (c.kind == "wireguard" ? "file-key.svg" : "server.svg"),
          l10nId: "sadim-vpn-connection-item",
          l10nArgs: {
            name: c.name,
            kind: c.kind,
            server: c.host.includes(":") ? `[${c.host}]:${c.port}` : `${c.host}:${c.port}`,
          },
          options: [
            {
              control: "moz-button",
              iconSrc: ICONS + "pencil.svg",
              l10nId: "sadim-vpn-edit-button",
              l10nArgs: { name: c.name },
              controlAttrs: { slot: "actions", action: "edit", value: c.id },
            },
            {
              control: "moz-button",
              iconSrc: ICONS + "trash.svg",
              l10nId: "sadim-vpn-remove-button",
              l10nArgs: { name: c.name },
              controlAttrs: { slot: "actions", action: "remove", value: c.id },
            },
          ],
        })),
      };
    }

    async onUserClick(e) {
      let button = e.target.closest("moz-button");
      let action = button?.getAttribute("action");
      let id = button?.getAttribute("value");
      if (action == "edit") {
        let c = lazy.SadimVPN.connections.find(x => x.id == id);
        openDialog({ kind: c?.kind, id });
      } else if (action == "remove") {
        await removeConnection(id);
      }
    }
  }
);

Preferences.addSetting(
  class extends Preferences.AsyncSetting {
    static id = "sadim-vpn-rule-profile";

    // moz-select keeps its old choice when its value and options change in
    // one update, so the first render already has both.
    defaultValue = lazy.SadimVPN.rules.profile;
    defaultGetControlConfig = { options: connectionOptions(false) };

    setup() {
      return watch(this);
    }

    async get() {
      await lazy.SadimVPN.ready;
      return lazy.SadimVPN.rules.profile;
    }

    async set(value) {
      await lazy.SadimVPN.setRule("profile", value);
    }

    async getControlConfig() {
      await lazy.SadimVPN.ready;
      return { options: connectionOptions(false) };
    }
  }
);

Preferences.addSetting(
  class extends Preferences.AsyncSetting {
    static id = "sadim-vpn-rule-private";

    // moz-select keeps its old choice when its value and options change in
    // one update, so the first render already has both.
    defaultValue = lazy.SadimVPN.rules.private;
    defaultGetControlConfig = { options: connectionOptions(true) };

    setup() {
      return watch(this);
    }

    async get() {
      await lazy.SadimVPN.ready;
      return lazy.SadimVPN.rules.private;
    }

    async set(value) {
      await lazy.SadimVPN.setRule("private", value);
    }

    async getControlConfig() {
      await lazy.SadimVPN.ready;
      return { options: connectionOptions(true) };
    }
  }
);

// Which container the next select edits. Kept for this Settings page only.
let pickedContainer = null;

function containers() {
  if (!Services.prefs.getBoolPref("privacy.userContext.enabled", false)) {
    return [];
  }
  return lazy.ContextualIdentityService.getPublicIdentities();
}

function currentContainer() {
  let list = containers();
  if (!list.some(c => c.userContextId == pickedContainer)) {
    pickedContainer = list[0]?.userContextId ?? null;
  }
  return pickedContainer;
}

function containerOptions() {
  return containers().map(c => ({
    value: String(c.userContextId),
    controlAttrs: {
      label: lazy.ContextualIdentityService.getUserContextLabel(c.userContextId),
    },
  }));
}

function containerRule() {
  let id = currentContainer();
  return (id && lazy.SadimVPN.rules.containers[id]) || lazy.INHERIT;
}

Preferences.addSetting(
  class extends Preferences.AsyncSetting {
    static id = "sadim-vpn-rule-container-pick";

    // moz-select keeps its old choice when its value and options change in
    // one update, so the first render already has both.
    defaultValue = String(currentContainer() ?? "");
    defaultGetControlConfig = { options: containerOptions() };

    setup() {
      return watch(this);
    }

    async get() {
      return String(currentContainer() ?? "");
    }

    async set(value) {
      pickedContainer = Number(value);
      Services.obs.notifyObservers(null, PICK_TOPIC);
    }

    async visible() {
      return containers().length > 0;
    }

    async getControlConfig() {
      return { options: containerOptions() };
    }
  }
);

Preferences.addSetting(
  class extends Preferences.AsyncSetting {
    static id = "sadim-vpn-rule-container";

    // moz-select keeps its old choice when its value and options change in
    // one update, so the first render already has both.
    defaultValue = containerRule();
    defaultGetControlConfig = { options: connectionOptions(true) };

    setup() {
      return watch(this, [lazy.CHANGED_TOPIC, PICK_TOPIC]);
    }

    async get() {
      await lazy.SadimVPN.ready;
      return containerRule();
    }

    async set(value) {
      let id = currentContainer();
      if (id) {
        await lazy.SadimVPN.setRule(id, value);
      }
    }

    async visible() {
      return containers().length > 0;
    }

    async getControlConfig() {
      await lazy.SadimVPN.ready;
      return { options: connectionOptions(true) };
    }
  }
);

Preferences.addSetting({ id: "sadim-vpn-kill-switch" });

Preferences.addSetting({
  id: "sadim-vpn-exit-check",
  pref: "sadim.vpn.exitCheck",
});

SettingGroupManager.registerGroups({
  sadimVpnConnections: {
    l10nId: "sadim-vpn-connections-group",
    headingLevel: 2,
    items: [
      {
        id: "sadim-vpn-list",
        control: "moz-box-group",
        controlAttrs: { type: "list" },
      },
      {
        id: "sadim-vpn-add-wireguard",
        control: "moz-button",
        l10nId: "sadim-vpn-add-wireguard-button",
        iconSrc: ICONS + "plus.svg",
      },
      {
        id: "sadim-vpn-add-proxy",
        control: "moz-button",
        l10nId: "sadim-vpn-add-proxy-button",
        iconSrc: ICONS + "plus.svg",
      },
    ],
  },
  sadimVpnRules: {
    l10nId: "sadim-vpn-rules-group",
    headingLevel: 2,
    items: [
      {
        id: "sadim-vpn-rule-profile",
        control: "moz-select",
        l10nId: "sadim-vpn-rule-profile",
      },
      {
        id: "sadim-vpn-rule-private",
        control: "moz-select",
        l10nId: "sadim-vpn-rule-private",
      },
      {
        id: "sadim-vpn-rule-container-pick",
        control: "moz-select",
        l10nId: "sadim-vpn-rule-container-pick",
      },
      {
        id: "sadim-vpn-rule-container",
        control: "moz-select",
        l10nId: "sadim-vpn-rule-container",
      },
    ],
  },
  sadimVpnProtection: {
    l10nId: "sadim-vpn-protection-group",
    headingLevel: 2,
    items: [
      {
        id: "sadim-vpn-kill-switch",
        control: "moz-box-item",
        l10nId: "sadim-vpn-kill-switch",
        iconSrc: ICONS + "shield-check.svg",
      },
      {
        id: "sadim-vpn-exit-check",
        l10nId: "sadim-vpn-exit-check",
      },
    ],
  },
});
