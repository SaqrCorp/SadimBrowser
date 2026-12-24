// This Source Code Form is subject to the terms of the Mozilla Public
// License, v. 2.0. If a copy of the MPL was not distributed with this
// file, You can obtain one at http://mozilla.org/MPL/2.0/.

// A system module has no window globals.
//
// The `*.sys.mjs` files under features/ are loaded as ES modules, so their global is the module global. A bare
// `MozXULElement`, `gBrowser`, `gURLBar`, `document` or `window` in one of them throws ReferenceError the first time
// that line runs - and when the line runs from SadimFeatures.init, every step after it in that function never runs.
// That is what happened on 2026-12-21: features/SadimWaslPanel.sys.mjs called `MozXULElement.parseXULToFragment` in
// the fifth step of init, the module threw, and the nine steps after it were dead in the artifact while the suite
// stayed green - features.css, F2, Alt+Shift+L, the address bar's selection check, Retype, read later, the actions
// list height, the quick actions refresh, and the address bar's shield button, which is why the shield had a panel
// and no button to open it. Importing a module never evaluates a window reference, so nothing in the suite could see
// it; this reads the source instead.
//
// A window global belongs in a script loaded into the window (components/sadimshield/content/panel.js and
// privacy/chrome/sitePanel.js, both loadSubScript), or behind a window the module was handed: `win.MozXULElement`,
// `doc.createXULElement`, as CustomizeMode.sys.mjs and features/SadimUrlbar.sys.mjs do.
//
// A name the file binds itself is not the global: SadimQuickActions.sys.mjs destructures `let { gBrowser } = win`
// and SadimSettingsDoor.sys.mjs takes `window` as a parameter. The scan skips a name in a file that binds it
// anywhere, which is coarser than a scope walk and errs towards silence; a file that binds `window` in one function
// and uses the global in another would pass. Say so here rather than growing a parser.
// Run: node --test features/tests/
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';

const ROOT = new URL('../', import.meta.url);
const GLOBALS = ['MozXULElement', 'gBrowser', 'gURLBar', 'document', 'window'];

/** Every module source under features/, the tests and this directory excluded. */
function modules(dir = ROOT) {
  const out = [];
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const url = new URL(entry.name + (entry.isDirectory() ? '/' : ''), dir);
    if (entry.isDirectory()) {
      if (entry.name == 'tests' || entry.name == 'locales') {
        continue;
      }
      out.push(...modules(url));
    } else if (entry.name.endsWith('.sys.mjs')) {
      out.push(url);
    }
  }
  return out;
}

/**
 * The source with comments and string literals blanked to spaces, newlines kept, so a match's offset still counts
 * lines the way the file does and a name inside a string or a comment is not a use of it.
 */
function code(text) {
  const out = text.split('');
  const blank = (from, to) => {
    for (let i = from; i < to; i++) {
      if (out[i] != '\n') {
        out[i] = ' ';
      }
    }
  };
  let i = 0;
  while (i < text.length) {
    const c = text[i];
    if (c == '/' && text[i + 1] == '/') {
      const end = text.indexOf('\n', i);
      const stop = end < 0 ? text.length : end;
      blank(i, stop);
      i = stop;
    } else if (c == '/' && text[i + 1] == '*') {
      const end = text.indexOf('*/', i + 2);
      const stop = end < 0 ? text.length : end + 2;
      blank(i, stop);
      i = stop;
    } else if (c == '"' || c == "'" || c == '`') {
      let j = i + 1;
      while (j < text.length) {
        if (text[j] == '\\') {
          j += 2;
          continue;
        }
        if (text[j] == c) {
          break;
        }
        j++;
      }
      blank(i, Math.min(j + 1, text.length));
      i = j + 1;
    } else {
      i++;
    }
  }
  return out.join('');
}

/** Whether the file binds `name` itself: a parameter, a destructured field, or a declared variable. */
function binds(text, name) {
  const patterns = [
    new RegExp(`\\bfunction\\s*[\\w$]*\\s*\\([^)]*\\b${name}\\b`),
    new RegExp(`\\([^)]*\\b${name}\\b[^)]*\\)\\s*=>`),
    new RegExp(`\\(\\s*\\{[^}]*\\b${name}\\b`),
    new RegExp(`\\b(?:const|let|var)\\s+\\{[^}]*\\b${name}\\b`),
    new RegExp(`\\b(?:const|let|var)\\s+${name}\\b`),
  ];
  return patterns.some(pattern => pattern.test(text));
}

test('a system module in features/ uses no window global bare', () => {
  const failures = [];
  for (const url of modules()) {
    const bare = code(readFileSync(url, 'utf8'));
    for (const name of GLOBALS) {
      if (binds(bare, name)) {
        continue;
      }
      for (const match of bare.matchAll(new RegExp(`(?<![.\\w$])${name}\\b`, 'g'))) {
        const line = bare.slice(0, match.index).split('\n').length;
        failures.push(`${url.pathname.replace(ROOT.pathname, 'features/')}:${line}: ${name}`);
      }
    }
  }
  assert.deepEqual(
    failures,
    [],
    `a window global used bare in a system module throws ReferenceError when the line runs, and takes the rest of the ` +
      `function with it: reach it through the window (win.MozXULElement, doc.createXULElement) instead:\n  ` +
      failures.join('\n  '),
  );
});
