// This Source Code Form is subject to the terms of the Mozilla Public
// License, v. 2.0. If a copy of the MPL was not distributed with this
// file, You can obtain one at http://mozilla.org/MPL/2.0/.

// Run: node --test features/tests/build.test.mjs
// A module in features/ that neither list names never ships, and the browser fails at startup on an import it cannot
// resolve. Two ways in: MOZ_SRC_FILES in features/moz.build for the modules the browser imports, and features/jar.mn
// for the ones a page loads (the Settings panes in preferences/config). scripts/apply.sh copies the folder and
// patches/0090 lists it; these two files decide what is packaged. tests/shield/build.test.mjs holds SShield to the
// same rule.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';

const dir = new URL('../', import.meta.url);
const build = readFileSync(new URL('moz.build', dir), 'utf8');
const jar = readFileSync(new URL('jar.mn', dir), 'utf8');
const block = /MOZ_SRC_FILES \+= \[([\s\S]*?)\]/.exec(build);

test('every module in features/ is packaged, as a chrome module or as a page file', () => {
  assert.ok(block, 'features/moz.build has a MOZ_SRC_FILES list');
  const modules = new Set([...block[1].matchAll(/"([^"]+)"/g)].map(match => match[1]));
  // jar.mn's right-hand column is the file in features/ that a page loads.
  const content = new Set([...jar.matchAll(/\(([^)]+)\)/g)].map(match => match[1].trim()));
  const files = readdirSync(dir).filter(name => name.endsWith('.mjs'));
  assert.ok(files.length > 10, `only ${files.length} modules found in features/`);
  for (const name of files) {
    assert.ok(modules.has(name) || content.has(name), `${name} is in features/ and in neither list`);
  }
  // And neither list names a module that is gone: a stale entry is a build error of its own. jar.mn also lists the
  // pages' stylesheets and markup, which are not modules and are not this test's business.
  for (const name of [...modules, ...content].filter(name => name.endsWith(".mjs"))) {
    assert.ok(files.includes(name), `${name} is listed and not in features/`);
  }
});
