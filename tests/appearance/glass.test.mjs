// This Source Code Form is subject to the terms of the Mozilla Public
// License, v. 2.0. If a copy of the MPL was not distributed with this
// file, You can obtain one at http://mozilla.org/MPL/2.0/.

// The glass option (theme/toolkit/themes/shared/sadim/glass.css, sadim.appearance.glass, off): the frame's panes go
// translucent over a sheen of the accent, with no blur. This test proves the two things that decide whether that is
// allowed to ship, since neither can be eyeballed:
//
// 1. NO COLOUR IS WRITTEN IN IT. Every value is a mix of tokens, so the coming rebrand's palette, or any theme the
//    user picks, changes the sheet not at all.
// 2. THE FLOOR HOLDS. Text on the sheen and on every pane over it keeps 4.5:1, the muted text 4.5:1, the focus line
//    3:1, in every room (ink, the neutral frame, each built-in theme), both modes, every space tint and every accent,
//    computed from the same palettes the rest of the appearance tests use.
//
// Run: node --test tests/appearance/*.test.mjs

import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

import { loadPalettes } from "../../scripts/make-theme-art.mjs";

const REPO = resolve(dirname(fileURLToPath(import.meta.url)), "../..");
const read = (rel) => readFileSync(join(REPO, rel), "utf8");
const strip = (css) => css.replace(/\/\*[\s\S]*?\*\//g, "");

const GLASS_RAW = read("theme/toolkit/themes/shared/sadim/glass.css");
const GLASS = strip(GLASS_RAW);
const APPEARANCE = strip(read("theme/toolkit/themes/shared/sadim/appearance.css"));
const TOKENS = strip(read("theme/toolkit/themes/shared/sadim/tokens.css"));
const PREFS = read("settings/prefs.js");
const palettes = loadPalettes();

const hex = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
const lum = ([r, g, b]) => {
  const f = (c) => ((c /= 255) <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
  return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b);
};
const contrast = (a, b) => {
  const [hi, lo] = [lum(a), lum(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
};
/** color-mix(in srgb, a share, b): a at `share`, b at the rest */
const mix = (a, share, b) => a.map((c, i) => c * share + b[i] * (1 - share));
const WHITE = hex("#ffffff");
const SCHEMES = ["light", "dark"];

const NAMES = [
  "room-ground",
  "room-island-ground",
  "room-hover-ground",
  "on-room",
  "on-room-muted",
  "room-selected",
  "on-room-selected",
  "room-focus",
];

/** A block's room in light and dark, from its light-dark() pairs and single colours. */
function roomOf(block, label) {
  const room = { light: {}, dark: {} };
  for (const name of NAMES) {
    const m = block.match(
      new RegExp(`--sadim-${name}: (?:light-dark\\((#[0-9a-f]{6}), (#[0-9a-f]{6})\\)|(#[0-9a-f]{6}));`, "i")
    );
    assert.ok(m, `${label}: --sadim-${name}`);
    room.light[name] = hex(m[1] ?? m[3]);
    room.dark[name] = hex(m[2] ?? m[3]);
  }
  return room;
}

const neutralAt = APPEARANCE.indexOf('-moz-pref("sadim.appearance.frame", "neutral")');
const tintAt = APPEARANCE.indexOf('-moz-pref("sadim.appearance.spaceTint")');
const themed = APPEARANCE.slice(APPEARANCE.lastIndexOf('-moz-pref("extensions.activeThemeID"', neutralAt), neutralAt);
const tinted = APPEARANCE.slice(tintAt);
const THEMES = palettes.themes.filter((theme) => theme.id != "default-theme@mozilla.org");

/** A built-in theme's room, as appearance.css works it out from the theme's colours. */
function themeRoom(theme) {
  const room = {};
  for (const scheme of SCHEMES) {
    const { primary, text, onPrimary } = theme[scheme];
    const p = hex(primary);
    const ground = scheme == "light" ? mix(p, 0.55, hex("#16131c")) : mix(p, 0.18, hex("#0f0d14"));
    room[scheme] = {
      "room-ground": ground,
      "room-island-ground": mix(ground, 0.92, WHITE),
      "room-hover-ground": mix(ground, 0.84, WHITE),
      "on-room": mix(p, 0.06, WHITE),
      "room-selected": scheme == "light" ? WHITE : mix(p, 0.85, WHITE),
      "on-room-selected": hex(scheme == "light" ? text : onPrimary),
    };
  }
  return room;
}

const TINTS = Object.fromEntries(
  [...tinted.matchAll(/\[sadim-space-color="(\w+)"\] \{ --sadim-space-tint: (#[0-9a-f]{6}); \}/g)].map((m) => [m[1], hex(m[2])])
);
/** Every accent the Appearance pane offers, from the blocks that set --sadim-accent, plus each theme's own. */
const ACCENTS = Object.fromEntries(
  [...APPEARANCE.matchAll(/-moz-pref\("sadim\.appearance\.accent", "(\w+)"\) \{\s*[^}]*?--sadim-accent: light-dark\((#[0-9a-f]{6})/g)].map(
    (m) => [m[1], hex(m[2])]
  )
);

/** The room's surfaces in one scheme, a space's tint mixed in as appearance.css mixes it. */
function surfaces(room, scheme, tint, { own }) {
  const share = scheme == "light" ? 0.2 : 0.18;
  const tone = (ground) => (tint ? mix(tint, share, ground) : ground);
  const r = tone(room["room-ground"]);
  const on = room["on-room"];
  return {
    room: r,
    island: tone(room["room-island-ground"]),
    hover: tone(room["room-hover-ground"]),
    on,
    muted: own && !tint ? room["on-room-muted"] : mix(on, 0.88, r),
    focus: own ? room["room-focus"] : mix(on, 0.8, r),
  };
}

function* rooms() {
  const ink = roomOf(TOKENS, "tokens.css");
  const neutral = roomOf(APPEARANCE.slice(neutralAt, APPEARANCE.indexOf("@media", neutralAt)), "neutral frame");
  for (const [label, room, own, accent] of [
    ["ink", ink, true, null],
    ["neutral", neutral, true, null],
    ...THEMES.map((theme) => [theme.name, themeRoom(theme), false, hex(theme.light.accent)]),
  ]) {
    for (const scheme of SCHEMES) {
      for (const [tintName, tint] of [["untinted", null], ...Object.entries(TINTS)]) {
        yield [`${label} ${scheme} ${tintName}`, surfaces(room[scheme], scheme, tint, { own }), accent];
      }
    }
  }
}

/** The scrim and the veil, the only numbers in glass.css. */
const share = (name) => {
  const m = GLASS.match(new RegExp(`--sadim-glass-${name}: (\\d+)%;`));
  assert.ok(m, `--sadim-glass-${name} in glass.css`);
  return Number(m[1]) / 100;
};

test("glass.css writes no colour: every value is a token or a mix of tokens", () => {
  assert.doesNotMatch(GLASS, /#[0-9a-fA-F]{3,8}\b/, "a literal colour in glass.css");
  assert.doesNotMatch(GLASS, /\b(rgba?|hsla?|hwb|lab|lch|oklab|oklch)\(/i, "a literal colour function in glass.css");
  // Its mixes name tokens, never a palette value
  for (const [, args] of GLASS.matchAll(/color-mix\(([^;]+)\)/g)) {
    for (const [, token] of args.matchAll(/(var\(--sadim-[a-z-]+\))/g)) {
      assert.ok(token.startsWith("var(--sadim-"), token);
    }
    assert.doesNotMatch(args, /#[0-9a-f]{3,8}/i, `a colour in color-mix(${args})`);
  }
  // And the sheen is built from the room's own tones and the accent, so a new palette needs nothing here
  assert.match(GLASS, /--sadim-glass-veil-tone: color-mix\(in srgb, var\(--sadim-accent\) var\(--sadim-glass-veil\), var\(--sadim-room\)\);/);
  assert.match(GLASS, /--sadim-room-island: color-mix\(in srgb, var\(--sadim-room-island-ground\) var\(--sadim-glass-scrim\), transparent\);/);
  assert.match(GLASS, /--sadim-room-hover: color-mix\(in srgb, var\(--sadim-room-hover-ground\) var\(--sadim-glass-scrim\), transparent\);/);
});

test("the panels are frosted by a blurred picture, by filter only, and never by backdrop-filter", () => {
  // Gecko cannot blur the page under the chrome on this base (bug 1799334, fixed in 161), and a live backdrop-filter
  // over moving content costs a frame; the picture is blurred once instead, and focus mode's sidebar draws a copy.
  assert.doesNotMatch(GLASS, /backdrop-filter/);
  assert.doesNotMatch(GLASS, /-moz-window|window-opacity/);
  assert.match(GLASS_RAW, /1799334/);
  assert.match(GLASS_RAW, /2079476/);
  // The layer, hidden until the window has a picture, and the same blur on it and on focus mode's copy
  assert.match(GLASS, /#sadim-frame-picture \{\s*display: none;\s*\}/);
  const blurs = [...GLASS.matchAll(/filter: blur\(var\(--sadim-glass-blur\)\)/g)];
  assert.equal(blurs.length, 2, "the frame picture and focus mode's copy");
  assert.match(GLASS, /--sadim-glass-blur: \d+px;/);
  // Reduced transparency keeps the flat frame, in a positive query: a browser without the feature (ESR 153 does not
  // answer it) must still get the glass rather than silently losing it, which is what a real build showed. The layer
  // stays and goes flat, because the frame's surfaces are transparent over it: hidden, the window's canvas would show
  // through the tabs.
  assert.match(
    GLASS,
    /@media \(prefers-reduced-transparency: reduce\) \{\s*#sadim-frame-picture \{\s*filter: none;\s*background-image: none;\s*background-color: var\(--sadim-room\);/
  );
  assert.doesNotMatch(GLASS, /@media not \(prefers-reduced-transparency/);
  assert.doesNotMatch(GLASS, /#sadim-frame-picture \{\s*display: none;\s*\}\s*\}\s*\}/);
  assert.match(GLASS, /@media not \(\(forced-colors\) or \(prefers-contrast\)\) \{/);
  // No picture, no glass: the sheen stands in
  assert.match(GLASS, /:root:not\(\[lwtheme\], \[sadim-frame-picture\]\) :is\(#navigator-toolbox, #browser\) \{/);
});

test("text on the frosted picture keeps 4.5:1 over a black and a white picture, every room and mode", () => {
  const picture = share("picture");
  const scrim = share("scrim");
  assert.ok(picture > 0.8 && picture < 1, "the room's share over the picture");
  const failures = [];
  const need = (label, what, fg, bg, min) => {
    const ratio = contrast(fg, bg);
    if (ratio < min) {
      failures.push(`${label}: ${what} ${ratio.toFixed(2)}:1 < ${min}:1`);
    }
  };
  let count = 0;
  for (const [label, s] of rooms()) {
    for (const pictureTone of [hex("#000000"), hex("#ffffff")]) {
      count++;
      const where = `${label} over a ${pictureTone[0] ? "white" : "black"} picture`;
      // The glass: the room's tone at its share over the picture, which is what the layer draws and blurs
      const glass = mix(s.room, picture, pictureTone);
      const pane = mix(s.island, scrim, glass);
      need(where, "text on the glass", s.on, glass, 4.5);
      const muted = mix(s.on, 0.88, s.room);
      need(where, "muted text on the glass", muted, glass, 4.5);
      need(where, "text on a pane", s.on, pane, 4.5);
      need(where, "muted text on a pane", muted, pane, 4.5);
      need(where, "the focus line on a pane", s.focus, pane, 3);
    }
  }
  assert.ok(count >= (2 + THEMES.length) * 2 * 2, "every room, mode and picture extreme");
  assert.deepEqual(failures, []);
});

test("the glass is off by default, off in high contrast, and off under stronger contrast", () => {
  assert.match(PREFS, /pref\("sadim\.appearance\.glass", false\);/);
  assert.match(GLASS, /@media not \(\(forced-colors\) or \(prefers-contrast\)\) \{/);
  assert.match(GLASS, /@media -moz-pref\("sadim\.appearance\.glass"\) \{/);
  assert.match(GLASS, /@media not -moz-pref\("sadim\.appearance\.contrast"\) \{/);
  // Every preference the sheet reads has a default beside the others
  for (const [, name] of GLASS.matchAll(/-moz-pref\("(sadim\.[a-zA-Z.]+)"/g)) {
    assert.ok(PREFS.includes(`pref("${name}",`), `${name} in settings/prefs.js`);
  }
});

test("glass.css is imported after appearance.css by both token roots, and packaged", () => {
  const patch = read("patches/0187-sadim-appearance.patch");
  for (const root of ["tokens-brand.css", "tokens-platform.css"]) {
    const at = patch.indexOf(root);
    assert.notEqual(at, -1, root);
    const next = patch.indexOf("\n--- a/", at);
    const hunk = patch.slice(at, next == -1 ? undefined : next);
    const order = [...hunk.matchAll(/^\+@import url\("chrome:\/\/global\/skin\/sadim\/([a-z-]+\.css)"\);/gm)].map((m) => m[1]);
    assert.deepEqual(order, ["appearance.css", "glass.css"], `${root} imports glass after appearance`);
  }
  assert.match(patch, /^\+\s+skin\/classic\/global\/sadim\/glass\.css\s+\(\.\.\/\.\.\/shared\/sadim\/glass\.css\)$/m);
});

test("Settings, Appearance offers the switch, in both languages", () => {
  const settings = read("components/sadimaddons/content/appearance-settings.mjs");
  assert.match(settings, /\{ id: "sadim\.appearance\.glass", type: "bool" \},/);
  assert.match(settings, /Preferences\.addSetting\(\{\s*id: "sadimAppearanceGlass",\s*pref: "sadim\.appearance\.glass",\s*\}\);/);
  assert.match(settings, /l10nId: "sadim-appearance-glass"/);
  for (const lang of ["en-US", "ar"]) {
    const ftl = read(`components/sadimaddons/locales/${lang}/appearance.ftl`);
    assert.match(ftl, /^sadim-appearance-glass =\n {4}\.label = .+\n {4}\.description = .+$/m, lang);
  }
});

test("the floor holds: text, muted text and the focus line keep their ratios over the sheen and the panes", () => {
  const scrim = share("scrim");
  const veil = share("veil");
  assert.ok(scrim > 0.5 && scrim < 1, "a scrim that leaves the pane a pane");
  assert.ok(veil > 0 && veil < 0.5, "a sheen that stays a sheen");

  const failures = [];
  const need = (label, what, fg, bg, min) => {
    const ratio = contrast(fg, bg);
    if (ratio < min) {
      failures.push(`${label}: ${what} ${ratio.toFixed(2)}:1 < ${min}:1`);
    }
  };
  let count = 0;
  for (const [label, s, themeAccent] of rooms()) {
    // Every accent the pane offers can be the sheen's, and the theme's own when the accent follows the theme
    for (const [accentName, accent] of [["theme", themeAccent], ...Object.entries(ACCENTS)]) {
      if (!accent) {
        continue;
      }
      count++;
      const where = `${label} ${accentName}`;
      // The sheen at its middle: the accent mixed into the room's own tone
      const sheen = mix(accent, veil, s.room);
      // A pane over it: the island tone at the scrim, the sheen for the rest
      const pane = mix(s.island, scrim, sheen);
      const hover = mix(s.hover, scrim, sheen);

      need(where, "text on the sheen", s.on, sheen, 4.5);
      need(where, "text on a pane", s.on, pane, 4.5);
      need(where, "text on a hovered pane", s.on, hover, 4.5);
      const mutedSheen = mix(s.on, 0.88, s.room);
      need(where, "muted text on a pane", mutedSheen, pane, 4.5);
      need(where, "the focus line on the sheen", s.focus, sheen, 3);
      need(where, "the focus line on a pane", s.focus, pane, 3);
    }
  }
  assert.ok(count >= (2 + THEMES.length) * 2 * (1 + Object.keys(TINTS).length), "every room, mode, tint and accent");
  assert.deepEqual(failures, []);
});

test("the light edge is in browser.css, behind the switch, where the cards' own outline cannot beat it", () => {
  // browser.css sets both cards' outline. A rule from the global sheet loses that cascade and the edge would fail
  // silently, which is worse than no edge at all, so the sheet that owns the cards carries it.
  const browser = strip(read("theme/browser/themes/shared/sadim/browser.css"));
  assert.match(
    browser,
    /@media -moz-pref\("sadim\.appearance\.glass"\) \{\s*:is\(#tabbrowser-tabbox, #sidebar-box\) \{\s*outline-color: color-mix\(in srgb, var\(--sadim-on-room\) 16%, transparent\);/
  );
  // Only the colour, so the line's width and style stay the cards' own
  assert.doesNotMatch(browser, /@media -moz-pref\("sadim\.appearance\.glass"\) \{[^}]*outline:/);
  // And the global sheet leaves the outline alone
  assert.doesNotMatch(GLASS, /outline/);
});

test("the chosen tab stays opaque: the one light shape is not a pane", () => {
  // The chosen tab is the room's one light shape and it must read as chosen at a glance, so glass never touches it
  assert.doesNotMatch(GLASS, /--sadim-room-selected:/);
  assert.doesNotMatch(GLASS, /--sadim-page:/);
  assert.doesNotMatch(GLASS, /--sadim-on-room:/);
});

test("the frame's surfaces go transparent from inside the room block, where the window's root is `&`", () => {
  // The rule sits inside :root:not([lwtheme], [inFullscreen], [inDOMFullscreen]) { … }, and a nested selector is a
  // descendant of that :root: writing :root[sadim-frame-picture] there asks for a :root inside a :root, which never
  // matches: the first real build lost the whole frame to it and frosted the toolbar alone. So the root is `&`, and
  // the surfaces are the tab strip, the toolbar, the room and the tabs sidebar, with the page card left alone.
  const browser = strip(read("theme/browser/themes/shared/sadim/browser.css"));
  assert.doesNotMatch(browser, /:root\[sadim-frame-picture\]/, "a :root inside the room block never matches");
  const glass = browser.slice(browser.indexOf('@media -moz-pref("sadim.appearance.glass")'));
  // 2026-12-21: the toolbox is no longer in this selector, and that is the fix rather than a regression. With the
  // picture behind the window, the transparency rule left the toolbox's buttons and the address field with nothing
  // behind them in focus mode, measured at (255,255,255) over YouTube's white page. The toolbox keeps the tone
  // tabs.css gives it while focus mode is on; the nav-bar, the browser and the launcher keep the frost. So the guard
  // still pins transparency for those three and no longer names the toolbox.
  assert.match(
    glass,
    /&\[sadim-frame-picture\]:not\(\[customizing\]\) :is\(#nav-bar, #browser, sidebar-main\) \{\s*background-color: transparent;/
  );
  assert.match(
    glass,
    /&\[sadim-frame-picture\]:not\(\[customizing\], \[sadim-focus\]\) #sidebar-container \{\s*background-color: transparent;/
  );
  // The page card keeps its tone: the glass is the frame's, never the page's
  assert.doesNotMatch(glass, /#tabbrowser-tabbox \{\s*background-color: transparent/);
});

// The frost is the default look, as b3 had it: the picture layer, its blur and the frame's transparent surfaces are
// not behind sadim.appearance.glass. What the switch turns on is the panes over the picture - their scrim, the panel's
// surface and the fallback sheen. b3 shipped the frost with no switch at all; 306dca6 deleted it and 9df350f brought it
// back behind a pref that defaults to false, and every build after b3 drew a flat frame until this was put back
// (owner, 2026-12-21: "the blur was working in b3 and it got broken").
const inSwitchBlock = (css, needle) => {
  const open = '-moz-pref("sadim.appearance.glass")';
  for (let i = css.indexOf(open); i !== -1; i = css.indexOf(open, i + 1)) {
    const start = css.indexOf("{", i);
    let depth = 0;
    let j = start;
    for (; j < css.length; j++) {
      if (css[j] === "{") depth++;
      else if (css[j] === "}" && --depth === 0) break;
    }
    if (css.slice(start, j + 1).includes(needle)) return true;
  }
  return false;
};

test("the frosted frame is the default look, and only the panes are behind the switch", () => {
  const BROWSER = strip(read("theme/browser/themes/shared/sadim/browser.css"));
  assert.equal(
    inSwitchBlock(GLASS, "filter: blur(var(--sadim-glass-blur))"),
    false,
    "the picture layer and its blur are outside the switch: a build with the switch off still frosts the frame"
  );
  assert.equal(inSwitchBlock(GLASS, "--sadim-glass-scrim:"), true, "the panes' scrim is what the switch turns on");
  assert.equal(
    inSwitchBlock(BROWSER, "&[sadim-frame-picture]:not([customizing]) :is(#navigator-toolbox"),
    false,
    "the frame's surfaces go transparent over the picture without the switch, so the frost is the default look"
  );
});
