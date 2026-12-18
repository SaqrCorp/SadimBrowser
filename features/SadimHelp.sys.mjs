/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/. */

/**
 * Where Sadim's help links go. Firefox builds every help link from one pref,
 * app.support.baseURL plus a topic: Settings' "Sadim support", each "Learn
 * more" (moz-support-link) and Help's menu items (getHelpLinkURL in
 * utilityOverlay.js). Firefox's value is support.mozilla.org's Firefox pages.
 * Sadim has no help pages of its own yet, so the links go to Saqr Tech's
 * Community in the interface's language: Arabic for Arabic, English for every
 * other language, the two Community has. The topic stays in the query, so a
 * help page can later answer it without the links changing.
 *
 * settings/prefs.js sets the English address; this sets the default to the
 * interface's language at the first window and when the language changes.
 * Nothing is fetched here.
 */

export const HELP_PREF = "app.support.baseURL";
export const COMMUNITY = "https://community.saqrcorp.tech/";

/** The help base address for an interface language (a BCP 47 tag). */
export function helpBaseURL(locale) {
  const lang = /^ar(-|$)/i.test(String(locale)) ? "ar" : "en";
  return `${COMMUNITY}${lang}/?topic=`;
}

export const SadimHelp = {
  _started: false,

  init() {
    if (this._started) {
      return;
    }
    this._started = true;
    this.apply();
    Services.obs.addObserver(() => this.apply(), "intl:app-locales-changed");
  },

  apply() {
    Services.prefs.getDefaultBranch("").setStringPref(HELP_PREF, helpBaseURL(Services.locale.appLocaleAsBCP47));
  },
};
