/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/. */

/*
 * The memory saver, energy saver and data saver rows of Settings, Performance. Loaded by
 * Firefox's tabs-browsing.mjs (patches/0100-sadim-performance.patch), which
 * adds SadimPerformanceSettingItems to its performance group. Strings are in
 * browser/sadim/performance.ftl, added to the Settings page here so Firefox's
 * preferences.xhtml needs no change.
 */

import { Preferences } from "chrome://global/content/preferences/Preferences.mjs";

const { MEMORY_SAVER_TIMEOUTS, KEEP_ACTIVE_PERMISSION, energySaverStatus } =
  ChromeUtils.importESModule(
    "moz-src:///browser/components/sadimperformance/SadimPerformanceRules.sys.mjs"
  );
const { SadimEnergySaver } = ChromeUtils.importESModule(
  "moz-src:///browser/components/sadimperformance/SadimEnergySaver.sys.mjs"
);

document.l10n.addResourceIds(["browser/sadim/performance.ftl"]);

Preferences.addAll([
  { id: "sadim.memorysaver.enabled", type: "bool" },
  { id: "sadim.memorysaver.timeoutMinutes", type: "int" },
  { id: "sadim.energysaver.enabled", type: "bool" },
  { id: "sadim.energysaver.mode", type: "string" },
  { id: "sadim.energysaver.lowBatteryPercent", type: "int" },
  { id: "sadim.datasaver.enabled", type: "bool" },
]);

Preferences.addSetting({
  id: "sadimMemorySaver",
  pref: "sadim.memorysaver.enabled",
});

Preferences.addSetting({
  id: "sadimMemorySaverTimeout",
  pref: "sadim.memorysaver.timeoutMinutes",
  deps: ["sadimMemorySaver"],
  get: minutes => String(minutes),
  set: value => Number(value),
  disabled: ({ sadimMemorySaver }) => !sadimMemorySaver.value,
});

function keptActiveCount() {
  return Services.perms
    .getAllByTypes([KEEP_ACTIVE_PERMISSION])
    .filter(perm => perm.capability == Ci.nsIPermissionManager.DENY_ACTION).length;
}

Preferences.addSetting({
  id: "sadimMemorySaverExceptions",
  deps: ["sadimMemorySaver"],
  setup(emitChange) {
    const observer = {
      observe(subject) {
        if (subject?.QueryInterface(Ci.nsIPermission).type == KEEP_ACTIVE_PERMISSION) {
          emitChange();
        }
      },
    };
    Services.obs.addObserver(observer, "perm-changed");
    return () => Services.obs.removeObserver(observer, "perm-changed");
  },
  disabled: ({ sadimMemorySaver }) => !sadimMemorySaver.value,
  onUserClick() {
    // Firefox's exceptions dialog, set up as Settings sets it up for the
    // sites IP protection leaves out: one list, an Add button, no status.
    gSubDialog.open(
      "chrome://browser/content/preferences/dialogs/permissions.xhtml",
      { features: "resizable=yes" },
      {
        addVisible: true,
        hideStatusColumn: true,
        prefilledHost: "",
        permissionType: KEEP_ACTIVE_PERMISSION,
        capabilityFilter: Ci.nsIPermissionManager.DENY_ACTION,
      }
    );
  },
  getControlConfig(config) {
    return {
      ...config,
      l10nId: "sadim-memory-saver-exceptions",
      l10nArgs: { count: keptActiveCount() },
    };
  },
});

Preferences.addSetting({
  id: "sadimEnergySaver",
  pref: "sadim.energysaver.enabled",
});

Preferences.addSetting({
  id: "sadimEnergySaverLowBatteryPercent",
  pref: "sadim.energysaver.lowBatteryPercent",
});

Preferences.addSetting({
  id: "sadimEnergySaverMode",
  pref: "sadim.energysaver.mode",
  deps: ["sadimEnergySaver", "sadimEnergySaverLowBatteryPercent"],
  disabled: ({ sadimEnergySaver }) => !sadimEnergySaver.value,
  getControlConfig(config, { sadimEnergySaverLowBatteryPercent }) {
    return {
      ...config,
      options: config.options.map(option =>
        option.value == "lowbattery"
          ? { ...option, l10nArgs: { percent: sadimEnergySaverLowBatteryPercent.value } }
          : option
      ),
    };
  },
});

Preferences.addSetting({
  id: "sadimEnergySaverStatus",
  deps: ["sadimEnergySaver", "sadimEnergySaverMode", "sadimEnergySaverLowBatteryPercent"],
  setup(emitChange) {
    const observer = { observe: () => emitChange() };
    Services.obs.addObserver(observer, "sadim-energy-saver-changed");
    return () => Services.obs.removeObserver(observer, "sadim-energy-saver-changed");
  },
  visible: ({ sadimEnergySaver }) => sadimEnergySaver.value,
  getControlConfig(config) {
    const { l10nId, l10nArgs } = energySaverStatus(SadimEnergySaver.state);
    return { ...config, l10nId, l10nArgs };
  },
});

Preferences.addSetting({
  id: "sadimDataSaver",
  pref: "sadim.datasaver.enabled",
});

/** The rows added to the end of Settings, Performance. */
export const SadimPerformanceSettingItems = [
  {
    id: "sadimMemorySaver",
    l10nId: "sadim-memory-saver",
    // The scroll target of Built into Sadim's savers tile (paneTabsBrowsing-sadimSavers), on both savers
    subcategory: "sadimSavers",
    items: [
      {
        id: "sadimMemorySaverTimeout",
        l10nId: "sadim-memory-saver-timeout",
        control: "moz-select",
        options: MEMORY_SAVER_TIMEOUTS.map(minutes => ({
          value: String(minutes),
          l10nId: `sadim-memory-saver-timeout-${minutes}`,
        })),
      },
      {
        id: "sadimMemorySaverExceptions",
        control: "moz-box-button",
      },
    ],
  },
  {
    id: "sadimEnergySaver",
    l10nId: "sadim-energy-saver",
    subcategory: "sadimSavers",
    items: [
      {
        id: "sadimEnergySaverMode",
        l10nId: "sadim-energy-saver-mode",
        control: "moz-radio-group",
        options: [
          { value: "lowbattery", l10nId: "sadim-energy-saver-mode-low-battery" },
          { value: "unplugged", l10nId: "sadim-energy-saver-mode-unplugged" },
        ],
      },
      {
        id: "sadimEnergySaverStatus",
        control: "moz-box-item",
      },
    ],
  },
  {
    id: "sadimDataSaver",
    l10nId: "sadim-data-saver",
    subcategory: "sadimSavers",
  },
];
