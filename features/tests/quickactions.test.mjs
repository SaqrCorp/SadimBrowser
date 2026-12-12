// This Source Code Form is subject to the terms of the Mozilla Public
// License, v. 2.0. If a copy of the MPL was not distributed with this
// file, You can obtain one at http://mozilla.org/MPL/2.0/.

// Run: node --test features/tests/
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { stubs, prefs } from './shim.mjs';

const { ACTIONS, REMOVED_ACTIONS, SadimQuickActions, availableActions, commandWords, hook, pageHasSelection } = await import(
  '../SadimQuickActions.sys.mjs'
);

const repo = resolve(import.meta.dirname, '../..');

/** Message ids and values of a Fluent file (top-level values only; attributes as id.attr). */
function fluent(locale) {
  const messages = new Map();
  let current = null;
  for (const line of readFileSync(resolve(repo, `features/locales/${locale}/features.ftl`), 'utf8').split('\n')) {
    let m = /^([a-z][a-z0-9-]*) =\s*(.*)$/.exec(line);
    if (m) {
      current = m[1];
      messages.set(current, m[2]);
      continue;
    }
    m = /^\s+\.([a-z]+) = (.*)$/.exec(line);
    if (m && current) messages.set(`${current}.${m[1]}`, m[2]);
  }
  return messages;
}

function fakeProvider(existing = ['help', 'labs', 'settings']) {
  const actions = new Map(existing.map((key) => [key, { commands: [key] }]));
  return {
    actions,
    getAction: (key) => actions.get(key),
    addAction: (key, def) => actions.set(key, def),
    removeAction: (key) => actions.delete(key),
  };
}

test('commandWords reads a -cmd- message the way Firefox does', () => {
  assert.deepEqual(commandWords(' Split, split view ,, Side by side, split'), ['split', 'split view', 'side by side']);
  assert.deepEqual(commandWords('تور, Tor'), ['تور', 'tor']);
  assert.deepEqual(commandWords(undefined), []);
});

test('hook finds a window hook only when it has the method', () => {
  const run = () => {};
  assert.equal(hook({ SadimWasl: { run } }, 'SadimWasl', 'run').run, run);
  assert.equal(hook({ SadimWasl: {} }, 'SadimWasl', 'run'), null);
  assert.equal(hook({}, 'SadimWasl', 'run'), null);
  assert.equal(hook(null, 'SadimWasl', 'run'), null);
});

test('Wasl actions appear only once a window has their hook', () => {
  const base = availableActions([{}]);
  assert.ok(!base.some((key) => key.startsWith('sadim-wasl-')));
  const withWasl = availableActions([{}, { SadimWasl: { run() {} } }]);
  assert.deepEqual(
    withWasl.filter((key) => key.startsWith('sadim-wasl-')),
    ['sadim-wasl-summarise', 'sadim-wasl-translate-selection', 'sadim-wasl-explain', 'sadim-wasl-ask'],
  );
});

test('the Tor action runs the Tor window command and shows only while it is enabled', () => {
  assert.ok(availableActions([{}]).includes('sadim-tor'));
  const commands = new Map();
  const calls = [];
  const win = { document: { getElementById: (id) => commands.get(id) ?? null } };
  stubs.BrowserWindowTracker = { orderedWindows: [win], getTopWindow: () => win };
  assert.equal(ACTIONS['sadim-tor'].isVisible(), false, 'a window without the command');
  const disabled = new Set(['disabled']);
  commands.set('Tools:SadimTorWindow', {
    hasAttribute: (name) => disabled.has(name),
    doCommand: () => calls.push('Tools:SadimTorWindow'),
  });
  assert.equal(ACTIONS['sadim-tor'].isVisible(), false, 'a build without tor disables the command');
  disabled.clear();
  assert.equal(ACTIONS['sadim-tor'].isVisible(), true);
  ACTIONS['sadim-tor'].onPick(null, { browserWindow: win });
  assert.deepEqual(calls, ['Tools:SadimTorWindow']);
});

test('Wasl actions pass the agreed action names to SadimWasl.run', () => {
  const calls = [];
  const win = { SadimWasl: { run: (action, w) => calls.push([action, w]) } };
  for (const key of ['sadim-wasl-summarise', 'sadim-wasl-translate-selection', 'sadim-wasl-explain', 'sadim-wasl-ask']) {
    ACTIONS[key].onPick(null, { browserWindow: win });
  }
  assert.deepEqual(
    calls.map(([action]) => action),
    ['summarise', 'translate', 'explain-selection', 'ask-page'],
  );
  assert.ok(calls.every(([, w]) => w === win));
});

test('load drops the help and Labs actions and adds the rest once', async () => {
  const provider = fakeProvider();
  const win = {};
  stubs.BrowserWindowTracker = { orderedWindows: [win], getTopWindow: () => win };
  stubs.l10n = { formatValues: async (ids) => ids.map(({ id }) => `${id.replace('sadim-quickactions-cmd-', '')}, x`) };
  await SadimQuickActions.load(provider);
  for (const key of REMOVED_ACTIONS) assert.equal(provider.getAction(key), undefined);
  assert.ok(provider.getAction('settings'), "Firefox's other actions stay");
  const privacy = provider.getAction('sadim-privacy');
  assert.equal(privacy.label, 'sadim-quickactions-privacy');
  assert.deepEqual(privacy.commands, ['privacy', 'x']);
  assert.equal(provider.getAction('sadim-wasl-ask'), undefined);

  // A feature that sets its hook later calls refresh(); the actions appear then.
  win.SadimWasl = { run() {} };
  SadimQuickActions.refresh();
  assert.ok(provider.getAction('sadim-wasl-ask'));
  assert.equal(provider.getAction('sadim-wasl-ask').isVisible(), true);
  delete win.SadimWasl;
  assert.equal(provider.getAction('sadim-wasl-ask').isVisible(), false);
});

test('vertical tab actions offer the other position', () => {
  prefs.set('sidebar.verticalTabs', true);
  assert.equal(ACTIONS['sadim-sidebar-tabs'].isVisible(), false);
  assert.equal(ACTIONS['sadim-top-tabs'].isVisible(), true);
  prefs.set('sidebar.verticalTabs', false);
  assert.equal(ACTIONS['sadim-sidebar-tabs'].isVisible(), true);
  assert.equal(ACTIONS['sadim-top-tabs'].isVisible(), false);
});

test('every action has a label and words in English and Arabic', () => {
  const en = fluent('en-US');
  const ar = fluent('ar');
  assert.deepEqual([...ar.keys()].sort(), [...en.keys()].sort(), 'the same ids in both files');
  for (const { name } of Object.values(ACTIONS)) {
    for (const id of [`sadim-quickactions-${name}`, `sadim-quickactions-cmd-${name}`]) {
      assert.ok(en.get(id), `en-US ${id}`);
      assert.ok(ar.get(id), `ar ${id}`);
    }
    // Arabic finds each action by its English words too.
    const arWords = commandWords(ar.get(`sadim-quickactions-cmd-${name}`));
    assert.ok(arWords.some((w) => /^[a-z]/.test(w)), `ar ${name} lists English words`);
    assert.ok(arWords.some((w) => /[\u0600-\u06ff]/.test(w)), `ar ${name} lists Arabic words`);
  }
});

test('strings follow the voice rules', () => {
  for (const locale of ['en-US', 'ar']) {
    const text = readFileSync(resolve(repo, `features/locales/${locale}/features.ftl`), 'utf8');
    assert.ok(!/[\u2013\u2014]/.test(text), `${locale}: no en or em dashes`);
    assert.ok(!/Firefox|Mozilla/.test(text.replace(/^#.*$/gm, '')), `${locale}: no Mozilla names in strings`);
  }
  const ar = readFileSync(resolve(repo, 'features/locales/ar/features.ftl'), 'utf8');
  assert.ok(!/لسان|ألسنة/.test(ar), 'Arabic says تبويب, never لسان');
  assert.ok(!/ تحميل/.test(ar), 'Arabic says تنزيل for downloads');
});

test('every action icon is a Saqr Icons file in the theme', () => {
  for (const { icon } of Object.values(ACTIONS)) {
    const path = icon
      .replace('chrome://browser/skin/sadim/icons/', 'theme/browser/themes/shared/sadim/icons/')
      .replace('chrome://browser/skin/sadim/', 'theme/browser/themes/shared/sadim/');
    assert.ok(existsSync(resolve(repo, path)), path);
    if (path.includes('/icons/')) assert.match(readFileSync(resolve(repo, path), 'utf8'), /Saqr Icons/);
  }
});

/** A tab's <browser> whose page answers the Finder actor's selection query with `result`. */
function fakeBrowser(result, scheme = 'https') {
  return {
    currentURI: { schemeIs: (s) => s == scheme },
    browsingContext: {
      currentWindowGlobal: {
        getActor: (name) => {
          assert.equal(name, 'Finder');
          return {
            sendQuery: async (message) => {
              assert.equal(message, 'Finder:GetInitialSelection');
              if (result instanceof Error) throw result;
              return result;
            },
          };
        },
      },
    },
  };
}

test('pageHasSelection counts only text Wasl can read', async () => {
  assert.equal(await pageHasSelection(fakeBrowser({ selectedText: 'الرياض' })), true);
  assert.equal(await pageHasSelection(fakeBrowser({ selectedText: '' })), false);
  // A selection in a subframe: Wasl reads only the top frame.
  assert.equal(await pageHasSelection(fakeBrowser({ selectedText: '', focusedChildBrowserContextId: 7 })), false);
  // Wasl reads only web pages.
  assert.equal(await pageHasSelection(fakeBrowser({ selectedText: 'x' }, 'about')), false);
  assert.equal(await pageHasSelection(fakeBrowser(new Error('no actor'))), false);
  assert.equal(await pageHasSelection(undefined), false);
});

test("Wasl's selection actions show only with a selection; the page actions do not wait for one", async () => {
  const win = { SadimWasl: { run() {} }, gBrowser: { selectedBrowser: fakeBrowser({ selectedText: '' }) } };
  stubs.BrowserWindowTracker = { orderedWindows: [win], getTopWindow: () => win };
  await SadimQuickActions.checkSelection(win);
  assert.equal(ACTIONS['sadim-wasl-translate-selection'].isVisible(), false);
  assert.equal(ACTIONS['sadim-wasl-explain'].isVisible(), false);
  assert.equal(ACTIONS['sadim-wasl-summarise'].isVisible(), true);
  assert.equal(ACTIONS['sadim-wasl-ask'].isVisible(), true);

  win.gBrowser.selectedBrowser = fakeBrowser({ selectedText: 'مرحبا' });
  await SadimQuickActions.checkSelection(win);
  assert.equal(ACTIONS['sadim-wasl-translate-selection'].isVisible(), true);
  assert.equal(ACTIONS['sadim-wasl-explain'].isVisible(), true);

  // Without the Wasl hook, a selection shows nothing.
  delete win.SadimWasl;
  assert.equal(ACTIONS['sadim-wasl-translate-selection'].isVisible(), false);
});

test('a whole page is translated by Firefox Translations, never by Wasl', () => {
  const calls = [];
  const browserWindow = {
    document: { getElementById: (id) => ({ doCommand: () => calls.push(id) }) },
    SadimWasl: { run: () => calls.push('wasl') },
  };
  ACTIONS['sadim-translate-page'].onPick(null, { browserWindow });
  assert.deepEqual(calls, ['cmd_translate']);
  assert.equal(ACTIONS['sadim-translate-page'].hook, undefined);
});
