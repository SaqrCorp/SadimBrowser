/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/. */

// Sadim's themes and Settings, Appearance (components/sadimaddons, patches/0187), without a browser:
// the palettes' contrast, appearance.css against palettes.json, the theme pictures, the theme map, the strings in
// both languages, the preferences, and Wasl packaged where Firefox's system add-on list does not reach.
//   node --test tests/appearance/*.test.mjs

import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { spawnSync } from "node:child_process";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

import { loadPalettes, pageTones } from "../../scripts/make-theme-art.mjs";
import { SadimThemeConfig } from "../../components/sadimaddons/SadimThemeConfig.sys.mjs";

const REPO = resolve(dirname(fileURLToPath(import.meta.url)), "../..");
const read = rel => readFileSync(join(REPO, rel), "utf8");
const palettes = loadPalettes();
const CSS = read("theme/toolkit/themes/shared/sadim/appearance.css");
const SCHEMES = ["light", "dark"];

function rgb(hex) {
  return [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16));
}
function luminance(hex) {
  const [r, g, b] = rgb(hex).map(v => {
    const c = v / 255;
    return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}
function contrast(a, b) {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
}
// color-mix(in srgb, a, b share), as appearance.css's hover and press steps
function mix(a, b, share) {
  return "#" + rgb(a).map((v, i) => Math.round(v + (rgb(b)[i] - v) * share).toString(16).padStart(2, "0")).join("");
}
function atLeast(fg, bg, need, what) {
  const ratio = contrast(fg, bg);
  assert.ok(ratio >= need, `${what}: ${fg} on ${bg} is ${ratio.toFixed(2)}:1, under ${need}:1`);
}

/** The --sadim-* declarations of the block keyed on a preference value, as { name: [light, dark] }. */
function block(pref, value) {
  const start = CSS.indexOf(`-moz-pref("${pref}", "${value}") {`);
  assert.notEqual(start, -1, `appearance.css has no block for ${pref} = ${value}`);
  const body = CSS.slice(start, CSS.indexOf("\n  }\n", start));
  const out = {};
  for (const [, name, light, dark] of body.matchAll(/--sadim-([a-z-]+): light-dark\((#[0-9a-f]{6}), (#[0-9a-f]{6})\);/g)) {
    out[name] = [light, dark];
  }
  return out;
}

const KEYS = {
  accent: "accent",
  "on-accent": "onAccent",
  primary: "primary",
  "on-primary": "onPrimary",
  focus: "primary",
  page: "page",
  frame: "frame",
  deck: "deck",
  raised: "raised",
  muted: "muted",
  text: "text",
  "text-muted": "textMuted",
  line: "line",
  "line-strong": "lineStrong",
};

test("every theme reads: text, the accent, buttons and lines in light and dark", () => {
  for (const theme of palettes.themes) {
    for (const scheme of SCHEMES) {
      const set = theme[scheme];
      const tones = pageTones(set, scheme);
      const what = `${theme.name} ${scheme}`;
      const surfaces = [set.page, set.frame, set.deck, set.raised, set.muted, tones.canvas, tones.card, tones.row, tones["row-hover"]];
      for (const ground of surfaces) {
        atLeast(set.text, ground, 4.5, `${what} text`);
        atLeast(set.textMuted, ground, 4.5, `${what} muted text`);
        atLeast(set.lineStrong, ground, 3, `${what} strong line`);
        atLeast(set.primary, ground, 3, `${what} focus line`);
      }
      for (const ground of [set.page, set.deck, set.raised, set.muted]) {
        atLeast(set.accent, ground, 4.5, `${what} accent`);
      }
      const toward = scheme === "light" ? "#000000" : "#ffffff";
      for (const [fill, ink] of [
        [set.accent, set.onAccent],
        [set.primary, set.onPrimary],
      ]) {
        for (const share of [0, 0.14, 0.26]) {
          atLeast(ink, mix(fill, toward, share), 4.5, `${what} words on a button`);
        }
      }
      atLeast(set.primary, set.raised, 3, `${what} primary button on a dialog`);
    }
  }
});

test("every accent reads on every theme, with its words on it", () => {
  for (const accent of palettes.accents.filter(a => a.light)) {
    for (const theme of palettes.themes) {
      for (const scheme of SCHEMES) {
        const set = theme[scheme];
        for (const ground of [set.page, set.deck, set.raised, set.muted]) {
          atLeast(accent[scheme].accent, ground, 4.5, `${accent.name} on ${theme.name} ${scheme}`);
        }
        atLeast(accent[scheme].onAccent, accent[scheme].accent, 4.5, `${accent.name} ${scheme} words`);
      }
    }
  }
});

test("the neutral frame keeps text and lines readable", () => {
  for (const scheme of SCHEMES) {
    const { frame, deck } = palettes.neutralFrame[scheme];
    for (const theme of palettes.themes) {
      for (const ground of [frame, deck]) {
        atLeast(theme[scheme].text, ground, 4.5, `${theme.name} ${scheme} text on the neutral frame`);
        atLeast(theme[scheme].textMuted, ground, 4.5, `${theme.name} ${scheme} muted text on the neutral frame`);
        atLeast(theme[scheme].lineStrong, ground, 3, `${theme.name} ${scheme} strong line on the neutral frame`);
      }
    }
  }
  const neutral = block("sadim.appearance.frame", "neutral");
  assert.deepEqual(neutral.frame, [palettes.neutralFrame.light.frame, palettes.neutralFrame.dark.frame]);
  assert.deepEqual(neutral.deck, [palettes.neutralFrame.light.deck, palettes.neutralFrame.dark.deck]);
});

test("appearance.css carries palettes.json's colours, and the default theme is tokens.css itself", () => {
  for (const theme of palettes.themes) {
    if (theme.id === "default-theme@mozilla.org") {
      assert.ok(!CSS.includes(`"${theme.id}"`), "the default theme needs no block");
      continue;
    }
    const css = block("extensions.activeThemeID", theme.id);
    for (const [name, key] of Object.entries(KEYS)) {
      assert.deepEqual(css[name], [theme.light[key], theme.dark[key]], `${theme.name} --sadim-${name}`);
    }
    const light = pageTones(theme.light, "light");
    const dark = pageTones(theme.dark, "dark");
    for (const name of Object.keys(light)) {
      assert.deepEqual(css[name], [light[name], dark[name]], `${theme.name} --sadim-${name}`);
    }
  }
  for (const accent of palettes.accents.filter(a => a.light)) {
    const css = block("sadim.appearance.accent", accent.name);
    assert.deepEqual(css.accent, [accent.light.accent, accent.dark.accent], accent.name);
    assert.deepEqual(css["on-accent"], [accent.light.onAccent, accent.dark.onAccent], accent.name);
  }
});

test("the default theme's set is tokens.css's", () => {
  const tokens = read("theme/toolkit/themes/shared/sadim/tokens.css");
  const sadim = palettes.themes.find(t => t.id === "default-theme@mozilla.org");
  for (const [name, key] of Object.entries(KEYS)) {
    if (name === "focus") {
      continue;
    }
    const found = tokens.match(new RegExp(`--sadim-${name}: light-dark\\((#[0-9a-f]{6}), (#[0-9a-f]{6})\\);`));
    assert.ok(found, `tokens.css --sadim-${name}`);
    assert.deepEqual([found[1], found[2]], [sadim.light[key], sadim.dark[key]], `--sadim-${name}`);
  }
});

test("the theme pictures match palettes.json", () => {
  const run = spawnSync(process.execPath, [join(REPO, "scripts/make-theme-art.mjs"), "--check"], { encoding: "utf8" });
  assert.equal(run.status, 0, run.stdout + run.stderr);
});

test("the theme map lists every Sadim theme but the default, at palettes.json's version", () => {
  const ids = palettes.themes.filter(t => t.id !== "default-theme@mozilla.org").map(t => t.id);
  assert.deepEqual([...SadimThemeConfig.keys()], ids);
  for (const theme of palettes.themes.slice(1)) {
    const entry = SadimThemeConfig.get(theme.id);
    assert.equal(entry.version, palettes.version);
    assert.equal(entry.path, `resource://sadim-themes/${theme.name}/`);
    assert.equal(entry.inApp, true);
    const manifest = JSON.parse(read(`components/sadimaddons/themes/${theme.name}/manifest.json`));
    assert.equal(manifest.version, palettes.version);
    assert.equal(manifest.browser_specific_settings.gecko.id, theme.id);
  }
  const settings = read("components/sadimaddons/content/appearance-settings.mjs");
  for (const theme of palettes.themes) {
    assert.ok(settings.includes(`["${theme.name}", `), `Settings offers ${theme.name}`);
  }
});

test("every Appearance string is in English and Arabic", () => {
  const ids = rel => new Set([...read(rel).matchAll(/^([a-z][a-z0-9-]*) =/gm)].map(m => m[1]));
  const en = ids("components/sadimaddons/locales/en-US/appearance.ftl");
  const ar = ids("components/sadimaddons/locales/ar/appearance.ftl");
  assert.deepEqual([...ar].sort(), [...en].sort());
  const used = [
    ...read("components/sadimaddons/content/appearance-settings.mjs").matchAll(/l10nId: "([a-z-]+)"/g),
    ...read("components/sadimaddons/content/aboutaddons.mjs").matchAll(/setAttributes\(link, "(sadim-addons-[a-z-]+)"\)/g),
  ].map(m => m[1]);
  const settings = read("components/sadimaddons/content/appearance-settings.mjs");
  const lists = {
    mode: /const MODES = \[([^\]]+)\]/,
    accent: /const ACCENTS = \[([^\]]+)\]/,
    "text-size": /const TEXT_SIZES = \[([^\]]+)\]/,
  };
  for (const [part, re] of Object.entries(lists)) {
    for (const [, value] of settings.match(re)[1].matchAll(/"([a-z]+)"/g)) {
      used.push(`sadim-appearance-${part}-${value}`);
    }
  }
  for (const name of ["compact", "normal", "touch"]) {
    used.push(`sadim-appearance-density-${name}`);
  }
  for (const frame of ["tinted", "neutral"]) {
    used.push(`sadim-appearance-frame-${frame}`);
  }
  for (const theme of palettes.themes) {
    used.push(`sadim-appearance-theme-${theme.name}`);
  }
  for (const id of used) {
    assert.ok(en.has(id), `${id} in English`);
  }
  for (const theme of palettes.themes.slice(1)) {
    for (const [lang, strings] of [
      ["en", theme.en],
      ["ar", theme.ar],
    ]) {
      const messages = JSON.parse(read(`components/sadimaddons/themes/${theme.name}/_locales/${lang}/messages.json`));
      assert.equal(messages.themeName.message, strings.name, `${theme.name} ${lang}`);
    }
  }
});

test("every preference appearance.css reads has a default", () => {
  const prefs = read("settings/prefs.js");
  for (const [, name] of CSS.matchAll(/-moz-pref\("(sadim\.[a-zA-Z.]+)"/g)) {
    assert.ok(prefs.includes(`pref("${name}",`), `${name} in settings/prefs.js`);
  }
});

test("Wasl is packaged where Firefox's system add-on list does not reach, and installed from there", () => {
  const jar = read("extensions/wasl/jar.mn");
  assert.match(jar, /^\s*builtin-addons\/sadim\/wasl\/ \(extension\/\*\*\)$/m);
  assert.doesNotMatch(jar, /^\s*builtin-addons\/wasl\//m);
  const addons = read("components/sadimaddons/SadimAddons.sys.mjs");
  assert.ok(addons.includes('export const WASL_URL = "resource://builtin-addons/sadim/wasl/";'));
  assert.ok(addons.includes("installBuiltinAddon(WASL_URL)"));
  assert.ok(read("components/sadimaddons/sadimaddons.manifest").includes("browser-before-ui-startup"));
});
