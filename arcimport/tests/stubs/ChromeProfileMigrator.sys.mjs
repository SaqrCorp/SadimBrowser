// This Source Code Form is subject to the terms of the Mozilla Public
// License, v. 2.0. If a copy of the MPL was not distributed with this
// file, You can obtain one at http://mozilla.org/MPL/2.0/.

// Stands in for Firefox's ChromeProfileMigrator in Node tests: the Chromium
// resources and the real Arc path are set by the test through `chromeStub`.
export const chromeStub = { resources: [], realDataPath: null };

export class ChromeProfileMigrator {
  async _getChromeUserDataPathIfExists() {
    return chromeStub.realDataPath;
  }
  async hasPermissions() {
    return true;
  }
  async getResources() {
    return chromeStub.resources;
  }
  async getLastUsedDate() {
    return new Date(0);
  }
}
