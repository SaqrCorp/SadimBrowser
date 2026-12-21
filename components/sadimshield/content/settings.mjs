/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/. */

/*
 * Settings, SShield (its own section since patches/0185): on or off, the level, the
 * dangerous-site warning (docs/SHIELD.md section 12), the look-alike warning,
 * fingerprinting protection (section 13), the lists' state with a "Check now" button, and the sites where SShield is off.
 * Registered as the setting group sadimShield by Firefox's privacy.mjs and
 * listed in the privacy section of preferences.js
 * (patches/0160-sadim-shield.patch). Strings in browser/sadim/shield.ftl,
 * added here so the page needs no other change.
 */

import { Preferences } from "chrome://global/content/preferences/Preferences.mjs";

const { SadimShield, SITE_PERMISSION, SITE_STATES } = ChromeUtils.importESModule(
  "moz-src:///browser/components/sadimshield/SadimShield.sys.mjs"
);

document.l10n.addResourceIds(["browser/sadim/shield.ftl"]);

Preferences.addAll([
  { id: "sadim.shield.enabled", type: "bool" },
  { id: "sadim.shield.level", type: "string" },
  { id: "sadim.shield.dangerous", type: "bool" },
  { id: "sadim.shield.lookalike", type: "bool" },
  { id: "sadim.shield.fingerprinting", type: "bool" },
]);

Preferences.addSetting({
  id: "sadimShieldEnabled",
  pref: "sadim.shield.enabled",
});

Preferences.addSetting({
  id: "sadimShieldLevel",
  pref: "sadim.shield.level",
  deps: ["sadimShieldEnabled"],
  disabled: ({ sadimShieldEnabled }) => !sadimShieldEnabled.value,
});

// On by default. Off, no page gets the dangerous-site warning; the other
// lists still block what they block.
Preferences.addSetting({
  id: "sadimShieldDangerous",
  pref: "sadim.shield.dangerous",
  deps: ["sadimShieldEnabled"],
  disabled: ({ sadimShieldEnabled }) => !sadimShieldEnabled.value,
});

// On by default. Off, a page that asks for a password or a card number on an
// address imitating a known brand gets no bar. The check is local.
Preferences.addSetting({
  id: "sadimShieldLookalike",
  pref: "sadim.shield.lookalike",
  deps: ["sadimShieldEnabled"],
  disabled: ({ sadimShieldEnabled }) => !sadimShieldEnabled.value,
});

// Off by default (owner, 2026-12-18). On, sites read made-up details about the
// device, never whether it is a phone or a computer, its language or its time
// zone (SadimShieldFingerprinting.sys.mjs). The site panel turns it off for one site.
Preferences.addSetting({
  id: "sadimShieldFingerprinting",
  pref: "sadim.shield.fingerprinting",
  deps: ["sadimShieldEnabled"],
  disabled: ({ sadimShieldEnabled }) => !sadimShieldEnabled.value,
});

// The box that holds the status line and the two buttons. A control with no
// setting is not drawn, so the box needs one too.
Preferences.addSetting({ id: "sadimShieldUpdates" });

// The status line reads the saved state, which is async; it shows the last
// value read and asks again when SShield reports a change.
let status = null;
let checking = false;

function refreshStatus(emitChange) {
  SadimShield.status()
    .then(value => {
      status = value;
      emitChange();
    })
    .catch(e => console.error("SShield: status unavailable", e));
}

/** The status line's string and arguments. */
export function statusL10n(s, busy) {
  if (busy) {
    return { l10nId: "sadim-shield-status-checking" };
  }
  if (!s) {
    return { l10nId: "sadim-shield-status-none" };
  }
  if (!s.enabled) {
    return { l10nId: "sadim-shield-status-off" };
  }
  if (!s.serial) {
    return {
      l10nId: s.lastError ? "sadim-shield-status-failed" : "sadim-shield-status-none",
    };
  }
  const args = {
    date: Date.parse(s.issued),
    lists: s.lists.length,
  };
  if (s.expired) {
    return { l10nId: "sadim-shield-status-expired", l10nArgs: args };
  }
  if (s.lastError) {
    return { l10nId: "sadim-shield-status-stale", l10nArgs: args };
  }
  return { l10nId: "sadim-shield-status-current", l10nArgs: args };
}

Preferences.addSetting({
  id: "sadimShieldStatus",
  deps: ["sadimShieldEnabled"],
  setup(emitChange) {
    const observer = { observe: () => refreshStatus(emitChange) };
    for (const topic of ["sadim-shield-installed", "sadim-shield-checked"]) {
      Services.obs.addObserver(observer, topic);
    }
    refreshStatus(emitChange);
    return () => {
      for (const topic of ["sadim-shield-installed", "sadim-shield-checked"]) {
        Services.obs.removeObserver(observer, topic);
      }
    };
  },
  getControlConfig(config) {
    return { ...config, ...statusL10n(status, checking) };
  },
});

Preferences.addSetting({
  id: "sadimShieldCheckNow",
  deps: ["sadimShieldEnabled", "sadimShieldStatus"],
  disabled: ({ sadimShieldEnabled }) => !sadimShieldEnabled.value || checking,
  onUserClick() {
    checking = true;
    // Redraws the status line ("Checking...") and this button.
    Services.obs.notifyObservers(null, "sadim-shield-checked");
    SadimShield.checkNow()
      .catch(() => {})
      .finally(() => {
        checking = false;
        Services.obs.notifyObservers(null, "sadim-shield-checked");
      });
  },
});

function offSiteCount() {
  // Only `allow` is an exception; a `noop` site is filtered on purpose and is
  // not one. The count follows the table rather than repeating a capability, so
  // a state that changes its capability moves the count with it.
  return Services.perms
    .getAllByTypes([SITE_PERMISSION])
    .filter(p => p.capability == SITE_STATES.allow).length;
}

Preferences.addSetting({
  id: "sadimShieldExceptions",
  deps: ["sadimShieldEnabled"],
  setup(emitChange) {
    const observer = {
      observe(subject) {
        if (subject?.QueryInterface(Ci.nsIPermission).type == SITE_PERMISSION) {
          emitChange();
        }
      },
    };
    Services.obs.addObserver(observer, "perm-changed");
    return () => Services.obs.removeObserver(observer, "perm-changed");
  },
  disabled: ({ sadimShieldEnabled }) => !sadimShieldEnabled.value,
  onUserClick() {
    // Firefox's exceptions dialog, as the memory saver uses it: one list of
    // sites, an Add button, no status column.
    gSubDialog.open(
      "chrome://browser/content/preferences/dialogs/permissions.xhtml",
      { features: "resizable=yes" },
      {
        addVisible: true,
        hideStatusColumn: true,
        prefilledHost: "",
        permissionType: SITE_PERMISSION,
        capabilityFilter: SITE_STATES.allow,
      }
    );
  },
  getControlConfig(config) {
    return { ...config, l10nId: "sadim-shield-exceptions", l10nArgs: { count: offSiteCount() } };
  },
});

/** The group SettingGroupManager registers as sadimShield. */
export const SadimShieldSettingGroup = {
  l10nId: "sadim-shield-group",
  subcategory: "sadimShield",
  headingLevel: 2,
  items: [
    {
      id: "sadimShieldEnabled",
      l10nId: "sadim-shield-enabled",
      items: [
        {
          id: "sadimShieldLevel",
          control: "moz-radio-group",
          l10nId: "sadim-shield-level",
          options: [
            { value: "standard", l10nId: "sadim-shield-level-standard" },
            { value: "strict", l10nId: "sadim-shield-level-strict" },
          ],
        },
        { id: "sadimShieldDangerous", l10nId: "sadim-shield-dangerous" },
        { id: "sadimShieldLookalike", l10nId: "sadim-shield-lookalike" },
        { id: "sadimShieldFingerprinting", l10nId: "sadim-shield-fingerprinting" },
      ],
    },
    {
      id: "sadimShieldUpdates",
      control: "moz-box-group",
      items: [
        { id: "sadimShieldStatus", control: "moz-box-item" },
        {
          id: "sadimShieldCheckNow",
          control: "moz-box-button",
          l10nId: "sadim-shield-check-now",
        },
        { id: "sadimShieldExceptions", control: "moz-box-button" },
      ],
    },
  ],
};
