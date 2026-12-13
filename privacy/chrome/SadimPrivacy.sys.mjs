/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/. */

/*
 * Sadim's privacy defaults and per-site rules, shared by every window
 * (SadimBrowser-internal/docs/research/privacy-security.md). scripts/apply.sh copies this file to
 * browser/base/content/sadim/privacy/ and patches/0080 packages it as
 * chrome://browser/content/sadim/privacy/SadimPrivacy.sys.mjs.
 *
 * - Strict tracking protection for a new profile. Firefox resets the category
 *   to "standard" at startup when only its default changes
 *   (ContentBlockingPrefs.matchCBCategory), so it is set once as the user's
 *   value; a user who picks another level keeps it.
 * - Scripts per site. The rule is a permission ("sadim-javascript", deny), so
 *   it is saved, listed and cleared with the site's other permissions. Gecko
 *   enforces it through the script security manager's domain policy, which
 *   reaches every content process: a page from a blocked origin runs no
 *   script, its frames from the same origin neither. Frames from other
 *   origins follow their own rule.
 * - HTTPS per site: Firefox's HTTPS-Only exception ("https-only-load-insecure").
 * - Forget a site on close: Firefox's cookie permission "allow for session",
 *   which Firefox's sanitizer clears at shutdown with all of the site's data.
 */

const lazy = {};
ChromeUtils.defineESModuleGetters(lazy, {
  ContentBlockingAllowList:
    "resource://gre/modules/ContentBlockingAllowList.sys.mjs",
  SitePermissions: "resource:///modules/SitePermissions.sys.mjs",
});

export const SCRIPT_PERMISSION = "sadim-javascript";
const HTTPS_PERMISSION = "https-only-load-insecure";
const COOKIE_PERMISSION = "cookie";
const ETP_APPLIED_PREF = "sadim.privacy.etpDefaultApplied";
const CATEGORY_PREF = "browser.contentblocking.category";

/** Whether Sadim's per-site controls apply to a page at this URI. */
export function isWebURI(uri) {
  return !!uri && (uri.schemeIs("http") || uri.schemeIs("https"));
}

/** The http:// principal Firefox keys HTTPS-Only exceptions on (bug 1757297). */
function httpPrincipal(principal) {
  let uri = principal.URI.mutate().setScheme("http").finalize();
  return Services.scriptSecurityManager.createContentPrincipal(
    uri,
    principal.originAttributes
  );
}

function isPrivate(principal) {
  return principal.originAttributes.privateBrowsingId > 0;
}

export const SadimPrivacy = {
  _initialized: false,
  _policy: null,

  init() {
    if (this._initialized) {
      return;
    }
    this._initialized = true;
    this.applyStrictDefault();
    try {
      this._policy = Services.scriptSecurityManager.activateDomainPolicy();
    } catch (e) {
      // Another consumer holds the domain policy (only tests do in Firefox).
      console.error("Sadim: per-site script rules are unavailable", e);
    }
    this.syncScriptPolicy();
    Services.obs.addObserver(this, "perm-changed");
    Services.obs.addObserver(this, "last-pb-context-exited");
  },

  /**
   * Strict tracking protection once per profile. The marker means a later
   * change by the user, or a policy's lock, is never overwritten.
   */
  applyStrictDefault() {
    if (
      Services.prefs.getBoolPref(ETP_APPLIED_PREF, false) ||
      Services.prefs.prefIsLocked(CATEGORY_PREF)
    ) {
      return;
    }
    if (Services.prefs.getStringPref(CATEGORY_PREF, "standard") == "standard") {
      Services.prefs.setStringPref(CATEGORY_PREF, "strict");
    }
    Services.prefs.setBoolPref(ETP_APPLIED_PREF, true);
  },

  observe(subject, topic, data) {
    if (topic == "perm-changed") {
      let perm = subject instanceof Ci.nsIPermission ? subject : null;
      // "cleared" has no subject: Settings or Clear Data removed everything.
      if (data == "cleared" || perm?.type == SCRIPT_PERMISSION) {
        this.syncScriptPolicy();
      }
    } else if (topic == "last-pb-context-exited") {
      this.syncScriptPolicy();
    }
  },

  /** Rebuild the domain policy's blocklist from the saved rules. */
  syncScriptPolicy() {
    if (!this._policy) {
      return;
    }
    let blocklist = this._policy.blocklist;
    blocklist.clear();
    for (let perm of Services.perms.getAllByTypes([SCRIPT_PERMISSION])) {
      if (perm.capability == Services.perms.DENY_ACTION) {
        blocklist.add(perm.principal.URI);
      }
    }
  },

  get scriptRulesAvailable() {
    return !!this._policy;
  },

  scriptsAllowed(principal) {
    return (
      Services.perms.testExactPermissionFromPrincipal(
        principal,
        SCRIPT_PERMISSION
      ) != Services.perms.DENY_ACTION
    );
  },

  setScriptsAllowed(principal, allowed) {
    if (allowed) {
      Services.perms.removeFromPrincipal(principal, SCRIPT_PERMISSION);
    } else {
      Services.perms.addFromPrincipal(
        principal,
        SCRIPT_PERMISSION,
        Services.perms.DENY_ACTION,
        isPrivate(principal)
          ? Services.perms.EXPIRE_SESSION
          : Services.perms.EXPIRE_NEVER
      );
    }
  },

  /** Whether HTTPS-Only upgrades this site (no exception saved). */
  httpsUpgraded(principal) {
    let state = Services.perms.testExactPermissionFromPrincipal(
      httpPrincipal(principal),
      HTTPS_PERMISSION
    );
    return (
      state != Ci.nsIHttpsOnlyModePermission.LOAD_INSECURE_ALLOW &&
      state != Ci.nsIHttpsOnlyModePermission.LOAD_INSECURE_ALLOW_SESSION
    );
  },

  setHttpsUpgraded(principal, upgraded) {
    let target = httpPrincipal(principal);
    if (upgraded) {
      Services.perms.removeFromPrincipal(target, HTTPS_PERMISSION);
    } else if (isPrivate(principal)) {
      Services.perms.addFromPrincipal(
        target,
        HTTPS_PERMISSION,
        Ci.nsIHttpsOnlyModePermission.LOAD_INSECURE_ALLOW_SESSION,
        Services.perms.EXPIRE_SESSION
      );
    } else {
      Services.perms.addFromPrincipal(
        target,
        HTTPS_PERMISSION,
        Ci.nsIHttpsOnlyModePermission.LOAD_INSECURE_ALLOW
      );
    }
  },

  forgetOnClose(principal) {
    return (
      Services.perms.testExactPermissionFromPrincipal(
        principal,
        COOKIE_PERMISSION
      ) == Ci.nsICookiePermission.ACCESS_SESSION
    );
  },

  setForgetOnClose(principal, forget) {
    if (forget) {
      Services.perms.addFromPrincipal(
        principal,
        COOKIE_PERMISSION,
        Ci.nsICookiePermission.ACCESS_SESSION
      );
    } else if (this.forgetOnClose(principal)) {
      Services.perms.removeFromPrincipal(principal, COOKIE_PERMISSION);
    }
  },

  /** Site permissions Firefox's permission panel lists, without the ones these controls own. */
  sitePermissions(browser) {
    return lazy.SitePermissions.getAllForBrowser(browser).filter(
      p =>
        p.id != COOKIE_PERMISSION &&
        p.state != lazy.SitePermissions.UNKNOWN &&
        p.scope != lazy.SitePermissions.SCOPE_GLOBAL
    );
  },

  /**
   * Back to Sadim's defaults for the site in this browser: scripts on, HTTPS
   * upgrades on, no cookie rule, tracking protection on, no site permissions.
   * The site's cookies and data stay; Firefox's "Clear cookies and site data"
   * removes those.
   */
  resetSite(browser) {
    let principal = browser.contentPrincipal;
    this.setScriptsAllowed(principal, true);
    this.setHttpsUpgraded(principal, true);
    Services.perms.removeFromPrincipal(principal, COOKIE_PERMISSION);
    if (lazy.ContentBlockingAllowList.includes(browser)) {
      lazy.ContentBlockingAllowList.remove(browser);
    }
    for (let p of lazy.SitePermissions.getAllForBrowser(browser)) {
      if (p.scope != lazy.SitePermissions.SCOPE_GLOBAL) {
        lazy.SitePermissions.removeFromPrincipal(principal, p.id, browser);
      }
    }
  },
};
