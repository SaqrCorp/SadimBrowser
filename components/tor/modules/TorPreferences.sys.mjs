/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/. */

// The "Private window with Tor" group in Settings, Privacy and security.
// patches/0062 lists the group id "sadimTor" in the privacy pane; this module
// registers the group when the pane loads, as the new tab registers its
// Home groups. Only for the redesigned Settings, which Sadim uses.

import { TorWindow } from "resource:///modules/sadimtor/TorWindow.sys.mjs";
import { TorPaths } from "resource:///modules/sadimtor/TorPaths.sys.mjs";
import {
  BRIDGE_TYPES,
  SECURITY_LEVELS,
} from "resource:///modules/sadimtor/TorConfig.sys.mjs";

const ICON = "chrome://browser/content/sadimtor/icons/tor-window.svg";
const ONION_PREF = "sadim.tor.onionLocation.enabled";

export const TorPreferences = {
  /** @param {Window} window the about:preferences window */
  register(window) {
    if (!Services.prefs.getBoolPref("browser.settings-redesign.enabled", false)) {
      return;
    }
    let { SettingGroupManager, Preferences, MozXULElement } = window;
    try {
      SettingGroupManager.get("sadimTor");
      return;
    } catch (e) {}

    MozXULElement.insertFTLIfNeeded("browser/sadimTor.ftl");
    SettingGroupManager.registerGroup("sadimTor", GROUP);

    let bundled = false;
    let status = { running: false, progress: 0 };
    let bridges = { type: "none", custom: "" };
    let settings = { securityLevel: "standard", autoBridges: false };
    let draft = "";
    let emitters = new Set();
    let emitAll = () => emitters.forEach(emit => emit());
    let load = async () => {
      [bundled, status, bridges, settings] = await Promise.all([
        TorPaths.bundled(),
        TorWindow.status(),
        TorWindow.readBridges(),
        TorWindow.readSettings(),
      ]);
      draft = bridges.custom;
      emitAll();
    };
    let watch = emit => {
      emitters.add(emit);
      return () => emitters.delete(emit);
    };

    Preferences.add({ id: ONION_PREF, type: "bool" });

    Preferences.addSetting({
      id: "sadimTorMissing",
      setup: watch,
      visible: () => !bundled,
    });

    Preferences.addSetting({
      id: "sadimTorStatus",
      setup(emit) {
        // Polls only in a build with tor. load() can set `bundled` after
        // setup has run, so its emitAll() starts the poll then.
        let timer = null;
        // One request at a time (S-T2): the control port is asked again only
        // after the last answer, and a rejected request is one log line rather
        // than an unhandled rejection (S-A1).
        let asking = false;
        let poll = () => {
          if (bundled && !timer) {
            timer = window.setInterval(async () => {
              if (window.document.hidden) {
                return;
              }
              if (asking) {
                return;
              }
              asking = true;
              try {
                status = await TorWindow.status();
                emit();
              } catch (e) {
                console.error("Sadim Tor:", e);
              } finally {
                asking = false;
              }
            }, 3000);
          }
        };
        let off = watch(() => {
          poll();
          emit();
        });
        poll();
        return () => {
          off();
          window.clearInterval(timer);
        };
      },
      visible: () => bundled,
      getControlConfig(config) {
        let l10nId = "sadim-tor-settings-status-off";
        let type = "info";
        if (status.error) {
          l10nId = "sadim-tor-settings-status-unavailable";
          type = "warning";
        } else if (status.running && status.progress >= 100) {
          l10nId = "sadim-tor-settings-status-connected";
          type = "success";
        } else if (status.running) {
          l10nId = "sadim-tor-settings-status-connecting";
        }
        return {
          ...config,
          l10nId,
          l10nArgs: { progress: status.progress },
          controlAttrs: { ...config.controlAttrs, type },
        };
      },
    });

    Preferences.addSetting({
      id: "sadimTorOpen",
      setup: watch,
      visible: () => bundled,
      onUserClick: () => TorWindow.open().catch(e => console.error(e)),
    });

    let save = async () => {
      await TorWindow.saveBridges({ type: bridges.type, custom: draft });
      bridges = await TorWindow.readBridges();
      draft = bridges.custom;
      emitAll();
    };

    Preferences.addSetting({
      id: "sadimTorBridges",
      setup: watch,
      visible: () => bundled,
      get: () => bridges.type,
      set: value => {
        if (BRIDGE_TYPES.includes(value)) {
          bridges.type = value;
          // A built-in choice applies at once; custom lines wait for Save.
          if (value != "custom" || draft.trim()) {
            save().catch(e => console.error(e));
          }
        }
        return value;
      },
    });

    Preferences.addSetting({
      id: "sadimTorCustomLines",
      setup: watch,
      get: () => draft,
      set: value => {
        draft = String(value ?? "");
        return draft;
      },
    });

    Preferences.addSetting({
      id: "sadimTorCustomSave",
      setup: watch,
      onUserClick: () => save().catch(e => console.error(e)),
    });

    // Settings is in the main instance: a Tor window that is open keeps
    // its level, and the next one starts with the new one.
    Preferences.addSetting({
      id: "sadimTorSecurity",
      setup: watch,
      visible: () => bundled,
      get: () => settings.securityLevel,
      set: value => {
        if (SECURITY_LEVELS.includes(value)) {
          settings.securityLevel = value;
          TorWindow.saveSettings({ securityLevel: value }).catch(e => console.error(e));
        }
        return value;
      },
    });

    Preferences.addSetting({
      id: "sadimTorAutoBridges",
      setup: watch,
      visible: () => bundled,
      get: () => settings.autoBridges,
      set: value => {
        settings.autoBridges = !!value;
        TorWindow.saveSettings({ autoBridges: !!value }).catch(e => console.error(e));
        return !!value;
      },
    });

    Preferences.addSetting({
      id: "sadimTorOnionLocation",
      pref: ONION_PREF,
    });

    load().catch(e => console.error(e));
  },
};

const GROUP = {
  l10nId: "sadim-tor-settings-group",
  headingLevel: 2,
  iconSrc: ICON,
  items: [
    {
      id: "sadimTorMissing",
      control: "moz-message-bar",
      l10nId: "sadim-tor-settings-missing",
      controlAttrs: { type: "warning" },
    },
    {
      id: "sadimTorStatus",
      control: "moz-message-bar",
      controlAttrs: { role: "status" },
    },
    {
      id: "sadimTorOpen",
      control: "moz-box-button",
      l10nId: "sadim-tor-settings-open",
      iconSrc: ICON,
    },
    {
      id: "sadimTorSecurity",
      control: "moz-radio-group",
      l10nId: "sadim-tor-settings-security",
      options: [
        { value: "standard", l10nId: "sadim-tor-settings-security-standard" },
        { value: "safer", l10nId: "sadim-tor-settings-security-safer" },
        { value: "safest", l10nId: "sadim-tor-settings-security-safest" },
      ],
    },
    {
      id: "sadimTorBridges",
      control: "moz-radio-group",
      l10nId: "sadim-tor-settings-bridges",
      options: [
        {
          value: "none",
          l10nId: "sadim-tor-settings-bridges-none",
          items: [
            {
              id: "sadimTorAutoBridges",
              l10nId: "sadim-tor-settings-auto-bridges",
            },
          ],
        },
        { value: "obfs4", l10nId: "sadim-tor-settings-bridges-obfs4" },
        { value: "snowflake", l10nId: "sadim-tor-settings-bridges-snowflake" },
        { value: "meek", l10nId: "sadim-tor-settings-bridges-meek" },
        {
          value: "custom",
          l10nId: "sadim-tor-settings-bridges-custom",
          items: [
            {
              id: "sadimTorCustomLines",
              control: "moz-textarea",
              l10nId: "sadim-tor-settings-custom-lines",
              controlAttrs: { rows: "4", spellcheck: "false" },
            },
            {
              id: "sadimTorCustomSave",
              control: "moz-button",
              l10nId: "sadim-tor-settings-custom-save",
            },
          ],
        },
      ],
    },
    {
      id: "sadimTorOnionLocation",
      l10nId: "sadim-tor-settings-onion-location",
    },
  ],
};
