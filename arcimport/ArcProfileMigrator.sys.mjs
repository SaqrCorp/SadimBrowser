/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/. */

import { ChromeProfileMigrator } from "resource:///modules/ChromeProfileMigrator.sys.mjs";
import { MigrationUtils } from "resource:///modules/MigrationUtils.sys.mjs";

const lazy = {};

ChromeUtils.defineESModuleGetters(lazy, {
  PlacesUtils: "resource://gre/modules/PlacesUtils.sys.mjs",
  SadimArcMigrationUtils:
    "moz-src:///browser/components/migration/sadim/SadimArcMigrationUtils.sys.mjs",
  SadimArcMapping:
    "moz-src:///browser/components/migration/sadim/SadimArcMapping.sys.mjs",
  SadimArcWorkspaces:
    "moz-src:///browser/components/migration/sadim/SadimArcWorkspaces.sys.mjs",
});

/**
 * A folder standing in for Arc's own folder (the one holding
 * StorableSidebar.json and "User Data"). Empty in Sadim's defaults; set by
 * tests and by the screenshots of the import screens on Linux, where Arc does
 * not exist.
 */
const kDataDirPref = "sadim.arcImport.dataDir";

/** The most tabs one import opens; the bookmarks hold the rest. */
const kMaxTabsPref = "sadim.arcImport.maxTabs";

/**
 * Arc migrator. Arc is Chromium-based, but it keeps spaces, pinned tabs and
 * folders in its own StorableSidebar.json file next to the Chromium user data
 * directory. Arc has no regular bookmarks, so Favorites are imported as
 * bookmarks and spaces as bookmark folders, instead of reading the Chromium
 * Bookmarks file.
 *
 * Sadim: Firefox's ArcProfileMigrator (bug 1869367, Firefox 162,
 * browser/components/migration/ChromeProfileMigrator.sys.mjs at
 * c2d0c09e15789c8202dbc5fff072a3a579022264) brought to ESR 153, which lacks the
 * permission-folder hooks it overrides and the third argument of
 * insertManyBookmarksWrapper. Sadim adds the SESSION resource: each space as
 * a workspace (a container, its pinned tabs, its top-level folders as tab
 * groups; SadimArcMapping.sys.mjs), the preview counts, and the data folder
 * preference above.
 */
export class ArcProfileMigrator extends ChromeProfileMigrator {
  static get key() {
    return "arc";
  }

  static get displayNameL10nID() {
    return "migration-wizard-migrator-display-name-arc";
  }

  static get brandImage() {
    // Arc's logo is The Browser Company's mark; Sadim shows no third-party
    // logo it has no permission for.
    return "chrome://global/skin/icons/defaultFavicon.svg";
  }

  _chromeUserDataPathSuffix = "Arc";
  _keychainServiceName = "Arc Safe Storage";
  _keychainAccountName = "Arc";

  /** What the last workspace import created, for the result screen. */
  lastWorkspaceResult = null;

  async _getChromeUserDataPathIfExists(noRemapping = false) {
    const dataDir = Services.prefs.getStringPref(kDataDirPref, "");
    if (dataDir) {
      const path = PathUtils.join(dataDir, "User Data");
      return (await IOUtils.exists(path)) ? path : null;
    }
    return super._getChromeUserDataPathIfExists(noRemapping);
  }

  async _getSidebarPath() {
    const userDataPath = await this._getChromeUserDataPathIfExists();
    if (!userDataPath) {
      return null;
    }
    return PathUtils.join(
      PathUtils.parent(userDataPath),
      "StorableSidebar.json"
    );
  }

  async getLastUsedDate() {
    const dates = [await super.getLastUsedDate()];
    const sidebarPath = await this._getSidebarPath();
    if (sidebarPath) {
      const info = await IOUtils.stat(sidebarPath).catch(() => null);
      if (info) {
        dates.push(new Date(info.lastModified));
      }
    }
    return new Date(Math.max(...dates.map(date => date.getTime())));
  }

  async getResources(aProfile) {
    let resources = (await super.getResources(aProfile)).filter(
      r => r.type !== MigrationUtils.resourceTypes.BOOKMARKS
    );
    let userDataPath = await this._getChromeUserDataPathIfExists();
    if (!userDataPath || !aProfile || !(await this.hasPermissions())) {
      return resources;
    }

    let { status, sidebar, plan } = await this._readSidebar();
    if (status != "ok") {
      return resources;
    }
    let profilePlan = lazy.SadimArcMigrationUtils.filterArcPlan(
      plan,
      aProfile.id
    );
    let sidebarResource = await this._getSidebarResource(sidebar, aProfile);
    if (sidebarResource) {
      resources.push(sidebarResource);
    }
    if (profilePlan.spaces.length) {
      resources.push(this._getWorkspacesResource(profilePlan));
    }
    return resources;
  }

  /**
   * The state of Arc's sidebar file, for the import screens.
   *
   * @returns {Promise<{status: "ok"|"missing"|"corrupt", sidebar?: object, plan?: object}>}
   */
  async _readSidebar() {
    let sidebarPath = await this._getSidebarPath();
    if (!sidebarPath) {
      return { status: "missing" };
    }
    let result = await lazy.SadimArcMigrationUtils.readSidebar(sidebarPath);
    if (result.status == "corrupt") {
      console.error("Could not read Arc spaces from", sidebarPath);
    }
    return result;
  }

  /**
   * What importing a profile would bring in: its spaces with their counts, the
   * Favorites and totals (SadimArcMapping.summarise), or why there is nothing.
   *
   * @param {object} aProfile A profile from getSourceProfiles.
   * @returns {Promise<object>}
   */
  async getArcSummary(aProfile) {
    let { status, plan } = await this._readSidebar();
    if (status != "ok") {
      return { status };
    }
    return {
      status,
      ...lazy.SadimArcMapping.summarise(
        lazy.SadimArcMigrationUtils.filterArcPlan(plan, aProfile?.id)
      ),
    };
  }

  /**
   * The counts the import wizard shows beside "Spaces and pinned tabs" before
   * the import (patches/0143 and 0144): the profile's spaces, the tabs in
   * their pinned sections, in folders or not, and the folders at any depth.
   *
   * @param {object} aProfile A profile from getSourceProfiles.
   * @returns {Promise<{spaces: number, tabs: number, folders: number}|null>}
   *   Null when the profile has no spaces or Arc's sidebar cannot be read.
   */
  async getArcPreview(aProfile) {
    let summary = await this.getArcSummary(aProfile);
    if (summary.status != "ok" || !summary.spaces.length) {
      return null;
    }
    return {
      spaces: summary.spaces.length,
      tabs: summary.tabs,
      folders: summary.folders,
    };
  }

  /**
   * Returns a bookmarks migration resource that imports a profile's Favorites
   * and spaces from Arc's StorableSidebar.json onto the bookmarks toolbar.
   *
   * @param {object} sidebarJSON The parsed StorableSidebar.json.
   * @param {object} aProfile The Chromium profile, whose `id` is its
   *   directory name (e.g. "Default", "Profile 1").
   * @returns {Promise<object|null>}
   *   The resource, or null if the profile has nothing to import.
   */
  async _getSidebarResource(sidebarJSON, aProfile) {
    let bookmarks =
      await lazy.SadimArcMigrationUtils.convertSidebarToBookmarks(
        sidebarJSON,
        aProfile.id
      );
    if (!bookmarks.length) {
      return null;
    }

    return {
      type: MigrationUtils.resourceTypes.BOOKMARKS,

      async migrate(aCallback) {
        let success = false;
        try {
          await MigrationUtils.insertManyBookmarksWrapper(
            bookmarks,
            lazy.PlacesUtils.bookmarks.toolbarGuid
          );
          success = true;
        } catch (ex) {
          console.error(ex);
        }
        aCallback(success);
      },
    };
  }

  /**
   * A SESSION resource that opens each space of the profile as a workspace.
   * During a startup import, before any browser window exists, the workspaces
   * open in the first window and the resource reports success at once, so the
   * import does not wait for a window that waits for the import.
   *
   * @param {object} profilePlan The plan for one profile.
   * @returns {object}
   */
  _getWorkspacesResource(profilePlan) {
    let migrator = this;
    return {
      type: MigrationUtils.resourceTypes.SESSION,

      async migrate(aCallback) {
        try {
          let { workspaces, opened, skipped } =
            lazy.SadimArcMapping.planWorkspaces(profilePlan, {
              maxTabs: Services.prefs.getIntPref(kMaxTabsPref, 500),
            });
          let { window, later } = lazy.SadimArcWorkspaces.targetWindow();
          let created = null;
          if (window) {
            created = lazy.SadimArcWorkspaces.openWorkspaces(
              window,
              workspaces
            );
          } else {
            later
              .then(win =>
                lazy.SadimArcWorkspaces.openWorkspaces(win, workspaces)
              )
              .catch(console.error);
          }
          migrator.lastWorkspaceResult = {
            spaces: workspaces.length,
            opened,
            skipped,
            created,
          };
          aCallback(true, {
            ...migrator.lastWorkspaceResult,
            message: await migrator._progressMessage(
              workspaces,
              created,
              skipped
            ),
          });
        } catch (ex) {
          console.error(ex);
          aCallback(false, {
            message: await lazy.SadimArcMigrationUtils.l10n
              .formatValue("sadim-arc-progress-error")
              .catch(() => ""),
          });
        }
      },
    };
  }

  /**
   * The line the import wizard shows under "Spaces and pinned tabs" when the
   * import is done (patches/0144). During a startup import the window does
   * not exist yet, so the line counts what is planned.
   *
   * @param {object[]} workspaces From SadimArcMapping.planWorkspaces.
   * @param {object|null} created From SadimArcWorkspaces.openWorkspaces.
   * @param {number} skipped Tabs over sadim.arcImport.maxTabs.
   * @returns {Promise<string>}
   */
  async _progressMessage(workspaces, created, skipped) {
    let counts = created ?? {
      pinnedTabs: workspaces.reduce((n, w) => n + w.pinned.length, 0),
      groups: workspaces.reduce((n, w) => n + w.groups.length, 0),
      tabs: workspaces.reduce(
        (n, w) => n + w.groups.reduce((m, g) => m + g.tabs.length, 0),
        0
      ),
      alreadyOpen: 0,
    };
    let opened = counts.pinnedTabs + counts.tabs;
    let l10n = lazy.SadimArcMigrationUtils.l10n;
    if (!opened && counts.alreadyOpen) {
      return l10n.formatValue("sadim-arc-progress-already-open");
    }
    if (skipped) {
      return l10n.formatValue("sadim-arc-progress-success-spaces-limit", {
        spaces: workspaces.length,
        opened,
        skipped,
      });
    }
    return l10n.formatValue(
      counts.groups
        ? "sadim-arc-progress-success-spaces-groups"
        : "sadim-arc-progress-success-spaces",
      {
        spaces: workspaces.length,
        pinnedTabs: counts.pinnedTabs,
        groupedTabs: counts.tabs,
        groups: counts.groups,
      }
    );
  }
}
