/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/. */

/**
 * The browser side of Retype in Arabic and Retype in English. The menu item
 * (SadimLayout.sys.mjs) talks to the page through this actor; the page sends
 * nothing on its own.
 */
export class SadimLayoutParent extends JSWindowActorParent {}
