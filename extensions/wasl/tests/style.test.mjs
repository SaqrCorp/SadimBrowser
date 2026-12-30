// SPDX-License-Identifier: Apache-2.0
// The panel's type in the sidebar: Firefox adds no style sheet of its own to it, the Arabic face reaches every line,
// and Arabic lines do not crowd (docs/design rule C: a line height of 1.6 to 1.8 of the letter size). Run: node
// --test extensions/wasl/tests/
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { test } from 'node:test';

const root = resolve(import.meta.dirname, '../extension');
const repo = resolve(import.meta.dirname, '../../..');
const read = (path) => readFileSync(resolve(root, path), 'utf8');
const manifest = JSON.parse(read('manifest.json'));
const css = read('panel/panel.css').replace(/\/\*[\s\S]*?\*\//g, '');

/** Every innermost rule as [selectors, declarations]; an @media block's rules come out on their own. */
const rules = [...css.matchAll(/([^{}]+)\{([^{}]*)\}/g)].map(([, selector, body]) => [
  selector.trim().split(/\s*,\s*/),
  Object.fromEntries(
    body
      .split(';')
      .map((line) => line.trim())
      .filter(Boolean)
      .map((line) => [line.slice(0, line.indexOf(':')).trim(), line.slice(line.indexOf(':') + 1).trim()]),
  ),
]);
/** The declarations of the one rule with exactly this selector. */
function rule(selector) {
  const found = rules.filter(([selectors]) => selectors.length === 1 && selectors[0] === selector);
  assert.equal(found.length, 1, `one rule for ${selector}`);
  return found[0][1];
}
/** The line height a rule sets, as a number of its font size: from line-height or the font shorthand's "/n"; a
 * var() is checked on its own below. */
function lineHeight(declarations) {
  const value = declarations['line-height'] ?? /\/\s*([\d.]+)/.exec(declarations.font ?? '')?.[1];
  return value === undefined || value.startsWith('var(') ? undefined : Number(value);
}
const AR_MIN = 1.6;
const AR_MAX = 1.8;

test('the popup adds no Firefox style sheet to the panel', () => {
  // Manifest V2 defaults browser_style to true, and the panel then loads chrome://browser/content/extension.css as
  // an author sheet. Its `html, body { font: caption }` put the system font (DejaVu Sans) at line-height normal on
  // the body, so the Arabic face below never drew a letter, and `body * { text-align: start }` and
  // `user-select: none` undid the panel's centring and text selection.
  // There is no browser_action any more (2026-12-30: the toolbar's Wasl button is Sadim's own, so the manifest carries
  // no action at all); the rule stays for the surfaces the manifest can still grow.
  assert.equal(manifest.browser_action, undefined);
  for (const key of ['browser_action', 'page_action', 'options_ui']) {
    if (manifest[key]) assert.equal(manifest[key].browser_style, false, key);
  }
});

test('the Arabic face is the bundled IBM Plex Sans Arabic, and only the root picks a face', () => {
  const faces = [...css.matchAll(/@font-face\s*\{([^}]*)\}/g)].map((m) => m[1]);
  assert.equal(faces.length, 2);
  for (const [face, file, names] of [
    [faces[0], 'IBMPlexSansArabic-Regular.ttf', 'local("IBM Plex Sans Arabic"), local("IBMPlexSansArabic")'],
    [faces[1], 'IBMPlexSansArabic-Bold.ttf', 'local("IBM Plex Sans Arabic Bold"), local("IBMPlexSansArabic-Bold")'],
  ]) {
    assert.match(face, /font-family: "IBM Plex Sans Arabic";/);
    // The face Sadim bundles for web pages (patches/0136), by name: the add-on ships no copy of its own.
    assert.ok(face.includes(`src: ${names};`), file);
    assert.ok(!face.includes('url('), file);
    assert.ok(existsSync(resolve(repo, 'theme/toolkit/themes/shared/sadim/fonts', file)), file);
    assert.ok(readFileSync(resolve(repo, 'patches/0136-sadim-arabic-font.patch'), 'utf8').includes(`"sadim/${file}"`), file);
  }
  assert.ok(!readFileSync(resolve(repo, 'scripts/apply.sh'), 'utf8').includes('wasl/extension/fonts'));
  assert.match(rule(':root:lang(ar)')['font-family'], /^"IBM Plex Sans Arabic", /);
  // Every other element inherits the root's face: a face set on body or a block would hide it again. Controls only
  // inherit, and code keeps its monospace face.
  for (const [selectors, declarations] of rules) {
    for (const property of ['font', 'font-family']) {
      const value = declarations[property];
      if (value === undefined || ['@font-face', ':root', ':root:lang(ar)'].includes(selectors.join())) continue;
      if (selectors.join() === '.message pre') {
        assert.match(value, /monospace/);
        continue;
      }
      assert.equal(value, 'inherit', `${selectors.join(', ')} sets ${property}`);
    }
  }
});

test('Arabic lines keep 1.6 to 1.8 of their letter size, the 13 px notes included', () => {
  const ar = rule(':root:lang(ar)');
  const base = lineHeight(ar);
  assert.ok(base >= AR_MIN && base <= AR_MAX, `Arabic line height ${base}`);
  const reading = Number(ar['--leading-read']);
  assert.ok(reading >= AR_MIN && reading <= AR_MAX, `Arabic reading line height ${reading}`);
  // The small notes inherit the root's number, so their line box is 1.7 of 13 px.
  const small = Number.parseFloat(ar['--text-sm']);
  assert.equal(small, 13);
  const box = small * base;
  assert.ok(box >= small * AR_MIN && box <= small * AR_MAX, `a 13 px note's line box is ${box} px`);
  // A rule that sets a tighter line height must have an Arabic one in range; only code, which is Latin, may stay.
  for (const [selectors, declarations] of rules) {
    const value = lineHeight(declarations);
    if (value === undefined || value >= AR_MIN || selectors.some((s) => s.startsWith(':root'))) continue;
    for (const selector of selectors) {
      if (selector === '.message pre') continue;
      const override = lineHeight(rule(`:root:lang(ar) ${selector}`));
      assert.ok(override >= AR_MIN && override <= AR_MAX, `${selector}: Arabic line height ${override}`);
    }
  }
  // Values the panel sets through variables read the Arabic ones.
  for (const [selectors, declarations] of rules) {
    if (declarations['line-height']?.startsWith('var(')) {
      assert.equal(declarations['line-height'], 'var(--leading-read)', selectors.join(', '));
    }
  }
});

test('Arabic strings keep their order and carry no emoji', () => {
  const ar = JSON.parse(read('_locales/ar/messages.json'));
  const en = JSON.parse(read('_locales/en/messages.json'));
  for (const [key, { message }] of Object.entries(ar)) {
    // Only first-strong isolates, always closed; no directional marks or embeddings to hide a broken order.
    assert.ok(!/[\u200e\u200f\u202a-\u202e\u2066\u2067]/.test(message), `${key}: a bidi mark other than an isolate`);
    assert.equal(count(message, /\u2068/g), count(message, /\u2069/g), `${key}: unbalanced isolate`);
    // Outside an isolate a Latin run (a name such as Google, a scheme, an address) stands between spaces, the
    // string's ends or sentence punctuation, so the Arabic paragraph keeps it in place. A run next to a digit, a
    // quote or a bracket would need U+2068 and U+2069 around it.
    // Placeholders ($NAME$) are filled through an isolate by the panel (panel.js iso()), so they count as one.
    const open = message.replace(/\u2068[^\u2069]*\u2069|\$[A-Z]+\$/g, ' ');
    for (const match of open.matchAll(/[A-Za-z][A-Za-z0-9:/._-]*[A-Za-z0-9]|[A-Za-z]/g)) {
      const before = open[match.index - 1] ?? ' ';
      const after = open[match.index + match[0].length] ?? ' ';
      assert.match(before, /\s/u, `${key}: "${match[0]}" follows "${before}"`);
      assert.match(after, /[\s.\u060c\u061b]/u, `${key}: "${match[0]}" comes before "${after}"`);
    }
  }
  const panel = ['panel/panel.html', 'panel/panel.js', 'panel/panel.css'].map(read).join('\n');
  for (const [key, { message }] of [...Object.entries(en), ...Object.entries(ar)]) {
    assert.ok(!/\p{Extended_Pictographic}/u.test(message), `${key} has an emoji`);
  }
  assert.ok(!/\p{Extended_Pictographic}/u.test(panel), 'the panel has an emoji');
});

function count(text, pattern) {
  return (text.match(pattern) ?? []).length;
}
