// This Source Code Form is subject to the terms of the Mozilla Public
// License, v. 2.0. If a copy of the MPL was not distributed with this
// file, You can obtain one at http://mozilla.org/MPL/2.0/.

// Run: node --test features/tests/
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { stubs } from './shim.mjs';

const { LIMITS, READER_PREFIX, cleanArticle, fileName, originalURL, pageToSave, readerURL } = await import(
  '../SadimReadLaterRules.sys.mjs'
);
const { SadimReadLater, readReply } = await import('../SadimReadLater.sys.mjs');
const { ACTIONS } = await import('../SadimQuickActions.sys.mjs');
const { GROUPS } = await import('../SadimActionsList.sys.mjs');

const repo = resolve(import.meta.dirname, '../..');
const PAGE = 'https://example.com/a?b=1#c';
const ARTICLE = { title: ' A title ', content: '<p>Text</p>', dir: 'rtl', lang: 'ar', readingTimeMinsSlow: 4 };

// SHA-256 and the profile, as Firefox gives them, over a Map of files.
const files = new Map();
globalThis.Ci.nsICryptoHash = { SHA256: 4 };
globalThis.Cc = {
  '@mozilla.org/security/hash;1': {
    createInstance: () => {
      const hash = createHash('sha256');
      return {
        init() {},
        update: (bytes) => hash.update(bytes),
        finish: () => hash.digest('latin1'),
      };
    },
  },
};
globalThis.PathUtils = { profileDir: '/profile', join: (...parts) => parts.join('/') };
globalThis.IOUtils = {
  readJSON: async (path) => {
    if (!files.has(path)) throw new Error('NotFoundError');
    return JSON.parse(files.get(path));
  },
};
const sha = (text) => createHash('sha256').update(text).digest('hex');

test('a page and its reader view address go both ways', () => {
  assert.equal(readerURL(PAGE), READER_PREFIX + encodeURIComponent(PAGE));
  assert.equal(originalURL(readerURL(PAGE)), PAGE);
  assert.equal(originalURL(PAGE), null);
  assert.equal(originalURL('about:reader?url=%E0%A4%A'), null, 'a broken escape is no address');
});

test('only web pages and their reader views can be saved', () => {
  assert.equal(pageToSave(PAGE), PAGE);
  assert.equal(pageToSave(readerURL(PAGE)), PAGE);
  for (const spec of ['about:newtab', 'about:sadim', 'file:///home/a.html', 'javascript:alert(1)', 'https://', '', null]) {
    assert.equal(pageToSave(spec), null, String(spec));
  }
  assert.equal(pageToSave(readerURL('file:///etc/passwd')), null, 'a reader view of a file');
});

test('cleanArticle keeps reader view fields only, under the caller address', () => {
  const { article } = cleanArticle({ ...ARTICLE, url: 'https://evil.example/', script: 'x', dir: 'up' }, PAGE);
  assert.equal(article.url, PAGE);
  assert.equal(article.title, 'A title');
  assert.equal(article.script, undefined);
  assert.equal(article.lang, 'ar');
  assert.equal(article.dir, undefined, 'only ltr or rtl');
  assert.equal(article.readingTimeMinsFast, 4);
  assert.equal(article.readingTimeMinsSlow, 4);
  assert.equal(cleanArticle({ ...ARTICLE, dir: 'rtl' }, PAGE).article.dir, 'rtl');
  assert.equal(cleanArticle({ ...ARTICLE, lang: '"><img>' }, PAGE).article.lang, undefined);
  assert.equal(cleanArticle({ content: '<p>x</p>' }, PAGE).article.title, PAGE, 'no title: the address');
  assert.equal(cleanArticle({ ...ARTICLE, title: 'x'.repeat(5000) }, PAGE).article.title.length, LIMITS.title);
});

test('cleanArticle refuses no article and an article over the limit', () => {
  for (const raw of [null, 'text', {}, { content: '   ' }, { content: 5 }]) {
    assert.deepEqual(cleanArticle(raw, PAGE), { error: 'none' });
  }
  assert.deepEqual(cleanArticle({ content: 'x'.repeat(LIMITS.content + 1) }, PAGE), { error: 'too-long' });
  assert.deepEqual(readReply({ error: 'too-long' }, PAGE), { error: 'too-long' });
  assert.deepEqual(readReply(undefined, PAGE), { error: 'none' });
  assert.equal(readReply({ article: { ...ARTICLE, url: '' } }, PAGE).article.url, PAGE);
});

test('a saved file is named by a SHA-256 digest only', () => {
  assert.equal(fileName(sha(PAGE)), `${sha(PAGE)}.json`);
  for (const bad of ['../x', 'A'.repeat(64), sha(PAGE) + '0']) assert.throws(() => fileName(bad));
});

function fakeWindow(spec, { isPrivate = false } = {}) {
  const hints = [];
  const win = {
    isPrivate,
    gBrowser: { selectedBrowser: { currentURI: { spec } } },
    gURLBar: { checkVisibility: () => true },
    ConfirmationHint: { show: (_anchor, id) => hints.push(id) },
  };
  return { win, hints };
}
stubs.PrivateBrowsingUtils = { isWindowPrivate: (win) => win.isPrivate };

test('the actions show by whether the page is saved, never in a private window', () => {
  const { win } = fakeWindow(PAGE);
  stubs.BrowserWindowTracker = { orderedWindows: [win], getTopWindow: () => win };
  stubs.SadimReadLater = SadimReadLater;
  SadimReadLater.saved.clear();
  SadimReadLater.loaded = true;
  assert.equal(ACTIONS['sadim-read-later'].isVisible(), true);
  assert.equal(ACTIONS['sadim-read-later-remove'].isVisible(), false);
  SadimReadLater.saved.add(PAGE);
  assert.equal(ACTIONS['sadim-read-later'].isVisible(), false);
  assert.equal(ACTIONS['sadim-read-later-remove'].isVisible(), true);
  win.gBrowser.selectedBrowser.currentURI.spec = readerURL(PAGE);
  assert.equal(ACTIONS['sadim-read-later-remove'].isVisible(), true, 'from its reader view too');
  win.isPrivate = true;
  assert.equal(ACTIONS['sadim-read-later'].isVisible(), false);
  assert.equal(ACTIONS['sadim-read-later-remove'].isVisible(), false);
  win.isPrivate = false;
  win.gBrowser.selectedBrowser.currentURI.spec = 'about:newtab';
  assert.equal(ACTIONS['sadim-read-later'].isVisible(), false);
  assert.equal(ACTIONS['sadim-read-later-list'].isVisible, undefined, 'the list always shows');
  SadimReadLater.saved.clear();
});

test('until the saved list has been read, the item says so rather than calling a page unsaved', () => {
  const { win } = fakeWindow(PAGE);
  stubs.BrowserWindowTracker = { orderedWindows: [win], getTopWindow: () => win };
  stubs.SadimReadLater = SadimReadLater;
  SadimReadLater.saved.clear();
  SadimReadLater.loaded = false;
  // A page saved where the network failed would read as unsaved, and be saved twice.
  assert.equal(SadimReadLater.contextMessageId(), 'sadim-read-later-context-unknown');
  assert.equal(SadimReadLater.canSave(win), false, 'nothing is offered as unsaved while the list is unknown');
  assert.equal(ACTIONS['sadim-read-later'].isVisible(), false);
  for (const locale of ['en-US', 'ar']) {
    const ftl = readFileSync(resolve(repo, `features/locales/${locale}/features.ftl`), 'utf8');
    assert.match(ftl, /^sadim-read-later-context-unknown =\n    \.label = \S/m, `${locale}: the state has its own message`);
    assert.match(ftl, /^sadim-read-later-context-unknown =\n    \.label = [^\n]+\n    \.accesskey = \S/m, `${locale}: and a key`);
  }
  SadimReadLater.loaded = true;
  assert.equal(SadimReadLater.contextMessageId(), 'sadim-read-later-context');
  assert.equal(SadimReadLater.canSave(win), true);
  SadimReadLater.saved.clear();
});

test('saving from a private window or a page without an address says why and saves nothing', async () => {
  const privateWindow = fakeWindow(PAGE, { isPrivate: true });
  assert.equal(await SadimReadLater.save(privateWindow.win), false);
  assert.deepEqual(privateWindow.hints, ['sadim-confirmation-hint-read-later-private']);
  const newTab = fakeWindow('about:newtab');
  assert.equal(await SadimReadLater.save(newTab.win), false);
  assert.deepEqual(newTab.hints, ['sadim-confirmation-hint-read-later-none']);
});

test('articleFor reads the file for the reader view address only, checked again', async () => {
  const actor = (spec) => ({ manager: { documentURI: { spec } } });
  files.set(`/profile/sadim-read-later/${sha(PAGE)}.json`, JSON.stringify({
    version: 1,
    savedAt: 1,
    article: { ...ARTICLE, url: 'https://evil.example/', extra: 1 },
  }));
  const article = await SadimReadLater.articleFor(actor(readerURL(PAGE)));
  assert.equal(article.url, PAGE);
  assert.equal(article.extra, undefined);
  assert.equal(await SadimReadLater.articleFor(actor(PAGE)), null, 'not a reader view');
  assert.equal(await SadimReadLater.articleFor(actor(readerURL('https://example.com/other'))), null, 'not saved');
  assert.equal(await SadimReadLater.articleFor({ manager: null }), null);
  files.clear();
});

test('the actions are listed in their groups', () => {
  const group = (name) => GROUPS.find(([g]) => g == name)[1];
  const page = group('page');
  assert.equal(page.indexOf('sadim-read-later'), page.indexOf('sadim-reader') + 1);
  assert.equal(page.indexOf('sadim-read-later-remove'), page.indexOf('sadim-read-later') + 1);
  assert.ok(group('sadim').includes('sadim-read-later-list'));
});

test('every string Read later uses is in English and Arabic', () => {
  const ids = [
    'sadim-read-later-context',
    'sadim-read-later-folder',
    ...['saved', 'saved-where', 'removed', 'private', 'none', 'too-long'].map((h) => `sadim-confirmation-hint-read-later-${h}`),
  ];
  const source = readFileSync(resolve(repo, 'features/SadimReadLater.sys.mjs'), 'utf8');
  for (const locale of ['en-US', 'ar']) {
    const text = readFileSync(resolve(repo, `features/locales/${locale}/features.ftl`), 'utf8');
    for (const id of ids) assert.match(text, new RegExp(`^${id} =`, 'm'), `${locale} ${id}`);
  }
  const ar = readFileSync(resolve(repo, 'features/locales/ar/features.ftl'), 'utf8');
  assert.match(ar, /^sadim-read-later-folder = للقراءة لاحقًا$/m);
  for (const hint of ['private', 'none', 'saved', 'removed']) assert.ok(source.includes(hint), hint);
});

test('the context menu icon is a Saqr Icons file the theme draws', () => {
  const css = readFileSync(resolve(repo, 'theme/browser/themes/shared/sadim/features.css'), 'utf8');
  assert.match(css, /#context-sadim-read-later \{\s*--sadim-menu-icon: url\("chrome:\/\/browser\/skin\/sadim\/icons\/bookmark-plus\.svg"\)/);
  for (const name of ['bookmark-plus', 'bookmark-minus', 'library-big']) {
    const path = resolve(repo, `theme/browser/themes/shared/sadim/icons/${name}.svg`);
    assert.ok(existsSync(path), name);
    assert.match(readFileSync(path, 'utf8'), /Saqr Icons/);
  }
});
