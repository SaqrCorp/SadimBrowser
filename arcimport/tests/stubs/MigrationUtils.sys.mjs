// This Source Code Form is subject to the terms of the Mozilla Public
// License, v. 2.0. If a copy of the MPL was not distributed with this
// file, You can obtain one at http://mozilla.org/MPL/2.0/.

// Stands in for Firefox's MigrationUtils in Node tests (arcimport/tests/shim.mjs).
export const MigrationUtils = {
  resourceTypes: Object.freeze({
    ALL: 0x0000,
    COOKIES: 0x0002,
    HISTORY: 0x0004,
    FORMDATA: 0x0008,
    PASSWORDS: 0x0010,
    BOOKMARKS: 0x0020,
    OTHERDATA: 0x0040,
    SESSION: 0x0080,
    PAYMENT_METHODS: 0x0100,
    EXTENSIONS: 0x0200,
  }),
  inserted: [],
  async getLocalizedString(id, args) {
    return new Localization(["browser/migrationWizard.ftl"]).formatValue(id, args);
  },
  async insertManyBookmarksWrapper(bookmarks, parent) {
    this.inserted.push({ bookmarks, parent });
  },
};
