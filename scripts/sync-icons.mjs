#!/usr/bin/env node
// This Source Code Form is subject to the terms of the Mozilla Public
// License, v. 2.0. If a copy of the MPL was not distributed with this
// file, You can obtain one at http://mozilla.org/MPL/2.0/.
/**
 * Regenerate theme/ from Saqr Icons: Sadim's replacements for the Firefox
 * toolbar icons the frame shows.
 *
 * The artwork lives in the Saqr Icons repository, not here. Like Wasl's
 * scripts/sync-icons.mjs, this reads the catalogue (metadata/icons.json) at one
 * pinned commit, checks that every name below is a real outline icon there and
 * fetches only those SVGs. A missing icon fails the run: no placeholder is ever
 * written.
 *
 * Each icon is written at the path of the Firefox file it replaces, under
 * theme/, with Saqr Icons' licence notices beside them, and scripts/apply.sh
 * copies the SVGs over the Firefox tree. Icons for Sadim's own features go to
 * theme/browser/themes/shared/sadim/icons/ and the tab layouts' icons to
 * theme/browser/themes/shared/sadim/tabs/; this script owns both and rewrites
 * them whole, and scripts/apply.sh copies them in as new files. Firefox
 * colours its icons through -moz-context-properties, so currentColor becomes
 * context-fill; the geometry (24 grid, 1.75 stroke, square caps) is unchanged.
 *
 * Usage: node scripts/sync-icons.mjs (needs network access to GitHub)
 * To move to a newer Saqr Icons release, change COMMIT and re-run.
 */
import { mkdir, readdir, rm, writeFile } from 'node:fs/promises';
import { dirname, resolve } from 'node:path';

const COMMIT = 'c51c2452f5b4608e3c944fbc9781f37bc9731cf0';
const RAW = `https://raw.githubusercontent.com/SaqrCorp/icons.saqrtech.github.io/${COMMIT}`;
const OUTPUT = resolve(import.meta.dirname, '../theme');
const ADDON_OUTPUT = resolve(import.meta.dirname, '../extensions/wasl/extension/icons');
const FEATURE_ICONS = 'browser/themes/shared/sadim/icons';
const HOME_OUTPUT = resolve(import.meta.dirname, '../homepage/lib/icons');
const INSTALLER_OUTPUT = resolve(import.meta.dirname, '../packaging/windows/installer/sadim-icons.js');

/** Firefox source file -> the Saqr Icons name that replaces it. Sorted by path. */
const ICONS = {
  'browser/components/screenshots/content/copied-notification.svg': 'clipboard-check', // Screenshots: copied to the clipboard
  'browser/components/screenshots/content/menu-fullpage.svg': 'scroll-text', // Screenshots: save the full page
  'browser/components/screenshots/content/menu-visible.svg': 'scan', // Screenshots: save the visible part
  'browser/themes/shared/addons/addon-install-blocked.svg': 'shield-ban', // Add-on doorhanger: an install was blocked
  'browser/themes/shared/addons/addon-install-downloading.svg': 'download', // Add-on doorhanger: downloading
  'browser/themes/shared/addons/addon-install-installed.svg': 'circle-check', // Add-on doorhanger: installed
  'browser/themes/shared/addons/extensions-panel-empty-illustration.svg': 'puzzle', // Extensions panel with no extension, in place of Mozilla's picture
  'browser/themes/shared/downloads/downloads.svg': 'download', // Downloads button
  'browser/themes/shared/drm-icon.svg': 'lock-keyhole', // Protected video: the page menu's "Learn more", the address bar and the notification bars about playing media and speech
  'browser/themes/shared/icons/back.svg': 'arrow-left', // Back; Firefox mirrors it right to left
  'browser/themes/shared/icons/bookmark-hollow.svg': 'star', // Bookmark this page (address bar, context menu)
  'browser/themes/shared/icons/bookmark.svg': 'star', // A bookmarked page: drawn filled (FILLED below)
  'browser/themes/shared/icons/bookmarks-toolbar.svg': 'bookmark', // Bookmarks toolbar, Bookmarks menu
  'browser/themes/shared/icons/characterEncoding.svg': 'type', // Text encoding
  'browser/themes/shared/icons/customize.svg': 'paintbrush', // Customize toolbar
  'browser/themes/shared/icons/device-desktop.svg': 'monitor', // Send tab to a computer
  'browser/themes/shared/icons/device-phone.svg': 'smartphone', // Send tab to a phone
  'browser/themes/shared/icons/device-tablet.svg': 'tablet', // Send tab to a tablet
  'browser/themes/shared/icons/edit-cut.svg': 'scissors', // Cut
  'browser/themes/shared/icons/edit-paste.svg': 'clipboard-paste', // Paste
  'browser/themes/shared/icons/fingerprint.svg': 'fingerprint-pattern', // Fingerprinters blocked
  'browser/themes/shared/icons/forget.svg': 'eraser', // Forget button
  'browser/themes/shared/icons/forward.svg': 'arrow-right', // Forward; mirrored right to left
  'browser/themes/shared/icons/fullscreen-exit.svg': 'minimize', // Exit full screen
  'browser/themes/shared/icons/fullscreen.svg': 'maximize', // Full screen
  'browser/themes/shared/icons/history.svg': 'clock', // History button and sidebar, as the main menu's row
  'browser/themes/shared/icons/home.svg': 'house', // Home button
  'browser/themes/shared/icons/import.svg': 'import', // Import data
  'browser/themes/shared/icons/library.svg': 'library', // Library
  'browser/themes/shared/icons/login.svg': 'key-round', // Passwords
  'browser/themes/shared/icons/mail.svg': 'mail', // Email link
  'browser/themes/shared/icons/menu-badged.svg': 'menu', // Menu button with a badge
  'browser/themes/shared/icons/menu.svg': 'menu', // Menu button
  'browser/themes/shared/icons/new-tab.svg': 'plus', // New tab toolbar button
  'browser/themes/shared/icons/open.svg': 'folder-open', // Open file
  'browser/themes/shared/icons/pin.svg': 'pin', // Pin tab
  'browser/themes/shared/icons/privateBrowsing.svg': 'venetian-mask', // New private window button
  'browser/themes/shared/icons/qrcode.svg': 'qr-code', // QR code for this page
  'browser/themes/shared/icons/reader-mode.svg': 'book-open-text', // Reader view
  'browser/themes/shared/icons/save.svg': 'save', // Save page
  'browser/themes/shared/icons/screenshot.svg': 'scan', // Take screenshot
  'browser/themes/shared/icons/send-tab-20.svg': 'send', // Send tab to device
  'browser/themes/shared/icons/share.svg': 'share', // Share
  'browser/themes/shared/icons/sidebar-collapsed-right.svg': 'panel-right', // Sidebar button, sidebar on the right
  'browser/themes/shared/icons/sidebar-collapsed.svg': 'panel-left', // Sidebar button
  'browser/themes/shared/icons/sidebar-expanded-right.svg': 'panel-right', // Sidebar button, open, on the right
  'browser/themes/shared/icons/sidebar-expanded.svg': 'panel-left', // Sidebar button, open
  'browser/themes/shared/icons/split-view-left-16.svg': 'columns-2', // Split view
  'browser/themes/shared/icons/split-view-right-16.svg': 'columns-2', // Split view, right
  'browser/themes/shared/icons/sync.svg': 'refresh-cw', // Sync
  'browser/themes/shared/icons/synced-tabs.svg': 'monitor-smartphone', // Synced tabs
  'browser/themes/shared/icons/tabs.svg': 'chevron-down', // List all tabs
  'browser/themes/shared/icons/translations.svg': 'languages', // Translate page
  'browser/themes/shared/icons/window.svg': 'app-window', // New window
  'browser/themes/shared/identity-block/permissions.svg': 'sliders-horizontal', // Site permissions
  'browser/themes/shared/identity-block/tracking-protection-disabled.svg': 'shield-off', // tracking protection off for a site
  'browser/themes/shared/identity-block/tracking-protection-active.svg': 'shield-check', // Tracking protection blocked something here
  'browser/themes/shared/identity-block/tracking-protection.svg': 'shield', // Tracking protection
  'browser/themes/shared/migration/progress-mask.svg': 'clock', // Import wizard: the still icon while a resource imports (patches/0145)
  'browser/themes/shared/notification-icons/autoplay-media-blocked.svg': 'volume-x', // Autoplay blocked
  'browser/themes/shared/notification-icons/autoplay-media.svg': 'circle-play', // Autoplay allowed
  'browser/themes/shared/notification-icons/camera-blocked.svg': 'camera-off', // Camera blocked
  'browser/themes/shared/notification-icons/camera.svg': 'camera', // Camera prompt and permission
  'browser/themes/shared/notification-icons/desktop-notification-blocked.svg': 'bell-off', // Notifications blocked
  'browser/themes/shared/notification-icons/desktop-notification.svg': 'bell', // Notifications prompt and permission
  'browser/themes/shared/notification-icons/geo-blocked.svg': 'map-pin-off', // Location blocked
  'browser/themes/shared/notification-icons/geo.svg': 'map-pin', // Location prompt and permission
  'browser/themes/shared/notification-icons/local-host-blocked.svg': 'monitor-off', // This device's services blocked
  'browser/themes/shared/notification-icons/local-host.svg': 'monitor', // This device's services prompt
  'browser/themes/shared/notification-icons/local-network-blocked.svg': 'wifi-off', // Local network blocked
  'browser/themes/shared/notification-icons/local-network.svg': 'network', // Local network prompt
  'browser/themes/shared/notification-icons/microphone-blocked.svg': 'mic-off', // Microphone blocked
  'browser/themes/shared/notification-icons/microphone.svg': 'mic', // Microphone prompt and permission
  'browser/themes/shared/notification-icons/midi.svg': 'piano', // MIDI devices prompt
  'browser/themes/shared/notification-icons/persistent-storage-blocked.svg': 'archive-x', // Persistent storage blocked
  'browser/themes/shared/notification-icons/persistent-storage.svg': 'hard-drive', // Persistent storage prompt
  'browser/themes/shared/notification-icons/popup.svg': 'app-window', // Pop-up windows blocked
  'browser/themes/shared/notification-icons/screen-blocked.svg': 'screen-share-off', // Screen sharing blocked
  'browser/themes/shared/notification-icons/screen.svg': 'screen-share', // Screen sharing prompt
  'browser/themes/shared/notification-icons/serial.svg': 'usb', // Serial port prompt
  'browser/themes/shared/notification-icons/speaker.svg': 'volume-2', // Speaker choice prompt
  'browser/themes/shared/notification-icons/xr-blocked.svg': 'eye-off', // Virtual reality blocked
  'browser/themes/shared/notification-icons/xr.svg': 'glasses', // Virtual reality prompt
  'browser/themes/shared/preferences/category-accessibility.svg': 'accessibility', // Settings rail: Accessibility
  'browser/themes/shared/preferences/category-privacy-security.svg': 'lock', // Settings rail: Privacy and security
  'browser/themes/shared/preferences/category-search.svg': 'search', // Settings rail: Search
  'browser/themes/shared/tabbrowser/crashed.svg': 'circle-exclamation-point', // A tab whose page crashed
  'browser/themes/shared/tabbrowser/tab-audio-blocked-circle-12.svg': 'play', // Play the sound a tab was kept from playing
  'browser/themes/shared/tabbrowser/tab-audio-blocked-small.svg': 'play', // The same, on a pinned or collapsed tab
  'browser/themes/shared/tabbrowser/tab-audio-muted-small.svg': 'volume-x', // A muted tab
  'browser/themes/shared/tabbrowser/tab-audio-playing-small.svg': 'volume-2', // A tab playing sound
  'layout/style/res/close-12.svg': 'x', // Close tab
  'toolkit/themes/shared/extensions/extension.svg': 'puzzle', // Extensions button
  'toolkit/themes/shared/icons/arrow-down.svg': 'arrow-down', // Panel and list arrows
  'toolkit/themes/shared/icons/arrow-left.svg': 'arrow-left', // A panel's back arrow; mirrored right to left
  'toolkit/themes/shared/icons/arrow-right.svg': 'arrow-right', // Mirrored right to left
  'toolkit/themes/shared/icons/arrow-up.svg': 'arrow-up', // Panel and list arrows
  'toolkit/themes/shared/icons/block.svg': 'ban', // Blocked
  'toolkit/themes/shared/icons/check.svg': 'check', // A checked menu row
  'toolkit/themes/shared/icons/clipboard.svg': 'clipboard', // Clipboard
  'toolkit/themes/shared/icons/close.svg': 'x', // Stop, and close buttons
  'toolkit/themes/shared/icons/defaultFavicon.svg': 'globe', // A site with no icon of its own
  'toolkit/themes/shared/icons/delete.svg': 'trash', // Delete
  'toolkit/themes/shared/icons/developer.svg': 'code', // Developer tools
  'toolkit/themes/shared/icons/edit-copy.svg': 'copy', // Copy
  'toolkit/themes/shared/icons/edit.svg': 'pencil', // Edit
  'toolkit/themes/shared/icons/error.svg': 'circle-exclamation-point', // An error
  'toolkit/themes/shared/icons/eye-slash.svg': 'eye-off', // Hide
  'toolkit/themes/shared/icons/eye.svg': 'eye', // Show
  'toolkit/themes/shared/icons/folder.svg': 'folder', // A bookmark folder
  'toolkit/themes/shared/icons/help.svg': 'circle-question-mark', // Help
  'toolkit/themes/shared/icons/indicator-private-browsing.svg': 'venetian-mask', // Private window indicator and badge (vertical tabs, the Tor window), in place of Mozilla's purple badge
  'toolkit/themes/shared/icons/info.svg': 'info', // Information
  'toolkit/themes/shared/icons/link.svg': 'link', // Copy link
  'toolkit/themes/shared/icons/minus.svg': 'minus', // Zoom out
  'toolkit/themes/shared/icons/more.svg': 'ellipsis', // More
  'toolkit/themes/shared/icons/open-in-new.svg': 'external-link', // Open in a new tab or window
  'toolkit/themes/shared/icons/performance.svg': 'gauge', // Performance
  'toolkit/themes/shared/icons/plus.svg': 'plus', // New tab button in the tab strip, zoom in
  'toolkit/themes/shared/icons/print.svg': 'printer', // Print
  'toolkit/themes/shared/icons/reload.svg': 'rotate-cw', // Reload; mirrored right to left
  'toolkit/themes/shared/icons/search-glass.svg': 'search', // Search
  'toolkit/themes/shared/icons/security-broken.svg': 'lock-open', // A page that is not secure
  'toolkit/themes/shared/icons/security-warning.svg': 'triangle-exclamation-point', // A secure page with a problem
  'toolkit/themes/shared/icons/security.svg': 'lock', // A secure page
  'toolkit/themes/shared/icons/settings.svg': 'settings', // Settings' General section, the gear everywhere else
  'toolkit/themes/shared/icons/undo.svg': 'undo-2', // Undo
  'toolkit/themes/shared/icons/warning.svg': 'triangle-exclamation-point', // A warning
  'toolkit/themes/shared/media/audio-muted.svg': 'volume-x', // Picture-in-picture: unmute
  'toolkit/themes/shared/media/audio.svg': 'volume-2', // Picture-in-picture: mute
  'toolkit/themes/shared/media/closed-caption-settings-button.svg': 'captions', // Picture-in-picture: subtitles
  'toolkit/themes/shared/media/pause-fill.svg': 'pause', // Picture-in-picture: pause
  'toolkit/themes/shared/media/picture-in-picture-closed.svg': 'picture-in-picture-2', // Picture-in-picture: back to the tab
  'toolkit/themes/shared/media/picture-in-picture-enter-fullscreen-button.svg': 'maximize', // Picture-in-picture: full screen
  'toolkit/themes/shared/media/picture-in-picture-exit-fullscreen-button.svg': 'minimize', // Picture-in-picture: leave full screen
  'toolkit/themes/shared/media/picture-in-picture-seekBackward-button.svg': 'rewind', // Picture-in-picture: back 5 seconds
  'toolkit/themes/shared/media/picture-in-picture-seekForward-button.svg': 'fast-forward', // Picture-in-picture: forward 5 seconds
  'toolkit/themes/shared/media/play-fill.svg': 'play', // Picture-in-picture: play
};

/**
 * Firefox's illustrations, drawn in gradients of Firefox's palette (a fox on the network error pages, purple shields on
 * Settings' protection card). Each becomes a Saqr Icons outline in the colours of Sadim's mark: the first shape in
 * steel, the rest in violet, both lifted on a dark page. Written at the Firefox path with that file's size, so a page
 * that sizes the picture by the image keeps its layout. Sorted by path.
 */
const ILLUSTRATIONS = {
  'browser/base/content/logos/tracking-protection-dark-theme.svg': ['shield-check', 64, 64], // about:protections' tracking card, dark
  'browser/base/content/logos/tracking-protection.svg': ['shield-check', 64, 64], // about:protections' tracking card
  'browser/components/firefoxview/content/synced-tabs-empty.svg': ['monitor-smartphone', 160, 90], // Tabs from other devices: none
  'browser/components/firefoxview/content/synced-tabs-error.svg': ['triangle-exclamation-point', 160, 90], // Tabs from other devices: an error
  'browser/themes/shared/incontent-icons/tab-crashed.svg': ['triangle-exclamation-point', 40, 40], // The crashed tab page
  'toolkit/themes/shared/extensions/line.svg': ['badge-check', 16, 16], // Add-ons: the badge on Mozilla's own extensions
  'toolkit/themes/shared/illustrations/about-license.svg': ['scroll-text', 300, 300], // about:license
  'toolkit/themes/shared/illustrations/error-malformed-url.svg': ['link-2-off', 300, 300], // A malformed address; the certificate viewer's error
  'toolkit/themes/shared/illustrations/no-connection.svg': ['wifi-off', 220, 156], // No connection
  'toolkit/themes/shared/illustrations/security-error.svg': ['shield-x', 140, 140], // A connection that is not secure
  'toolkit/themes/shared/illustrations/shield-alert.svg': ['shield-exclamation-point', 100, 106], // Settings, Privacy: something needs you
  'toolkit/themes/shared/illustrations/shield-check.svg': ['shield-check', 100, 106], // Settings, Privacy: protected
};

/** Icons that show an "on" state: the same outline, filled with the icon colour. */
const FILLED = new Set([
  'browser/themes/shared/icons/bookmark.svg',
  'browser/themes/shared/sadim/icons/circle-small.svg', // the chosen row of a menu's radio group
  'toolkit/themes/shared/media/pause-fill.svg',
  'toolkit/themes/shared/media/play-fill.svg',
]);

/**
 * Firefox files whose own paint has a fallback for a place with no context colour (an <img>, a mask), kept so the
 * icon still shows there: black in a light scheme, white in a dark one.
 */
const FALLBACK = new Set([
  'browser/components/screenshots/content/copied-notification.svg',
  'browser/themes/shared/addons/addon-install-downloading.svg',
  'browser/themes/shared/addons/addon-install-installed.svg',
  'browser/themes/shared/addons/extensions-panel-empty-illustration.svg',
  'browser/themes/shared/icons/screenshot.svg',
  'browser/themes/shared/icons/translations.svg',
  'toolkit/themes/shared/icons/developer.svg',
  'toolkit/themes/shared/icons/indicator-private-browsing.svg',
  'toolkit/themes/shared/icons/info.svg',
  'toolkit/themes/shared/icons/performance.svg',
  'toolkit/themes/shared/icons/settings.svg',
  'toolkit/themes/shared/icons/warning.svg',
]);

/**
 * The Wasl panel's icons (extensions/wasl/), written as <name>.svg in currentColor: the panel draws them as CSS
 * masks in its text colour. Sorted by name.
 */
const ADDON_ICONS = ['arrow-up', 'file-text', 'info', 'loader', 'log-out', 'paperclip', 'square', 'square-pen', 'x'];
/**
 * Icons for Sadim's own features (features/), the main menu's rows (browser.css) and every menu's submenu arrow and
 * radio mark (tokens.css), new files in Firefox's tree. None in the main menu points a direction, so none mirrors;
 * the submenu chevron does, and tokens.css turns it round. Sorted by name.
 */
for (const name of [
  'app-window', // Address bar action: end split view; main menu: New window; address bar list: an open tab (urlbar.css)
  'book-open-text', // Address bar action: reader view
  'bookmark', // Main menu: Bookmarks
  'calendar-days', // Address bar action: Hijri date settings; Settings, Built into Sadim: Regional
  'chevron-right', // Every menu: a submenu's arrow; mirrored right to left (tokens.css)
  'circle-question-mark', // Main menu: Help
  'circle-small', // Every menu: the chosen row of a radio group, filled (tokens.css)
  'clock', // Main menu: History; address bar list: a row from history (urlbar.css)
  'columns-2', // Address bar action: split view
  'command', // Settings, Built into Sadim: Quick actions
  'copy-x', // Address bar action: close duplicate tabs
  'download', // Main menu: Downloads
  'flag', // Main menu: Report broken site
  'gauge', // Settings, Built into Sadim: memory and energy savers
  'globe', // Address bar action: language settings; the Settings Regional group
  'globe-lock', // Main menu: New Tor window; Settings, Built into Sadim: Tor
  'hourglass', // about:processes: a process that does not answer, in place of an emoji
  'house', // Address bar action: home settings
  'image', // Page Info: Media
  'key-round', // Main menu: Passwords
  'keyboard', // First run: the Actions row, F2 (settings/firstrun.json)
  'languages', // Address bar action: translate this page; main menu: Translate page
  'layers', // Main menu: Tab groups
  'layout-panel-top', // Settings rail: Tabs and browsing
  'lock-open', // Address bar: the site button on a page that is not secure (urlbar.css)
  'network', // Settings rail and Built into Sadim: VPN
  'panel-left', // Address bar actions: tabs in the sidebar; mirrored right to left
  'panel-top', // Address bar action: tabs above the address bar
  'plus', // Main menu: New tab
  'power', // Main menu: Quit
  'printer', // Main menu: Print
  'puzzle', // Main menu: Extensions and themes
  'save', // Main menu: Save page as
  'scan-search', // Address bar action: search open tabs
  'search', // Address bar action: search settings; main menu: Find in page
  'settings', // Main menu: Settings
  'shield', // Address bar action: privacy settings
  'shield-check', // Settings rail and Built into Sadim: SShield
  'shield-half', // Address bar action: new Tor window
  'sliders-horizontal', // Address bar: the site button (site details and permissions), in place of a lock (urlbar.css)
  'star', // Address bar list: a bookmarked row (urlbar.css)
  'venetian-mask', // Main menu: New private window
  'wrench', // Main menu: More tools
  'x', // Address bar list: remove a past search or a visited page from history (urlbar.css, patch 0166)
]) {
  ICONS[`${FEATURE_ICONS}/${name}.svg`] = name;
}
/**
 * The context menus' row icons (page, link, image, text field, selection, tab and toolbar menus; browser.css), in
 * the same folder. They also use app-window, bookmark, columns-2, copy-x, languages, layers, panel-left, panel-top,
 * plus, printer, save, search and venetian-mask from the list above. Right to left, browser.css turns round only the
 * ones that point: undo-2 and redo-2 (and panel-left, above). Sorted by name.
 */
for (const name of [
  'arrow-left-right', // Swap text or page direction
  'clipboard-paste', // Paste, paste without formatting
  'code-xml', // View page source, view selection source
  'copy', // Copy, copy image, duplicate tab
  'eye', // Preview link, reveal password
  'folder-plus', // Add tab to a new group (groups are folders in the sidebar)
  'image', // Open image in new tab
  'info', // View image info
  'link', // Copy link, copy image or media link, copy link to highlight
  'list-checks', // Select all tabs
  'mail', // Email image, copy email address
  'maximize', // Video full screen
  'moon', // Unload tab
  'move', // Move tab
  'paintbrush', // Customize toolbar
  'pause', // Pause media
  'phone', // Copy phone number
  'picture-in-picture-2', // Watch in picture-in-picture
  'pin', // Pin tab
  'pin-off', // Unpin tab
  'play', // Play media, play tab
  'redo-2', // Redo; mirrored right to left
  'rotate-cw', // Reload tab, reload selected tab, reload image
  'scan', // Take screenshot
  'scan-text', // Copy text from image
  'scissors', // Cut
  'square-dashed-mouse-pointer', // Inspect
  'square-dashed-text', // Select all
  'star', // Bookmark link, bookmark tab
  'trash', // Delete
  'undo-2', // Undo, reopen closed tab; mirrored right to left
  'volume-2', // Unmute media
  'volume-x', // Mute tab, mute media
  'x', // Close tab
]) {
  ICONS[`${FEATURE_ICONS}/${name}.svg`] = name;
}

/**
 * The home page's icons (homepage/, the new tab's blocks), in currentColor for CSS masks: the customise button, the
 * privacy card, the weather conditions, the picture's info button, the qibla needle, the Shortcuts and News
 * switches' chevron, and the search engine button's fallback icon and its menu's check. Sorted by name.
 */
const HOME_ICONS = [
  'check',
  'chevron-down',
  'cloud',
  'cloud-fog',
  'cloud-lightning',
  'cloud-moon',
  'cloud-rain',
  'cloud-snow',
  'cloud-sun',
  'info',
  'moon',
  'navigation-2',
  'search',
  'settings',
  'shield-check',
  'shield-exclamation-point',
  'shield-off',
  'sun',
];


/**
 * Icons for the tab layouts (tabs/), new files in Firefox's tree that tabs/jar.mn registers. Spaces show the
 * container icon Firefox stores for them, drawn with the Saqr Icon beside it here (tabs/SadimTabsModel.sys.mjs).
 * None points a direction, so none mirrors. Sorted by name.
 */
const TABS_ICONS = 'browser/themes/shared/sadim/tabs';
for (const name of [
  'apple', // Space icon: Firefox's "fruit"
  'briefcase', // Space icon: "briefcase"
  'circle', // Space icon: "circle"
  'circle-dollar-sign', // Space icon: "dollar"
  'fence', // Space icon: "fence"
  'fingerprint-pattern', // Space icon: "fingerprint"
  'folder', // A collapsed tab group in the sidebar
  'folder-open', // An open tab group in the sidebar
  'gift', // Space icon: "gift"
  'house', // The main space
  'layers', // The Tab groups toolbar button: open and saved groups
  'loader-circle', // A loading tab, still (tabs.css), where Firefox animates dots
  'paw-print', // Space icon: "pet"
  'plane', // Space icon: "vacation"
  'plus', // Add a space
  'shopping-cart', // Space icon: "cart"
  'sofa', // Space icon: "chill"
  'trees', // Space icon: "tree"
  'utensils', // Space icon: "food"
  'volume-2', // The list of all tabs: a tab playing sound
  'volume-x', // The list of all tabs: a muted tab
  'x', // Close the chosen side of a split view
]) {
  ICONS[`${TABS_ICONS}/${name}.svg`] = name;
}
async function get(path) {
  const res = await fetch(`${RAW}/${path}`);
  if (!res.ok) throw new Error(`Saqr Icons ${COMMIT.slice(0, 7)} has no ${path} (HTTP ${res.status})`);
  return res;
}

function inner(svg, name) {
  const m = /<svg\b[^>]*>([\s\S]*?)<\/svg>/.exec(svg);
  if (!m) throw new Error(`${name}.svg is not an SVG`);
  const body = m[1].replace(/\s*\n\s*/g, '').trim();
  if (/<script|on[a-z]+=/i.test(body)) throw new Error(`${name}.svg contains script`);
  return body;
}

const catalogue = await (await get('metadata/icons.json')).json();
const outline = new Map(catalogue.filter((i) => i.style === 'outline').map((i) => [i.id, i]));
/**
 * The Windows installer and uninstaller window's icons (packaging/windows/installer/), written as one script that
 * the window's page reads: it runs in Windows' MSHTML, which draws inline SVG in currentColor. None points a
 * direction, so none mirrors. Sorted by name.
 */
const INSTALLER_ICONS = [
  'app-window', // Shortcuts row; the uninstaller's "Sadim and its files" row
  'bookmark', // The uninstaller's browsing data row
  'check', // A finished step
  'chevron-down', // Details, folded
  'circle-exclamation-point', // The installer could not finish
  'folder', // The folder row
  'hard-drive', // Not enough space
  'mouse-pointer-click', // The uninstaller's shortcuts row
  'shield-check', // "The installer sends nothing"
  'triangle-exclamation-point', // Deleting browsing data cannot be undone; close Sadim first
  'user', // For you only
];
const names = [...new Set([...Object.values(ICONS), ...Object.values(ILLUSTRATIONS).map(([n]) => n), ...ADDON_ICONS, ...HOME_ICONS, ...INSTALLER_ICONS])].sort();
const unknown = names.filter((n) => !outline.has(n));
if (unknown.length) throw new Error(`not in the Saqr Icons catalogue: ${unknown.join(', ')}`);

const bodies = new Map(
  await Promise.all(names.map(async (n) => [n, inner(await (await get(`icons/${outline.get(n).file}`)).text(), n)])),
);

// Start clean, except Sadim's hand-written theme files under any sadim/ folder.
for (const entry of await readdir(OUTPUT, { recursive: true, withFileTypes: true }).catch(() => [])) {
  const file = resolve(entry.parentPath, entry.name);
  if (entry.isFile() && !file.split('/').includes('sadim')) await rm(file);
}
// The feature and tab layout icon folders are this script's, so they are rewritten whole.
await rm(resolve(OUTPUT, FEATURE_ICONS), { recursive: true, force: true });
await rm(resolve(OUTPUT, TABS_ICONS), { recursive: true, force: true });
for (const [path, name] of Object.entries(ICONS)) {
  const size = Number(/-(12|16|20|24)\.svg$/.exec(path)?.[1] ?? 16);
  const paint = FALLBACK.has(path) ? 'context-fill light-dark(black, white)' : 'context-fill';
  const fill = FILLED.has(path) ? paint : 'none';
  const own = path.startsWith(FEATURE_ICONS) || path.startsWith(TABS_ICONS);
  const role = own ? `for Sadim's ${path}` : `replacing Firefox's ${path}`;
  const out = `<!-- Saqr Icons "${name}" at ${COMMIT.slice(0, 7)}, ${role}.
   - Generated by scripts/sync-icons.mjs. Do not edit by hand.
   - Icons provided by Saqr Icons (https://icons.sqr.workers.dev/), based on Lucide (https://lucide.dev/).
   - Licensed under CC BY 4.0 and ISC. See docs/ICON-LICENSES.md. -->
<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 24 24" fill="${fill}" stroke="${paint}" stroke-opacity="context-fill-opacity" stroke-width="1.75" stroke-linecap="square" stroke-linejoin="miter">${bodies.get(name).replaceAll('currentColor', 'context-fill')}</svg>
`;
  const file = resolve(OUTPUT, path);
  await mkdir(dirname(file), { recursive: true });
  await writeFile(file, out);
}
// Steel #3a5a7a and violet #6c4f98 (the mark's colours) on a light page; #899caf and #a795c1, the same hues lifted,
// on a dark one (theme/toolkit/themes/shared/sadim/tokens.css).
for (const [path, [name, width, height]] of Object.entries(ILLUSTRATIONS)) {
  const out = `<!-- Saqr Icons "${name}" at ${COMMIT.slice(0, 7)}, replacing Firefox's illustration ${path}.
   - Generated by scripts/sync-icons.mjs. Do not edit by hand.
   - Icons provided by Saqr Icons (https://icons.sqr.workers.dev/), based on Lucide (https://lucide.dev/).
   - Licensed under CC BY 4.0 and ISC. See docs/ICON-LICENSES.md. -->
<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 24 24" fill="none" stroke="#3a5a7a" stroke-width="1.75" stroke-linecap="square" stroke-linejoin="miter"><style>svg > :not(style):not(:nth-child(2)) { stroke: #6c4f98 } @media (prefers-color-scheme: dark) { svg { stroke: #899caf } svg > :not(style):not(:nth-child(2)) { stroke: #a795c1 } }</style>${bodies.get(name).replaceAll('currentColor', '#3a5a7a')}</svg>
`;
  const file = resolve(OUTPUT, path);
  await mkdir(dirname(file), { recursive: true });
  await writeFile(file, out);
}
// The notices travel with the artwork: Saqr Tech's CC BY 4.0, Lucide's ISC and Feather's MIT.
for (const notice of ['LICENSE-CC-BY-4.0', 'LICENSE-LUCIDE', 'NOTICE']) {
  await writeFile(resolve(OUTPUT, notice), await (await get(notice)).text());
}
// The Wasl panel's icons, with the same notices. Its own files there (the Wasl mark, wasl.svg and wasl-16.svg) stay.
for (const entry of await readdir(ADDON_OUTPUT, { withFileTypes: true }).catch(() => [])) {
  if (entry.isFile() && !['wasl.svg', 'wasl-16.svg'].includes(entry.name)) await rm(resolve(ADDON_OUTPUT, entry.name));
}
await mkdir(ADDON_OUTPUT, { recursive: true });
for (const name of ADDON_ICONS) {
  await writeFile(
    resolve(ADDON_OUTPUT, `${name}.svg`),
    `<!-- Saqr Icons "${name}" at ${COMMIT.slice(0, 7)}, for the Wasl panel.
   - Generated by scripts/sync-icons.mjs. Do not edit by hand.
   - Icons provided by Saqr Icons (https://icons.sqr.workers.dev/), based on Lucide (https://lucide.dev/).
   - Licensed under CC BY 4.0 and ISC. See docs/ICON-LICENSES.md. -->
<svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="square" stroke-linejoin="miter">${bodies.get(name)}</svg>
`,
  );
}
for (const notice of ['LICENSE-CC-BY-4.0', 'LICENSE-LUCIDE', 'NOTICE']) {
  await writeFile(resolve(ADDON_OUTPUT, notice), await (await get(notice)).text());
}
console.log(`wrote ${ADDON_ICONS.length} icons to extensions/wasl/extension/icons/`);
// The home page's icons, with the same notices.
await rm(HOME_OUTPUT, { recursive: true, force: true });
await mkdir(HOME_OUTPUT, { recursive: true });
for (const name of HOME_ICONS) {
  await writeFile(
    resolve(HOME_OUTPUT, `${name}.svg`),
    `<!-- Saqr Icons "${name}" at ${COMMIT.slice(0, 7)}, for the home page.
   - Generated by scripts/sync-icons.mjs. Do not edit by hand.
   - Icons provided by Saqr Icons (https://icons.sqr.workers.dev/), based on Lucide (https://lucide.dev/).
   - Licensed under CC BY 4.0 and ISC. See docs/ICON-LICENSES.md. -->
<svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="square" stroke-linejoin="miter">${bodies.get(name)}</svg>
`,
  );
}
for (const notice of ['LICENSE-CC-BY-4.0', 'LICENSE-LUCIDE', 'NOTICE']) {
  await writeFile(resolve(HOME_OUTPUT, notice), await (await get(notice)).text());
}
console.log(`wrote ${HOME_ICONS.length} icons to homepage/lib/icons/`);
// The installer window's icons, one script with the same notice.
await writeFile(
  INSTALLER_OUTPUT,
  `// Saqr Icons at ${COMMIT.slice(0, 7)}, for the Windows installer and uninstaller window.
// Generated by scripts/sync-icons.mjs. Do not edit by hand.
// Icons provided by Saqr Icons (https://icons.sqr.workers.dev/), based on Lucide (https://lucide.dev/).
// Licensed under CC BY 4.0 and ISC. See docs/ICON-LICENSES.md.
var SADIM_ICONS = {
${INSTALLER_ICONS.map((name) => `  ${JSON.stringify(name)}: ${JSON.stringify(bodies.get(name))}`).join(',\n')}
};
`,
);
console.log(`wrote ${INSTALLER_ICONS.length} icons to packaging/windows/installer/sadim-icons.js`);
console.log(`wrote ${Object.keys(ICONS).length} files (${names.length} icons) from Saqr Icons ${COMMIT.slice(0, 7)} to theme/`);
