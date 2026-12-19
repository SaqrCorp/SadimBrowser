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
const { STRIP_ON_SHARE_PREF, UNUSED_DAYS, canCopyAddress, cleanAddress, closeUnusedTabs, copyAddress, unusedTabs } =
  await import('../SadimQuickActions.sys.mjs');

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

test('focus mode offers the other state and sets its pref', () => {
  prefs.set('sadim.focus.enabled', false);
  assert.equal(ACTIONS['sadim-focus-on'].isVisible(), true);
  assert.equal(ACTIONS['sadim-focus-off'].isVisible(), false);
  ACTIONS['sadim-focus-on'].onPick();
  assert.equal(prefs.get('sadim.focus.enabled'), true);
  assert.equal(ACTIONS['sadim-focus-on'].isVisible(), false);
  assert.equal(ACTIONS['sadim-focus-off'].isVisible(), true);
  ACTIONS['sadim-focus-off'].onPick();
  assert.equal(prefs.get('sadim.focus.enabled'), false);
});

test('the Hijri date action shows only in MENA, where its settings show (owner, 2026-12-18)', () => {
  prefs.delete('sadim.region.mena');
  assert.equal(ACTIONS['sadim-dates'].isVisible(), false);
  prefs.set('sadim.region.mena', true);
  assert.equal(ACTIONS['sadim-dates'].isVisible(), true);
  prefs.delete('sadim.region.mena');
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

const DAY = 24 * 60 * 60 * 1000;
const NOW = Date.UTC(2026, 11, 15, 12);

/** A tab as gBrowser.tabs holds it, opened `daysAgo` days ago. */
function fakeTab(label, daysAgo, extra = {}) {
  return { label, pinned: false, selected: false, hidden: false, lastAccessed: NOW - daysAgo * DAY, ...extra };
}

/** An nsIURI with just what the copy action reads. */
function fakeURI(spec) {
  const scheme = spec.slice(0, spec.indexOf(':'));
  return { spec, displaySpec: spec, schemeIs: (s) => s == scheme };
}

test('unusedTabs takes tabs not opened for a week and keeps the ones people keep on purpose', () => {
  assert.equal(UNUSED_DAYS, 7);
  const tabs = [
    fakeTab('old', 8),
    fakeTab('six days', 6),
    fakeTab('just over a week', 7.01),
    fakeTab('pinned', 30, { pinned: true }),
    fakeTab('current', 30, { selected: true }),
    fakeTab('in a group', 30, { group: {} }),
    fakeTab('in a split view', 30, { splitview: {} }),
    fakeTab('playing', 30, { soundPlaying: true }),
    fakeTab('another space', 30, { hidden: true }),
    fakeTab('never opened', 0, { lastAccessed: 0 }),
    fakeTab('older', 40),
  ];
  assert.deepEqual(
    unusedTabs(tabs, NOW).map((t) => t.label),
    ['old', 'just over a week', 'older'],
  );
  assert.deepEqual(unusedTabs(tabs, NOW, 30).map((t) => t.label), ['older']);
  assert.deepEqual(unusedTabs([], NOW), []);
});

test('closeUnusedTabs closes them in one batch after the usual question and says how many', () => {
  const calls = [];
  let answer = true;
  const tabs = [fakeTab('old', 9), fakeTab('new', 1), fakeTab('older', 20)];
  const win = {
    gURLBar: { checkVisibility: () => true },
    gBrowser: {
      tabs,
      selectedBrowser: {},
      closingTabsEnum: { MULTI_SELECTED: 4 },
      warnAboutClosingTabs: (count, kind) => {
        calls.push(['warn', count, kind]);
        return answer;
      },
      removeTabs: (closing, options) => calls.push(['remove', closing.map((t) => t.label), options]),
    },
    ConfirmationHint: { show: (anchor, id, options) => calls.push(['hint', anchor, id, options]) },
  };
  const realNow = Date.now;
  Date.now = () => NOW;
  try {
    assert.equal(closeUnusedTabs(win), 2);
    assert.deepEqual(calls, [
      ['warn', 2, 4],
      ['remove', ['old', 'older'], { isUserTriggered: true }],
      [
        'hint',
        win.gURLBar,
        'sadim-confirmation-hint-unused-closed',
        {
          hideCheckmark: true,
          position: 'after_start',
          l10nArgs: { tabCount: 2 },
          descriptionId: 'sadim-confirmation-hint-unused-closed-undo',
          showDescription: true,
        },
      ],
    ]);

    // The user says no: nothing closes and nothing is said.
    calls.length = 0;
    answer = false;
    assert.equal(closeUnusedTabs(win), 0);
    assert.deepEqual(calls, [['warn', 2, 4]]);

    // Nothing unused: no question.
    calls.length = 0;
    win.gBrowser.tabs = [fakeTab('new', 1)];
    assert.equal(closeUnusedTabs(win), 0);
    assert.deepEqual(calls, []);
  } finally {
    Date.now = realNow;
  }
});

test('canCopyAddress offers the copy action on web pages and files only', () => {
  assert.equal(canCopyAddress(fakeURI('https://example.com/')), true);
  assert.equal(canCopyAddress(fakeURI('http://example.com/')), true);
  assert.equal(canCopyAddress(fakeURI('file:///home/a.html')), true);
  assert.equal(canCopyAddress(fakeURI('about:newtab')), false);
  assert.equal(canCopyAddress(fakeURI('moz-extension://x/page.html')), false);
  assert.equal(canCopyAddress(undefined), false);
});

test('cleanAddress copies the readable address without trackers, and falls back when a step fails', () => {
  const page = fakeURI('https://example.com/a?utm_source=x&id=1');
  const reader = fakeURI('about:reader?url=https://example.com/a?utm_source=x&id=1');
  const readable = (u) => (u === reader ? page : u);
  const strip = (u) => (u.spec.includes('utm_source') ? fakeURI('https://example.com/a?id=1') : null);
  assert.equal(cleanAddress(reader, { readable, strip }), 'https://example.com/a?id=1');
  assert.equal(cleanAddress(page, { readable, strip: null }), 'https://example.com/a?utm_source=x&id=1');
  // Nothing to strip: the stripper answers null and the address stays.
  assert.equal(cleanAddress(fakeURI('https://example.com/'), { readable, strip }), 'https://example.com/');
  const fail = () => {
    throw new Error('no');
  };
  assert.equal(cleanAddress(page, { readable: fail, strip: fail }), 'https://example.com/a?utm_source=x&id=1');
  // Letters stay letters: displaySpec, not the punycode spec.
  const arabic = { ...fakeURI('https://xn--mgbh0fb.example/'), displaySpec: 'https://مثال.example/' };
  assert.equal(cleanAddress(arabic, { readable, strip: null }), 'https://مثال.example/');
});

test("copyAddress copies the clean address, follows Firefox's strip switch and says so", () => {
  const copied = [];
  const hints = [];
  const stripped = [];
  stubs.ClipboardHelper = { copyString: (s) => copied.push(s) };
  stubs.QueryStringStripper = {
    stripForCopyOrShare: (u) => {
      stripped.push(u.spec);
      return fakeURI('https://example.com/a');
    },
  };
  const win = {
    gURLBar: { checkVisibility: () => false, makeURIReadable: (u) => u },
    gBrowser: { selectedBrowser: { currentURI: fakeURI('https://example.com/a?fbclid=1') } },
    ConfirmationHint: { show: (anchor, id, options) => hints.push([anchor, id, options]) },
  };

  prefs.set(STRIP_ON_SHARE_PREF, true);
  assert.equal(copyAddress(win), true);
  assert.deepEqual(copied, ['https://example.com/a']);
  assert.deepEqual(stripped, ['https://example.com/a?fbclid=1']);
  // Full screen hides the toolbar: the hint sits over the page.
  assert.deepEqual(hints, [
    [win.gBrowser.selectedBrowser, 'sadim-confirmation-hint-address-copied', { hideCheckmark: true, position: 'overlap' }],
  ]);

  prefs.set(STRIP_ON_SHARE_PREF, false);
  assert.equal(copyAddress(win), true);
  assert.deepEqual(copied, ['https://example.com/a', 'https://example.com/a?fbclid=1']);
  assert.equal(stripped.length, 1);

  win.gBrowser.selectedBrowser.currentURI = fakeURI('about:newtab');
  assert.equal(copyAddress(win), false);
  assert.equal(copied.length, 2);
  assert.equal(hints.length, 2);
  prefs.delete(STRIP_ON_SHARE_PREF);
  assert.equal(SadimQuickActions.copyAddress, copyAddress);
});

test('the unused and copy actions show only when they have something to do', () => {
  const win = {
    gBrowser: { tabs: [fakeTab('new', 1)], selectedBrowser: { currentURI: fakeURI('about:newtab') } },
  };
  stubs.BrowserWindowTracker = { orderedWindows: [win], getTopWindow: () => win };
  const realNow = Date.now;
  Date.now = () => NOW;
  try {
    assert.equal(ACTIONS['sadim-unused'].isVisible(), false);
    assert.equal(ACTIONS['sadim-copy-address'].isVisible(), false);
    win.gBrowser.tabs.push(fakeTab('old', 10));
    win.gBrowser.selectedBrowser.currentURI = fakeURI('https://example.com/');
    assert.equal(ACTIONS['sadim-unused'].isVisible(), true);
    assert.equal(ACTIONS['sadim-copy-address'].isVisible(), true);
  } finally {
    Date.now = realNow;
  }
});

test('the confirmation hints have the same ids in English and Arabic, with Arabic plural forms', () => {
  const ids = [
    'sadim-confirmation-hint-address-copied',
    'sadim-confirmation-hint-unused-closed',
    'sadim-confirmation-hint-unused-closed-undo',
  ];
  for (const locale of ['en-US', 'ar']) {
    const messages = fluent(locale);
    for (const id of ids) assert.ok(messages.has(id), `${locale} ${id}`);
  }
  const ar = readFileSync(resolve(repo, 'features/locales/ar/features.ftl'), 'utf8');
  const plural = ar.slice(ar.indexOf('sadim-confirmation-hint-unused-closed ='));
  for (const form of ['[one]', '[two]', '[few]', '[many]', '*[other]']) assert.ok(plural.includes(form), form);
});
