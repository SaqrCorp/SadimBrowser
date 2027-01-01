/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/. */

/**
 * The lists' state, as Settings' SShield section shows it.
 *
 * A bundle can be published without one of its lists: a source that shrank
 * below the floor a list already in service gets is left out rather than
 * published smaller, and the manifest says which (SShield's tools/build.mjs
 * writes `omitted`). Braver browsers call that "Shields are down"; here it is
 * one line under the date of the lists, so a reader who is protected by one
 * list instead of three can see it.
 *
 * Nothing here touches Services, Preferences or the document, so
 * tests/shield/status.test.mjs reads it directly;
 * components/sadimshield/content/settings.mjs draws what it returns.
 */

/**
 * The lists a bundle is missing: what its publisher left out and did not keep
 * from the saved copy. A list whose older file was kept (`kept: true`) is in
 * the bundle and works, so it is not missing.
 *
 * @param {object|null|undefined} manifest - A bundle's manifest.
 * @returns {string[]} The ids of the lists that are not there.
 */
export function missingLists(manifest) {
  return (manifest?.omitted ?? []).filter(entry => entry.kept !== true).map(entry => entry.id);
}

/**
 * The status line's string and arguments.
 *
 * Stood down comes first: it is the only state in which SShield is quiet for
 * a reason the reader did not choose here. Missing comes before stale and
 * after expired: a list that is not in the
 * bundle is a fact about what the reader has, where stale is about the last
 * check and expired is about the date. Two states cannot share one line, and
 * the wrong date is the one to fix first.
 *
 * @param {object|null} state - What SadimShield.status() returned.
 * @param {boolean} busy - Whether a check is running.
 * @param {string} [locale] - The reader's language for the list of names.
 * @returns {{ l10nId: string, l10nArgs?: object }}
 */
export function statusLine(state, busy, locale) {
  if (busy) {
    return { l10nId: "sadim-shield-status-checking" };
  }
  if (!state) {
    return { l10nId: "sadim-shield-status-none" };
  }
  if (state.stoodDown) {
    return {
      l10nId: "sadim-shield-status-stood-down",
      l10nArgs: { name: state.stoodDown.name },
    };
  }
  if (!state.enabled) {
    return { l10nId: "sadim-shield-status-off" };
  }
  if (!state.serial) {
    return {
      l10nId: state.lastError ? "sadim-shield-status-failed" : "sadim-shield-status-none",
    };
  }
  const args = {
    date: Date.parse(state.issued),
    lists: state.lists.length,
  };
  if (state.expired) {
    return { l10nId: "sadim-shield-status-expired", l10nArgs: args };
  }
  if (state.omitted?.length) {
    return {
      l10nId: "sadim-shield-status-missing",
      l10nArgs: { ...args, names: joinNames(state.omitted, locale) },
    };
  }
  if (state.lastError) {
    return { l10nId: "sadim-shield-status-stale", l10nArgs: args };
  }
  return { l10nId: "sadim-shield-status-current", l10nArgs: args };
}

/** One list of names as the reader's language writes a list: "a, b" or "أ، ب". */
function joinNames(ids, locale) {
  try {
    return new Intl.ListFormat(locale, { style: "short", type: "unit" }).format(ids);
  } catch {
    return ids.join(", ");
  }
}
