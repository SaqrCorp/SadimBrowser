// SPDX-License-Identifier: Apache-2.0
// The panel's rules (docs/ARCHITECTURE.md sections 2 and 4): a web page can never call the add-on, a page is
// read only when the user attaches it, the token stays in the background, and every string exists in English
// and Arabic. Run: node --test extensions/wasl/tests/
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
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
  assert.match(manifest.version, /^\d+\.\d+\.\d+$/);
  assert.equal(manifest.background.type, 'module');
  assert.equal(manifest.sidebar_action.default_panel, 'panel/panel.html');
});

test('no code listens to other extensions or pages', () => {
  for (const { file, text } of sources) {
    for (const banned of ['onMessageExternal', 'onConnectExternal', 'window.addEventListener(\'message\'', 'addEventListener("message"', 'postMessage(\'*\'', 'runtime.onMessage']) {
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

test('a page is read in one place only, and only when the user asks', () => {
  const uses = sources.filter(({ text }) => /executeScript|tabs\.query|insertCSS|captureVisibleTab|captureTab/.test(text));
  assert.deepEqual(uses.map(({ file }) => file), ['background.js']);
  const background = code('background.js');
  assert.equal(background.match(/executeScript/g).length, 1);
  assert.equal(background.match(/tabs\.query/g).length, 1);
  const readTab = background.slice(background.indexOf('async function readTab('), background.indexOf('async function attach('));
  assert.ok(readTab.includes('executeScript'));
  // readTab runs from the Attach request and from runAction; runAction from a menu click or the frame's hook.
  assert.equal(background.match(/readTab\(/g).length, 3);
  assert.equal(background.match(/attach\(request\.windowId\)/g).length, 1);
  assert.equal(background.match(/runAction\(/g).length, 3);
  assert.match(background, /menus\.onClicked\.addListener\(\(info, tab\) => \{[\s\S]*?runAction\(info\.menuItemId, tab\.windowId, tab, info\.selectionText\)/);
  assert.match(background, /sadimWasl\?\.onAction\.addListener\(\(\{ action, windowId \}\) => runAction\(action, windowId\)\)/);
});

test('the frame hook lives on browser windows only and returns nothing to its caller', () => {
  const parent = code('api/parent.js');
  assert.match(parent, /win\.SadimWasl = Object\.freeze\(/);
  assert.ok(!/Services\.(obs|mm|ppmm)|MessageManager|JSWindowActor|addMessageListener|contentWindow|wrappedJSObject/.test(parent));
  assert.match(parent, /fire\.async\(\{ action, windowId \}\)/);
  const schema = JSON.parse(read('api/schema.json'));
  assert.deepEqual(schema.map((ns) => ns.namespace), ['sadimWasl']);
  assert.equal(schema[0].functions, undefined, 'the add-on calls nothing in the frame');
});

test('the panel never touches the network, the token or a page', () => {
  for (const file of ['panel/panel.js', 'panel/panel.html']) {
    const text = code(file);
    for (const banned of ['fetch(', 'XMLHttpRequest', 'WebSocket', 'token', 'storage.', 'scripting', 'innerHTML', 'insertAdjacentHTML', 'eval(']) {
      assert.ok(!text.includes(banned), `${file} uses ${banned}`);
    }
  }
  assert.match(read('panel/panel.html'), /connect-src 'none'/);
});

test('the lib modules use no browser API, so tests can run them', () => {
  for (const file of readdirSync(resolve(root, 'lib'))) assert.ok(!read(`lib/${file}`).includes('browser.'), file);
});

test('every string exists in English and Arabic, in house style', () => {
  const en = JSON.parse(read('_locales/en/messages.json'));
  const ar = JSON.parse(read('_locales/ar/messages.json'));
  assert.deepEqual(Object.keys(ar).sort(), Object.keys(en).sort());
  const used = new Set([
    ...[...read('panel/panel.html').matchAll(/data-i18n(?:-label|-placeholder)?="([^"]+)"/g)].map((m) => m[1]),
    ...[...read('panel/panel.js').matchAll(/\bt\('([A-Za-z]+)'/g)].map((m) => m[1]),
    ...[...read('background.js').matchAll(/getMessage\('([A-Za-z]+)'/g)].map((m) => m[1]),
    ...[...read('manifest.json').matchAll(/__MSG_([A-Za-z]+)__/g)].map((m) => m[1]),
    ...Object.values(ERROR_KEYS),
    'errUnknown',
  ]);
  for (const key of used) assert.ok(en[key], `missing ${key}`);
  for (const key of Object.keys(en)) assert.ok(used.has(key), `unused ${key}`);
  for (const [key, { message }] of [...Object.entries(en), ...Object.entries(ar)]) {
    assert.ok(!/[\u2013\u2014]/.test(message), `${key} has a dash`);
    assert.ok(!/لسان|ألسنة/.test(message), `${key} calls a tab «لسان»`);
    assert.ok(!/Firefox|Mozilla/.test(message), `${key} names Mozilla`);
  }
  for (const [key, { message }] of Object.entries(ar)) {
    assert.ok(!/\b(tab|page|Wasl|the)\b/i.test(message.replace(/https?:\/\/\S+/g, '')), `${key}: English left in Arabic`);
  }
});

test('the 16 px Wasl mark is the theme copy, and every panel icon is a generated Saqr Icon', () => {
  assert.equal(read('icons/wasl-16.svg'), readFileSync(resolve(repo, 'theme/browser/themes/shared/sadim/wasl.svg'), 'utf8'));
  const sync = readFileSync(resolve(repo, 'scripts/sync-icons.mjs'), 'utf8');
  const listed = JSON.parse(/const ADDON_ICONS = (\[[^\]]*\])/.exec(sync)[1].replaceAll("'", '"'));
  const used = new Set([...read('panel/panel.html').matchAll(/data-icon="([^"]+)"/g), ...read('panel/panel.js').matchAll(/dataset\.icon = '([^']+)'/g)].map((m) => m[1]));
  for (const name of used) {
    assert.ok(listed.includes(name), `${name} is not in ADDON_ICONS`);
    assert.match(read(`icons/${name}.svg`), /Saqr Icons/);
    assert.match(read('panel/panel.css'), new RegExp(`\\[data-icon="${name}"\\]`));
  }
});
