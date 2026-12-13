// SPDX-License-Identifier: Apache-2.0
// Part of Sadim's Wasl panel (SaqrCorp/SadimBrowser), under the same licence as the port it extends.

/**
 * A web page can never call a Sadim feature (internal architecture notes section 2). The add-on has no content
 * scripts, no externally_connectable, no web-accessible resources and no onMessageExternal or
 * onConnectExternal listener, so a page has no channel to it. This check is the second wall: the background
 * answers a port only from its own panel page, open in the sidebar, never from a tab.
 */
export function isPanelSender(sender, runtimeId, panelUrl) {
  if (!sender || sender.id !== runtimeId) return false;
  if (sender.tab) return false;
  if (typeof sender.url !== 'string') return false;
  const url = sender.url.split(/[?#]/)[0];
  return url === panelUrl;
}

/** The requests the panel may make; anything else is dropped unanswered. */
export const PANEL_REQUESTS = new Set([
  'state',
  'setServer',
  'connect',
  'cancelConnect',
  'signOut',
  'openWasl',
  'attach',
  'takeAction',
  'setBrowse',
  'chat',
  'stepAnswer',
  'stop',
]);
