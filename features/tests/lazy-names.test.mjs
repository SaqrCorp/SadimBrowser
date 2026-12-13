// This Source Code Form is subject to the terms of the Mozilla Public
// License, v. 2.0. If a copy of the MPL was not distributed with this
// file, You can obtain one at http://mozilla.org/MPL/2.0/.

// A Firefox file patched to load a Sadim feature module through a lazy getter
// (`Name: "moz-src:///browser/components/sadimfeatures/File.sys.mjs"`) reads
// the export called Name. A module without it gives `lazy.Name` undefined,
// which the unit tests of the module itself never see: patch 0167 lost every
// search suggestion that way on 2026-12-13. This test reads every patch and
// fails when the named export is missing.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const root = join(here, '..', '..');
const patches = join(root, 'patches');
const GETTER = /^\+\s*(\w+):\s*\n?\+?\s*"moz-src:\/\/\/browser\/components\/sadimfeatures\/(\w+\.sys\.mjs)"/gm;

test('every lazy name a patch takes from a feature module is exported', () => {
  let checked = 0;
  for (let name of readdirSync(patches).filter(f => f.endsWith('.patch'))) {
    let text = readFileSync(join(patches, name), 'utf8');
    for (let [, exported, file] of text.matchAll(GETTER)) {
      let source = readFileSync(join(root, 'features', file), 'utf8');
      let found = new RegExp(`^export (const|function|class|let) ${exported}\\b`, 'm').test(source);
      assert.ok(found, `${name} reads ${exported} from ${file}, which does not export it`);
      checked++;
    }
  }
  assert.ok(checked > 0, 'no lazy getter found; the pattern no longer matches the patches');
});
