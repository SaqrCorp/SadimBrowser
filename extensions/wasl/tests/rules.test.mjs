// SPDX-License-Identifier: Apache-2.0
// The panel's rules (README "Rules the code keeps"; internal architecture notes sections 2, 4 and 5): a web page can never
// call the add-on, a page is read only when the user asks, browse mode's tools go to Wasl only while the user has
// it on and anything that changes a page waits for Run, the token and the sign-in's secrets stay in the background,
// and every string exists in English and Arabic. Run: node --test extensions/wasl/tests/
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { test } from 'node:test';

import { ERROR_KEYS } from '../extension/lib/errors.js';
import { isPanelSender } from '../extension/lib/guard.js';

const root = resolve(import.meta.dirname, '../extension');
const repo = resolve(import.meta.dirname, '../../..');
const read = (path) => readFileSync(resolve(root, path), 'utf8');
/** The file without comments, so a rule checks code, not prose about it. */
const code = (path) =>
  read(path)
    .replace(/\/\*[\s\S]*?\*\//g, '')
    .replace(/<!--[\s\S]*?-->/g, '')
    .replace(/^\s*\/\/.*$/gm, '');
const manifest = JSON.parse(read('manifest.json'));
const sources = readdirSync(root, { recursive: true })
  .filter((file) => /\.(js|html)$/.test(file))
  .map((file) => ({ file, text: code(file) }));
const background = code('background.js');
/** One function's source in background.js, from its declaration to the next top-level one. */
function fn(name) {
  const start = background.search(new RegExp(`^(async )?function ${name}\\(`, 'm'));
  assert.ok(start >= 0, `no function ${name}`);
  const rest = background.slice(start + 1);
  const next = rest.search(/^(async )?function |^browser\.|^const |^let /m);
  return background.slice(start, next === -1 ? undefined : start + 1 + next);
}
const count = (text, pattern) => (text.match(pattern) ?? []).length;

test('the manifest opens no channel from a page', () => {
  for (const key of ['content_scripts', 'externally_connectable', 'web_accessible_resources', 'user_scripts', 'content_security_policy']) {
    assert.equal(manifest[key], undefined, key);
  }
  assert.equal(manifest.manifest_version, 2);
  assert.equal(manifest.incognito, 'not_allowed');
  assert.deepEqual([...manifest.permissions].sort(), ['<all_urls>', 'menus', 'scripting', 'storage', 'tabs']);
  // One experiment, in the parent process only: the browser frame's hook for the page actions.
  assert.deepEqual(manifest.experiment_apis, {
    sadimWasl: {
      schema: 'api/schema.json',
      parent: { scopes: ['addon_parent'], script: 'api/parent.js', events: ['startup'], paths: [['sadimWasl']] },
    },
  });
  assert.equal(manifest.optional_permissions, undefined);
  assert.equal(manifest.browser_specific_settings.gecko.id, 'wasl@sadim');
  assert.equal(manifest.version, '2.0.0');
  assert.equal(manifest.background.type, 'module');
  // The panel is docked in Sadim's own sidebar (owner, 2026-12-21): no sidebar_action, and no popup either. Since
  // 2026-12-30 there is no browser_action at all either: the toolbar's button is Sadim's own
  // (features/SadimWaslPanel.sys.mjs, initButton), so this add-on has no toolbar door and nothing to route a click
  // from. The frame's togglePanel stays as the add-on's door to the box, and the box loads panel/panel.html itself.
  assert.equal(manifest.sidebar_action, undefined);
  assert.equal(manifest.browser_action, undefined);
  assert.equal(manifest.commands, undefined);
  assert.doesNotMatch(
    readFileSync(new URL('../extension/background.js', import.meta.url), 'utf8'),
    /browserAction/,
    'nothing in the add-on reaches for a toolbar action it no longer has'
  );
});

test("the toolbar's Wasl button is Sadim's own, not the add-on's", () => {
  // Until 2026-12-30 the door was the add-on's browser_action, placed by its own default_area (ExtensionActions falls
  // back to "menupanel" when the manifest is silent, which put it in the extensions panel on artifact fb92f5f). The
  // owner asked for a real button of Sadim's (2026-12-30): one that the toolbar's own ordering rule places beside
  // Sadim's menu, that tabs.css draws, and that shows whether the panel is open. So the manifest carries no action,
  // and a hidden action is not left behind for someone to find and re-place.
  assert.equal(manifest.browser_action, undefined);
  const panel = readFileSync(new URL('../../../features/SadimWaslPanel.sys.mjs', import.meta.url), 'utf8');
  assert.match(panel, /const BUTTON_ID = "sadim-wasl-button";/, 'the button has an id of Sadim\'s');
  assert.match(panel, /lazy\.CustomizableUI\.createWidget\(\{[\s\S]*?defaultArea: lazy\.CustomizableUI\.AREA_NAVBAR/, 'it is a toolbar widget in the nav-bar');
  assert.match(panel, /onCommand: event => this\.toggle\(event\.target\.ownerDocument\.defaultView\)/, 'its press runs the panel\'s own toggle');
});

test('the shortcut that opens the panel is Sadim\'s key, not the add-on\'s command', () => {
  // Ctrl+Alt+W is bound in the browser, beside the toolbar button and the panel's own close control, so the add-on
  // needs no command of its own: one shortcut, one owner, and no second binding to keep in step.
  assert.equal(manifest.commands, undefined);
  const tabs = readFileSync(new URL('../../../tabs/SadimTabs.sys.mjs', import.meta.url), 'utf8');
  assert.match(tabs, /key\.setAttribute\("key", "W"\);[\s\S]{0,200}?modifiers", "accel,alt"/, 'the browser binds Ctrl+Alt+W');
  assert.match(tabs, /key_sadimWaslPanel[\s\S]{0,400}?SadimWaslPanel\.toggle\(win\)/, 'and it opens the panel');
});

test('no code listens to other extensions or pages', () => {
  for (const { file, text } of sources) {
    for (const banned of ['onMessageExternal', 'onConnectExternal', "window.addEventListener('message'", 'addEventListener("message"', "postMessage('*'", 'runtime.onMessage']) {
      assert.ok(!text.includes(banned), `${file} uses ${banned}`);
    }
  }
});

test('the background answers only its own panel in the sidebar', () => {
  const panel = 'moz-extension://uuid/panel/panel.html';
  assert.ok(isPanelSender({ id: 'wasl@sadim', url: panel }, 'wasl@sadim', panel));
  assert.ok(isPanelSender({ id: 'wasl@sadim', url: `${panel}#x` }, 'wasl@sadim', panel));
  assert.ok(!isPanelSender({ id: 'wasl@sadim', url: panel, tab: { id: 1 } }, 'wasl@sadim', panel), 'from a tab');
  assert.ok(!isPanelSender({ id: 'other@x', url: panel }, 'wasl@sadim', panel), 'another add-on');
  assert.ok(!isPanelSender({ id: 'wasl@sadim', url: 'https://evil.example/' }, 'wasl@sadim', panel), 'a page');
  assert.ok(!isPanelSender({ id: 'wasl@sadim', url: 'moz-extension://uuid/background.html' }, 'wasl@sadim', panel));
  assert.ok(!isPanelSender(undefined, 'wasl@sadim', panel));
});

test('a page is read or changed in the background only, by a function and never a string of code', () => {
  const uses = sources.filter(({ text }) => /executeScript|tabs\.(query|update|goBack|remove|create)|insertCSS|captureVisibleTab|captureTab/.test(text));
  assert.deepEqual(uses.map(({ file }) => file), ['background.js']);
  assert.equal(count(background, /executeScript/g), 2);
  assert.ok(!/executeScript\(\{[^}]*\bcode\s*:/.test(background), 'no string code');
  assert.ok(!/tabs\.executeScript/.test(background));
  assert.ok(fn('readTab').includes('executeScript'));
  assert.ok(fn('inPage').includes('executeScript({ target: { tabId: tab.id }, func: pageTool, args: [op, args] })'));
  // tabs.update and goBack only as browse steps, after Run.
  assert.equal(count(background, /tabs\.update\(/g), 1);
  assert.equal(count(background, /tabs\.goBack\(/g), 1);
  assert.ok(fn('runTool').includes('tabs.update('));
  assert.ok(fn('runTool').includes('tabs.goBack('));
});

test('Attach, a suggestion and a page action read only on the user\'s request', () => {
  // readTab runs from the Attach request (and the suggestions, which use it) and from runAction.
  assert.equal(count(background, /readTab\(/g), 3);
  assert.equal(count(background, /return attach\(request\.windowId/g), 1);
  assert.equal(count(background, /runAction\(/g), 3);
  assert.match(background, /menus\.onClicked\.addListener\(\(info, tab\) => \{[\s\S]*?runAction\(info\.menuItemId, tab\.windowId, tab, info\.selectionText\)/);
  assert.match(background, /sadimWasl\?\.onAction\.addListener\(\(\{ action, windowId \}\) => runAction\(action, windowId\)\)/);
  assert.match(fn('readTab'), /isAttachable\(tab\.url\)/);
  assert.match(fn('readTab'), /auth\.isConnectPage\(tab\.url, server\)/);
});

test('app tools go to Wasl only while the user has browse mode on for this chat', () => {
  // One place adds them, behind the per-chat switch; nothing else names appTools.
  assert.equal(count(background, /appTools/g), 1);
  assert.match(fn('chat'), /const browse = isBrowsing\(ctx, request\.chatId\);[\s\S]*if \(browse\) base\.appTools = APP_TOOLS;/);
  assert.match(fn('isBrowsing'), /ctx\.browse\.chatId === chatId/);
  // The switch is per panel: a new panel starts off, and closing it turns it off.
  assert.match(background, /const ctx = \{ runs: new Map\(\), browse: null, lastRead: null, closed: false \};/);
  assert.match(background, /onDisconnect\.addListener\(\(\) => \{[\s\S]*?ctx\.browse = null;/);
  // A tool call in a chat without browse mode, or after it was switched off, never runs.
  assert.match(fn('chat'), /if \(!browse\) throw waslError\('bad_response'/);
  assert.match(fn('chat'), /if \(!isBrowsing\(ctx, request\.chatId\)\) throw waslError\('browse_off'/);
  assert.match(fn('chat'), /APP_TOOL_LIMITS\.steps\) throw waslError\('too_many_steps'/);
});

test('a step that changes anything waits for Run; only the two reading steps run without it', () => {
  const step = fn('runStep');
  const press = step.indexOf('if (needsPress(checked.name))');
  const wait = step.indexOf('await waitForPress(run, call.stepId)');
  const runs = step.indexOf('runTool(checked');
  assert.ok(press > 0 && wait > press && runs > wait, 'needsPress, then waitForPress, then runTool');
  assert.equal(count(background, /runTool\(/g), 2, 'runTool is called from runStep only');
  assert.equal(count(background, /runStep\(/g), 2, 'runStep is called from chat only');
  assert.match(step, /if \(!pressed\) \{[\s\S]*?failureOutput\('skipped'\)/);
  // The panel's answer counts only for the step that waits.
  assert.match(background, /if \(waiting && waiting\.stepId === request\.stepId\) waiting\.resolve\(request\.run === true\);/);
  const browse = read('lib/browse.js');
  assert.match(browse, /export const READ_TOOLS = new Set\(\['app_read_page', 'app_find_on_page'\]\);/);
  assert.match(browse, /export function needsPress\(name\) \{\n\s*return !READ_TOOLS\.has\(name\);/);
});

test('page code runs only in web pages, never on Wasl\'s connect pages or the sign-in tab', () => {
  const tool = fn('runTool');
  assert.ok(tool.indexOf('if (!isBrowsable(tab, server))') < tool.indexOf('inPage('), 'checked before any page code');
  assert.match(tool, /connecting && tab\.id === connecting\.tabId/);
  assert.match(tool, /auth\.isConnectPage\(tab\.url \?\? '', server\)/);
  const browse = code('lib/browse.js');
  assert.match(browse, /if \(!tab \|\| tab\.incognito\) return false;/);
  assert.match(browse, /url\.protocol !== 'http:' && url\.protocol !== 'https:'/);
});

test('the page code never types a password, never sends a form with a password or payment field, never opens a file picker', () => {
  const page = code('lib/page.js');
  assert.match(page, /if \(type === 'password'\) return 'password field';/);
  assert.match(page, /if \(kind === 'password field' \|\| isSensitiveField\(el\)\) return fail\(kind === 'password field' \? 'password' : 'sensitive_form'\);/);
  assert.match(page, /if \(sensitiveForm\(form\)\) return fail\('sensitive_form'\);/);
  assert.match(page, /if \(submits && sensitiveForm\(formOf\(el\)\)\) return fail\('sensitive_form'\);/);
  assert.match(page, /if \(kind === 'file field'\) return fail\('file_input'\);/);
  assert.match(page, /cc-\|current-password\|new-password\|one-time-code/);
  // The one place a value is read is a button input's own label.
  assert.equal(count(page, /\bel\.value\b/g), 2, 'el.value: a button label, and the typed text');
  assert.match(page, /if \(!text && kind === 'button' && tagOf\(el\) === 'input'\) text = el\.value \|\| '';/);
});

test('the token and the sign-in secrets stay in the background, and go only to the Wasl address', () => {
  // The view the panel gets names who is signed in, never the token, verifier or state.
  assert.match(fn('view'), /const connection = session \? \{ email: session\.email \?\? '', name: session\.name \?\? '' \} : null;/);
  assert.ok(!/token|verifier|state\.state/.test(fn('view')));
  // The verifier and state live in the in-memory flow only.
  assert.ok(!/storage\.(local|session|sync)\.set\([^)]*(verifier|state:)/.test(background));
  assert.equal(count(background, /storage\.session/g), 0);
  // Every request is to the server the session belongs to, through client.js (no cookies, no redirects).
  assert.equal(count(background, /\bfetch\(/g), 1);
  assert.match(background, /const fetchFn = \(\.\.\.args\) => fetch\(\.\.\.args\);/);
  const client = code('lib/client.js');
  assert.match(client, /credentials: 'omit',/);
  assert.match(client, /redirect: 'manual',/);
  // The sign-in reads only its own tab's address, and only a done page on Wasl's or Saqr ID's address.
  assert.match(fn('startConnect'), /if \(connecting !== flow \|\| tabId !== flow\.tabId\) return;/);
  assert.match(fn('startConnect'), /browser\.tabs\.onUpdated\.addListener\(onUpdated, \{ tabId: tab\.id, properties: \['url'\] \}\);/);
  const auth = code('lib/auth.js');
  assert.match(auth, /return doneOrigins\(server\)\.some\(\(origin\) => url\.startsWith\(`\$\{origin\}\/connect\/done#`\)\);/);
  assert.match(auth, /return server === DEFAULT_SERVER \? \[DEFAULT_SERVER, SAQR_ID_ORIGIN\] : \[server\];/);
});

test('Saqr ID for the whole browser: the frame gets a name and an email, and nothing signs in from a private window', () => {
  // The frame hears only who is signed in, through one function.
  assert.match(fn('report'), /setAccount\(session \? \{ email: session\.email \?\? '', name: session\.name \?\? '' \} : null\)/);
  assert.equal(count(background, /setAccount\(/g), 1);
  assert.equal(count(background, /report\(/g), 3, 'report() is called from saveSession and at start only');
  // A Saqr ID tab opens only in a window the add-on can see and that is not private.
  assert.match(fn('normalWindow'), /if \(!win \|\| win\.incognito\) throw waslError\(/);
  const start = fn('startConnect');
  assert.ok(start.indexOf('await normalWindow(windowId)') < start.indexOf('tabs.create('), 'checked before the tab opens');
  assert.match(fn('accountRequest'), /tabs\.create\(\{ url: auth\.signOutPageUrl\(\), \.\.\.\(await normalWindow\(windowId\)\) \}\)/);
  // The frame's side names no private window and hears no page.
  const parent = code('api/parent.js');
  assert.match(parent, /if \(win && lazy\.PrivateBrowsingUtils\.isWindowPrivate\(win\)\) return false;/);
  const saqrId = readFileSync(resolve(repo, 'features/SadimSaqrId.sys.mjs'), 'utf8');
  assert.match(saqrId, /if \(lazy\.PrivateBrowsingUtils\.permanentPrivateBrowsing\) \{\n\s*return null;/);
  assert.match(saqrId, /return lazy\.PrivateBrowsingUtils\.isWindowPrivate\(win\) \? null : win;/);
  assert.match(saqrId, /return lazy\.BrowserWindowTracker\.getTopWindow\(\{ private: false \}\);/);
  assert.ok(!/addMessageListener|registerWindowActor|RPMAddMessageListener|exportFunction|token/.test(saqrId.replace(/\/\*[\s\S]*?\*\//g, '')));
  // The panel in a private window: the add-on never runs there, so the browser's sign-in never reaches one.
  assert.equal(manifest.incognito, 'not_allowed');
});

test('no password, second factor or guest sign-in is left', () => {
  for (const { file, text } of sources) {
    for (const gone of ['type="password"', 'secondFactor', 'startGuest', '/api/auth/login', '/api/guest', 'identitytoolkit', 'turnstile']) {
      assert.ok(!text.toLowerCase().includes(gone.toLowerCase()), `${file} still has ${gone}`);
    }
  }
});

test('the frame hook lives on browser windows only and returns nothing to its caller', () => {
  const parent = code('api/parent.js');
  assert.match(parent, /win\.SadimWasl = Object\.freeze\(/);
  assert.ok(!/Services\.(obs|mm|ppmm)|MessageManager|JSWindowActor|addMessageListener|contentWindow|wrappedJSObject/.test(parent));
  assert.match(parent, /fire\.async\(\{ action, windowId \}\)/);
  // No hook in private windows, where the add-on does not run (manifest.json "incognito": "not_allowed").
  assert.equal(JSON.parse(read('manifest.json')).incognito, 'not_allowed');
  assert.match(parent, /win\.SadimWasl \|\| lazy\.PrivateBrowsingUtils\.isWindowPrivate\(win\)\) return;/);
  const schema = JSON.parse(read('api/schema.json'));
  assert.deepEqual(schema.map((ns) => ns.namespace), ['sadimWasl']);
  assert.deepEqual(schema[0].events.map((e) => e.name), ['onAction', 'onAccountRequest']);
  // The one call into the frame tells it a Saqr ID's name and email, or null; no other field passes the schema.
  // Two calls: the Saqr ID the frame shows, and the panel the button toggles.
  assert.deepEqual(schema[0].functions.map((f) => f.name), ['setAccount', 'togglePanel']);
  const [account] = schema[0].functions[0].parameters;
  assert.deepEqual(account.choices.map((c) => c.type), ['object', 'null']);
  assert.deepEqual(Object.keys(account.choices[0].properties).sort(), ['email', 'name']);
  assert.equal(account.choices[0].additionalProperties, undefined);
  assert.match(parent, /setAccount\(account\) \{\n\s*saqrId\(\)\?\.setAccount\(account \?\? null\);\n\s*\},/);
});

test('the panel never touches the network, the token, a tab or a page', () => {
  for (const file of ['panel/panel.js', 'panel/panel.html']) {
    const text = code(file);
    for (const banned of ['fetch(', 'XMLHttpRequest', 'WebSocket', 'token', 'verifier', 'storage.', 'scripting', 'tabs.', 'innerHTML', 'insertAdjacentHTML', 'eval(']) {
      assert.ok(!text.includes(banned), `${file} uses ${banned}`);
    }
  }
  assert.match(read('panel/panel.html'), /connect-src 'none'/);
});

test('the lib modules use no browser API, so tests can run them', () => {
  for (const file of readdirSync(resolve(root, 'lib'))) assert.ok(!read(`lib/${file}`).includes('browser.'), file);
});

test('the panel is drawn as the sidebar\'s pages: its tone, Firefox\'s shapes, steel focus, reduced motion', () => {
  const css = read('panel/panel.css').replace(/\/\*[\s\S]*?\*\//g, '');
  assert.ok(!/(^|[\s;{])(margin|padding|border)-(left|right|top|bottom)\s*:/m.test(css), 'logical properties only');
  assert.ok(!/(^|[\s;{])(left|right|top|bottom)\s*:/m.test(css), 'logical insets only');
  assert.ok(!/text-align:\s*(left|right)/.test(css));
  assert.ok(!/gradient\(/.test(css), 'no gradients');
  assert.ok(!/(^|[\s;{])border(-block|-inline)?(-start|-end)?\s*:\s*1px solid var/m.test(css), 'no dividing lines');
  // The sidebar's tone (Sadim's --sadim-deck), so Firefox's panel header and the page are one surface: SadimBrowser
  // #128's answer to the owner's "the side panel has broken layout" (2026-12-18).
  assert.match(css, /--page: light-dark\(#f4f3f8, #1e1e2a\);/);
  // docs/DESIGN.md, Shapes: cards 24 px, menus and notification bars 12 px, controls, fields and rows Firefox's 8 px,
  // inside a card too; no pill (SadimBrowser #128).
  assert.match(css, /--radius-sm: 8px;[\s\S]*--radius-md: 12px;[\s\S]*--radius-card: 24px;/);
  const radius = (selector) => css.match(new RegExp(`(^|\\n)${selector} \\{[^}]*border-radius: var\\(--radius-([a-z]+)\\);`))?.[2];
  for (const card of ['\\.view\\.card', '\\.step\\[data-status="ask"\\]', '\\.chip']) assert.equal(radius(card), 'card', card);
  for (const panel of ['\\.menu', '\\.notice']) assert.equal(radius(panel), 'md', panel);
  for (const control of ['button', 'input', '\\.message\\.user', '\\.composer-box']) assert.equal(radius(control), 'sm', control);
  assert.ok(!/radius-(lg|xl|pill)|999px/.test(css), 'no pill radius');
  assert.ok(!/\.pill\b/.test(css) && !read('panel/panel.html').includes('class="pill"'), 'no pill buttons');
  // Firefox's header names the panel: the page's own row has no mark and is gone when it has nothing to show.
  assert.ok(!/<header class="bar">\s*<img/.test(read('panel/panel.html')), 'no second title in the page');
  assert.match(css, /\.bar:not\(:has\(> :not\(\[hidden\], \.spacer\)\)\) \{\n\s*display: none;/);
  // Content starts under the header, never centred in the panel's height.
  assert.ok(!/margin-block:\s*auto/.test(css), 'no view centred in the height');
  // Steel fills the primary button and draws focus, as everywhere in Sadim; gold stays on Wasl's own marks.
  assert.match(css, /\.primary \{\n\s*background: var\(--primary\);/);
  assert.match(css, /--primary: light-dark\(#3a5a7a, #899caf\);/);
  assert.match(css, /\.send \{[^}]*background: var\(--gold\);/);
  assert.match(css, /@media \(prefers-reduced-motion: reduce\)/);
  assert.match(css, /:root:lang\(ar\) \{[\s\S]*?--text-read: 17px;[\s\S]*?--leading-read: 1\.8;/);
  assert.match(css, /@media \(pointer: coarse\)/);
  assert.match(css, /light-dark\(/);
  assert.match(css, /:focus-visible \{\n\s*outline: 2px solid var\(--focus\);/);
  assert.match(css, /--focus: light-dark\(#3a5a7a, #899caf\);/);
});

test('every string exists in English and Arabic, in house style', () => {
  const en = JSON.parse(read('_locales/en/messages.json'));
  const ar = JSON.parse(read('_locales/ar/messages.json'));
  assert.deepEqual(Object.keys(ar).sort(), Object.keys(en).sort());
  const panel = code('panel/panel.js');
  /** Keys the code asks for by name: t('key'), data-i18n, getMessage and the manifest. */
  const named = new Set([
    ...[...read('panel/panel.html').matchAll(/data-i18n(?:-label|-placeholder)?="([^"]+)"/g)].map((m) => m[1]),
    ...[...panel.matchAll(/\bt\('([A-Za-z]+)'/g)].map((m) => m[1]),
    ...[...read('background.js').matchAll(/getMessage\('([A-Za-z]+)'/g)].map((m) => m[1]),
    ...[...read('manifest.json').matchAll(/__MSG_([A-Za-z]+)__/g)].map((m) => m[1]),
    ...Object.values(ERROR_KEYS),
    'errUnknown',
  ]);
  for (const key of named) assert.ok(en[key], `missing ${key}`);
  // Keys from the panel's tables (status words, scroll words, reasons) appear in it as quoted names.
  const quoted = new Set([...panel.matchAll(/'([a-z][A-Za-z]+)'/g)].map((m) => m[1]));
  for (const key of Object.keys(en)) assert.ok(named.has(key) || quoted.has(key), `unused ${key}`);
  for (const [key, { message, placeholders }] of Object.entries(en)) {
    const names = [...message.matchAll(/\$([A-Z]+)\$/g)].map((m) => m[1]).sort();
    assert.deepEqual([...ar[key].message.matchAll(/\$([A-Z]+)\$/g)].map((m) => m[1]).sort(), names, `${key}: placeholders`);
    assert.deepEqual(Object.keys(placeholders ?? {}).sort(), [...new Set(names)].sort(), `${key}: placeholder list`);
    assert.deepEqual(ar[key].placeholders, placeholders, `${key}: same placeholders`);
  }
  for (const [key, { message }] of [...Object.entries(en), ...Object.entries(ar)]) {
    assert.ok(!/[\u2013\u2014]/.test(message), `${key} has a dash`);
    assert.ok(!/لسان|ألسنة/.test(message), `${key} calls a tab «لسان»`);
    assert.ok(!/Firefox|Mozilla|Chrome|ChatGPT|Claude|Gemini|Copilot/.test(message), `${key} names another product`);
  }
  for (const [key, { message }] of Object.entries(ar)) {
    assert.ok(!/\b(tab|page|Wasl|the)\b/i.test(message.replace(/https?:\/\/\S+/g, '')), `${key}: English left in Arabic`);
  }
});

test('the 16 px Wasl mark is the theme copy, and every panel icon is a generated Saqr Icon', () => {
  assert.equal(read('icons/wasl-16.svg'), readFileSync(resolve(repo, 'theme/browser/themes/shared/sadim/wasl.svg'), 'utf8'));
  const sync = readFileSync(resolve(repo, 'scripts/sync-icons.mjs'), 'utf8');
  const listed = JSON.parse(/const ADDON_ICONS = (\[[^\]]*\])/.exec(sync)[1].replaceAll("'", '"'));
  const used = new Set(
    [
      ...read('panel/panel.html').matchAll(/data-icon="([^"]+)"/g),
      ...read('panel/panel.js').matchAll(/dataset\.icon = '([^']+)'/g),
      ...read('panel/panel.js').matchAll(/'(loader|info|file-text)'/g),
    ].map((m) => m[1]),
  );
  for (const name of used) {
    assert.ok(listed.includes(name), `${name} is not in ADDON_ICONS`);
    assert.match(read(`icons/${name}.svg`), /Saqr Icons/);
    assert.match(read('panel/panel.css'), new RegExp(`\\[data-icon="${name}"\\]`));
  }
});

test('the panel takes its window from the URL the frame opens it with', () => {
  // The box's browser element is a content browser, so the page gets the content-script API and has no
  // browser.windows to ask (build 153.9.0.1a0, 2026-12-22: panel.js threw on browser.windows.getCurrent and the
  // panel never painted). The frame owns the box and knows the window, so it passes the id in the page's URL.
  const panel = read('panel/panel.js');
  assert.match(panel, /new URLSearchParams\(location\.search\)\.get\('windowId'\)/);
  assert.match(panel, /Number\.isSafeInteger\(given\) && given > 0/);
  // Asking stays the fallback, for a page opened on its own.
  assert.match(panel, /await browser\.windows\.getCurrent\(\)/);
});
