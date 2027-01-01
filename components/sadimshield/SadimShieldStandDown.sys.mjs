/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/. */

/*
 * Standing down when the reader already runs another blocker.
 *
 * Waterfox ships the same Rust engine and turns it off when uBlock Origin is
 * installed, because two blockers on one document fight: each hides what the
 * other shows, a page breaks, and the reader cannot tell which one did it.
 * SShield does the same (competitive review, 2027-01-01).
 *
 * The rule is a list and a predicate, no browser objects, so tests/shield can
 * test it under Node. SadimShield asks AddonManager and holds the answer.
 */

/**
 * Blockers whose presence makes SShield step aside. An id is the add-on's
 * stable id, not its name, so a translation never changes the behaviour.
 */
export const COMPETING_ADDONS = Object.freeze([
  { id: "uBlock0@raymondhill.net", name: "uBlock Origin" },
  { id: "uBlock@raymondhill.net", name: "uBlock Origin (development build)" },
  { id: "AdGuard@adguard.com", name: "AdGuard AdBlocker" },
  { id: "adblockultimate@adblockultimate.net", name: "Adblock Ultimate" },
  { id: "jid1-MnnxcxisBPnSXQ@jetpack", name: "Privacy Badger" },
]);

/**
 * Which add-on, if any, SShield stands down for.
 *
 * @param {Array<{id: string, active: boolean}>} addons - The competing add-ons
 *   that are installed, and whether each is active.
 * @param {object} [options]
 * @param {boolean} [options.enabled] - Whether SShield is on at all.
 * @param {boolean} [options.allowed] - The reader's
 *   `sadim.shield.standDownForAddons`; false keeps SShield blocking anyway.
 * @returns {{ id: string, name: string }|null} The add-on SShield yields to.
 */
export function standDownReason(addons, { enabled = true, allowed = true } = {}) {
  if (!enabled || !allowed || !Array.isArray(addons)) {
    return null;
  }
  for (const entry of COMPETING_ADDONS) {
    if (addons.some(addon => addon?.id === entry.id && addon.active)) {
      return { id: entry.id, name: entry.name };
    }
  }
  return null;
}

/**
 * Ask an AddonManager-shaped object which of the competing add-ons are active.
 * A missing manager, or an add-on lookup that throws, counts as absent: a
 * blocker that cannot be checked must not leave SShield switched off.
 *
 * @param {object|null} manager - Usually `AddonManager`.
 * @param {object} [options] - Passed to {@link standDownReason}.
 * @returns {Promise<{ id: string, name: string }|null>}
 */
export async function detectStandDown(manager, options) {
  if (!manager?.getAddonByID) {
    return null;
  }
  const installed = [];
  await Promise.all(
    COMPETING_ADDONS.map(async ({ id }) => {
      try {
        const addon = await manager.getAddonByID(id);
        if (addon) {
          installed.push({ id, active: addon.isActive !== false && addon.userDisabled !== true });
        }
      } catch {}
    })
  );
  return standDownReason(installed, options);
}
