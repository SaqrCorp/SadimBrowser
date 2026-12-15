/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/. */

/**
 * The browser side of Read later's actor. SadimReadLater.sys.mjs asks the
 * page through it; the page sends nothing on its own, so it answers nothing.
 */
export class SadimReadLaterParent extends JSWindowActorParent {}
