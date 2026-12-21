/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/. */

// Fingerprinting protection (components/sadimshield/SadimShieldFingerprintRules.sys.mjs
// and SadimShieldFingerprinting.sys.mjs): docs/SHIELD.md section 13.
// Run: node --test tests/shield/*.test.mjs

import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import vm from "node:vm";

import {
  ADDITIONS,
  MODES,
  NEVER,
  addTokens,
  adds,
  exceptionsFor,
  missing,
} from "../../components/sadimshield/SadimShieldFingerprintRules.sys.mjs";

const root = new URL("../../", import.meta.url);
const read = path => readFileSync(new URL(path, root), "utf8");

// Every target in Firefox ESR 153.9.0, in the order of
// toolkit/components/resistfingerprinting/RFPTargets.inc (values 1 to 80, then
// 0 and 127).
const TARGETS = [
  "TouchEvents", "PointerEvents", "KeyboardEvents", "ScreenOrientation", "SpeechSynthesis",
  "CSSPrefersColorScheme", "CSSPrefersReducedMotion", "CSSPrefersContrast", "CanvasRandomization",
  "CanvasImageExtractionPrompt", "CanvasExtractionFromThirdPartiesIsBlocked",
  "CanvasExtractionBeforeUserInputIsBlocked", "JSLocale", "NavigatorAppVersion", "NavigatorBuildID",
  "NavigatorHWConcurrency", "NavigatorOscpu", "NavigatorPlatform", "NavigatorUserAgent", "PdfjsSpoof",
  "StreamVideoFacingMode", "JSDateTimeUTC", "JSMathFdlibm", "Gamepad", "HttpUserAgent", "WindowOuterSize",
  "WindowScreenXY", "WindowInnerScreenXY", "ScreenPixelDepth", "ScreenRect", "ScreenAvailRect",
  "VideoElementMozFrames", "VideoElementMozFrameDelay", "VideoElementPlaybackQuality", "ReduceTimerPrecision",
  "WidgetEvents", "MediaDevices", "MediaCapabilities", "AudioSampleRate", "NetworkConnection",
  "WindowDevicePixelRatio", "MouseEventScreenPoint", "FontVisibilityBaseSystem", "FontVisibilityLangPack",
  "DeviceSensors", "FrameRate", "RoundWindowSize", "UseStandinsForNativeColors", "AudioContext", "MediaError",
  "DOMStyleOsxFontSmoothing", "CSSDeviceSize", "CSSColorInfo", "CSSResolution", "CSSPrefersReducedTransparency",
  "CSSInvertedColors", "CSSVideoDynamicRange", "CSSPointerCapabilities", "WebGLRenderCapability",
  "WebGLRenderInfo", "SiteSpecificZoom", "FontVisibilityRestrictGenerics", "WebVTT", "WebGPULimits",
  "WebGPUIsFallbackAdapter", "WebGPUSubgroupSizes", "JSLocalePrompt", "ScreenAvailToResolution",
  "UseHardcodedFontSubstitutes", "DiskStorageLimit", "WebCodecs", "MaxTouchPoints", "MaxTouchPointsCollapse",
  "NavigatorHWConcurrencyTiered", "WebGLRandomization", "EfficientCanvasRandomization", "WebGLVendorSanitize",
  "WebGLVendorConstant", "WebGLVendorRandomize", "WebGLRendererConstant",
  "IsAlwaysEnabledForPrecompute", "AllTargets",
];

// The desktop defaults: RFPTargetsDefault.inc (fpp, Strict and private
// windows) and RFPTargetsDefaultBaseline.inc (baseline, Standard).
const DEFAULTS = {
  fpp: [
    "CanvasRandomization",
    "EfficientCanvasRandomization",
    "FontVisibilityLangPack",
    "JSMathFdlibm",
    "ScreenAvailToResolution",
    "NavigatorHWConcurrencyTiered",
    "MaxTouchPointsCollapse",
  ],
  baseline: ["EfficientCanvasRandomization", "ScreenAvailToResolution", "MaxTouchPointsCollapse"],
};

// Neither added nor in NEVER, each for its reason in the research document's
// table (docs/research/2026-12-18-fingerprinting-protection.md).
const LEFT_OUT = {
  IsAlwaysEnabledForPrecompute: "Gecko's own, not a protection",
  WebGLRandomization: "changes nothing while EfficientCanvasRandomization is on, in both modes",
  WebGLVendorSanitize:
    "the vendor names little beyond the maker, and ESR 153's names match neither Firefox nor Nightly (bug 2055176)",
  PdfjsSpoof: "pdfjs.disabled is false unless about:config or a policy sets it, so the lists already read the same",
  DOMStyleOsxFontSmoothing: "macOS only, and Sadim has no macOS build",
  WebVTT: "loads every caption track, shown or not, which costs data",
};

test("the switch adds only Gecko's targets, none on already, none of NEVER", () => {
  const names = new Set(TARGETS);
  assert.deepEqual(MODES, ["fpp", "baseline"]);
  for (const mode of MODES) {
    assert.ok(ADDITIONS[mode].length > 0, mode);
    for (const target of ADDITIONS[mode]) {
      assert.ok(names.has(target), `${target} is a target in ESR 153`);
      assert.ok(!NEVER.includes(target), `${target} is never added`);
      assert.ok(!DEFAULTS[mode].includes(target), `${target} is already on in ${mode}`);
      assert.ok(!(target in LEFT_OUT), target);
    }
    assert.equal(new Set(ADDITIONS[mode]).size, ADDITIONS[mode].length, `${mode} has no repeats`);
  }
  for (const target of NEVER) {
    assert.ok(names.has(target), `${target} is a target in ESR 153`);
  }
  // Standard gets exactly what Strict gets.
  assert.deepEqual(
    [...new Set([...DEFAULTS.baseline, ...ADDITIONS.baseline])].sort(),
    [...new Set([...DEFAULTS.fpp, ...ADDITIONS.fpp])].sort()
  );
});

test("every ESR 153 target is either on already, added, never added, or left out for a reason", () => {
  for (const target of TARGETS) {
    const places = [
      DEFAULTS.fpp.includes(target) || DEFAULTS.baseline.includes(target),
      ADDITIONS.fpp.includes(target) || ADDITIONS.baseline.includes(target),
      NEVER.includes(target),
      target in LEFT_OUT,
    ];
    // Strict's defaults that Standard lacks are on already and added.
    const twice = DEFAULTS.fpp.includes(target) && ADDITIONS.baseline.includes(target);
    assert.equal(places.filter(Boolean).length, twice ? 2 : 1, target);
  }
});

test("what the owner's rules keep real is never added", () => {
  // Phone or computer, language and formats, time zone, the user agent.
  for (const target of [
    "TouchEvents",
    "PointerEvents",
    "MaxTouchPoints",
    "ScreenOrientation",
    "ScreenRect",
    "ScreenAvailRect",
    "CSSDeviceSize",
    "CSSPointerCapabilities",
    "WindowDevicePixelRatio",
    "JSLocale",
    "JSDateTimeUTC",
    "NavigatorUserAgent",
    "HttpUserAgent",
    "NavigatorPlatform",
    "AllTargets",
  ]) {
    assert.ok(NEVER.includes(target), target);
  }
});

test("the added-targets preference keeps what else is there", () => {
  for (const mode of MODES) {
    const ours = ADDITIONS[mode].map(t => `+${t}`);
    assert.equal(addTokens("", mode), ours.join(","));
    assert.equal(addTokens(addTokens("", mode), mode), ours.join(","), "adding twice adds once");
    const mine = "-JSMathFdlibm,+Gamepad";
    assert.equal(addTokens(mine, mode), [mine, ...ours].join(","));
    // A removal already there stays: Gecko reads left to right, so the
    // switch's addition after it wins while the switch is on.
    assert.equal(addTokens("-WebGLRendererConstant", mode), ["-WebGLRendererConstant", ...ours].join(","));
    // An addition a later removal undoes is not on, so the switch adds it again.
    const undone = "+MediaError,-MediaError";
    assert.ok(adds(addTokens(undone, mode), "MediaError"), mode);
    // A target already on is not the switch's, and its exceptions leave it.
    const before = "+MediaError,+AllTargets,-WindowOuterSize";
    assert.deepEqual(missing(before, mode), ["WindowOuterSize"]);
    assert.equal(addTokens(before, mode), `${before},+WindowOuterSize`);
  }
});

test("adds reads an exception left to right, as Gecko does", () => {
  assert.equal(adds("", "MediaError"), false);
  assert.equal(adds("+MediaError", "MediaError"), true);
  assert.equal(adds("+MediaError,-MediaError", "MediaError"), false);
  assert.equal(adds("-AllTargets,+MediaError", "MediaError"), true);
  assert.equal(adds("+AllTargets", "MediaError"), true);
  assert.equal(adds("+AllTargets,-MediaError", "MediaError"), false);
  // Gecko does not trim, and a token must start with + or -.
  assert.equal(adds("-Gamepad, +MediaError", "MediaError"), false);
  assert.equal(adds("MediaError", "MediaError"), false);
});

// A model of nsRFPService in ESR 153: CreateOverridesFromText,
// SetFingerprintingOverrides and GetOverriddenFingerprintingSettingsForURI.
function fromText(text, base) {
  const out = new Set(base);
  for (const token of text.split(",")) {
    const name = token.slice(1);
    if (!TARGETS.includes(name) || name == "IsAlwaysEnabledForPrecompute") {
      continue;
    }
    const names = name == "AllTargets" ? TARGETS : [name];
    for (const n of names) {
      if (token[0] == "+") {
        out.add(n);
      } else if (token[0] == "-") {
        out.delete(n);
      }
    }
  }
  return out;
}

/**
 * The targets on for a document in one mode.
 *
 * @param {object} o
 * @param {string} o.mode "fpp" or "baseline".
 * @param {string} o.added The mode's added-targets preference.
 * @param {object[]} o.records Mozilla's list, then the granular preferences' entries.
 * @param {string} o.top The top-level page's registrable domain.
 * @param {string} [o.frame] A third-party frame's registrable domain.
 */
function targetsFor({ mode, added, records, top, frame }) {
  const global = fromText(added, DEFAULTS[mode]);
  const baseline = mode == "baseline";
  const map = new Map();
  for (const r of records) {
    if (!!r.isBaseline != baseline) {
      continue;
    }
    const key = r.thirdPartyDomain ? `${r.firstPartyDomain},${r.thirdPartyDomain}` : r.firstPartyDomain;
    map.set(key, fromText(r.overrides, global));
  }
  let result = map.get("*");
  const keys = frame ? [`${top},*`, `*,${frame}`, `${top},${frame}`] : [`${top},*`, top];
  for (const key of keys) {
    result = map.get(key) ?? result;
  }
  return [...(result ?? global)].sort();
}

// Mozilla's records as they are today (Remote Settings,
// fingerprinting-protection-overrides, 2026-12-18), plus made-up ones for the
// scopes Mozilla could use.
const MOZILLA = [
  {
    firstPartyDomain: "google.com",
    overrides: "-CanvasRandomization,-WebGLVendorRandomize,-WebGLVendorConstant,-WebGLVendorSanitize",
    isBaseline: false,
  },
  { firstPartyDomain: "google.com", overrides: "-CanvasRandomization,-EfficientCanvasRandomization", isBaseline: true },
  { firstPartyDomain: "wpt.fyi", overrides: "-CanvasRandomization" },
  { firstPartyDomain: "*", thirdPartyDomain: "maps.example", overrides: "-EfficientCanvasRandomization" },
  { firstPartyDomain: "shop.example", thirdPartyDomain: "*", overrides: "+WindowOuterSize" },
  { firstPartyDomain: "news.example", thirdPartyDomain: "player.example", overrides: "-JSMathFdlibm" },
];

// The granular preferences' entries, read as Gecko reads them: each mode's
// preference feeds that mode's exceptions only.
const prefEntries = (sites, mode) =>
  exceptionsFor({ sites, records: MOZILLA, mode }).map(e => ({ ...e, isBaseline: mode == "baseline" }));

const SITES = ["google.com", "wpt.fyi", "shop.example", "news.example", "plain.example"];
const FRAMES = [undefined, "maps.example", "player.example", "ads.example"];

test("a site turned off gets exactly what it gets with the switch off, in every place", () => {
  for (const mode of MODES) {
    const added = addTokens("", mode);
    const entries = prefEntries(SITES, mode);
    for (const top of SITES) {
      for (const frame of FRAMES) {
        const off = targetsFor({ mode, added: "", records: MOZILLA, top, frame });
        const onButOff = targetsFor({ mode, added, records: [...MOZILLA, ...entries], top, frame });
        assert.deepEqual(onButOff, off, `${mode} ${top} ${frame ?? "(top)"}`);
      }
    }
  }
});

test("every other site gets the additions on top of what it has, Mozilla's exceptions kept", () => {
  for (const mode of MODES) {
    const added = addTokens("", mode);
    const entries = prefEntries(["plain.example"], mode);
    for (const top of ["google.com", "wpt.fyi", "other.example"]) {
      for (const frame of FRAMES) {
        const where = `${mode} ${top} ${frame ?? "(top)"}`;
        const on = targetsFor({ mode, added, records: [...MOZILLA, ...entries], top, frame });
        const off = targetsFor({ mode, added: "", records: MOZILLA, top, frame });
        // Another site turned off changes nothing here.
        assert.deepEqual(on, targetsFor({ mode, added, records: MOZILLA, top, frame }), where);
        // Nothing on with the switch off goes, and only the switch's targets come.
        for (const target of off) {
          assert.ok(on.includes(target), `${where} keeps ${target}`);
        }
        for (const target of on) {
          assert.ok(off.includes(target) || ADDITIONS[mode].includes(target), `${where} gets ${target}`);
        }
      }
    }
    // A site Mozilla has no exception for gets every addition.
    const other = targetsFor({ mode, added, records: MOZILLA, top: "other.example" });
    assert.deepEqual(other, [...new Set([...DEFAULTS[mode], ...ADDITIONS[mode]])].sort(), mode);
  }
  // Google keeps its own exception and gets the constant renderer, as
  // Mozilla's record for it leaves it (Mozilla bug 2036879). The exception
  // keeps canvas randomization off there in Standard too, where the switch
  // adds it.
  for (const mode of MODES) {
    const google = targetsFor({ mode, added: addTokens("", mode), records: MOZILLA, top: "google.com" });
    assert.ok(google.includes("WebGLRendererConstant"), mode);
    assert.ok(!google.includes("CanvasRandomization"), mode);
  }
});

test("exceptionsFor writes what Gecko needs and nothing empty", () => {
  assert.deepEqual(exceptionsFor({ sites: [], records: MOZILLA, mode: "fpp" }), []);
  const plain = exceptionsFor({ sites: ["plain.example", "plain.example"], records: [], mode: "fpp" });
  const removals = ADDITIONS.fpp.map(t => `-${t}`).join(",");
  assert.deepEqual(plain, [
    { firstPartyDomain: "plain.example", thirdPartyDomain: "*", overrides: removals },
    { firstPartyDomain: "plain.example", overrides: removals },
  ]);
  // Mozilla's text first, then the switch's removals.
  const [, google] = exceptionsFor({ sites: ["google.com"], records: MOZILLA, mode: "fpp" });
  assert.equal(google.overrides, `${MOZILLA[0].overrides},${removals}`);
  // A target Mozilla's text adds stays.
  const [shop] = exceptionsFor({ sites: ["shop.example"], records: MOZILLA, mode: "fpp" });
  assert.equal(shop.thirdPartyDomain, "*");
  assert.ok(!shop.overrides.includes("-WindowOuterSize"));
  // Baseline entries come from baseline records only.
  const [, baseline] = exceptionsFor({ sites: ["google.com"], records: MOZILLA, mode: "baseline" });
  assert.match(baseline.overrides, /^-CanvasRandomization,-EfficientCanvasRandomization,/);
  // A frame record of Mozilla's gets an entry under the site.
  const frames = exceptionsFor({ sites: ["plain.example"], records: MOZILLA, mode: "fpp" });
  assert.ok(frames.some(e => e.thirdPartyDomain == "maps.example"));
  assert.ok(!frames.some(e => e.thirdPartyDomain == "player.example"), "another site's frame record stays its own");
  // Only the targets the switch added come off.
  const [, mediaOnly] = exceptionsFor({ sites: ["plain.example"], records: [], mode: "fpp", owned: ["MediaError"] });
  assert.equal(mediaOnly.overrides, "-MediaError");
  // Exceptions already in the preference stay, and a site off builds on its own.
  const own = [
    { firstPartyDomain: "plain.example", overrides: "+Gamepad" },
    { firstPartyDomain: "kept.example", overrides: "-JSMathFdlibm" },
  ];
  assert.deepEqual(exceptionsFor({ sites: [], records: MOZILLA, mode: "fpp", own }), own);
  const merged = exceptionsFor({ sites: ["plain.example"], records: [], mode: "fpp", own });
  assert.deepEqual(merged[0], own[1]);
  assert.ok(merged.some(e => !e.thirdPartyDomain && e.firstPartyDomain == "plain.example" && e.overrides == `+Gamepad,${removals}`));
  assert.equal(merged.filter(e => e.firstPartyDomain == "plain.example" && !e.thirdPartyDomain).length, 1);
  // Broken records are skipped.
  assert.deepEqual(
    exceptionsFor({ sites: ["plain.example"], records: [null, {}, { firstPartyDomain: 1, overrides: "" }], mode: "fpp" }),
    plain
  );
});

test("on by default, no connection, never resist fingerprinting, not in the Tor window", () => {
  const prefs = read("settings/prefs.js");
  assert.match(prefs, /^pref\("sadim\.shield\.fingerprinting", true\);$/m);
  assert.doesNotMatch(prefs, /^pref\("privacy\.(resistFingerprinting|fingerprintingProtection|baselineFingerprintingProtection)/m);
  const module = read("components/sadimshield/SadimShieldFingerprinting.sys.mjs");
  const rules = read("components/sadimshield/SadimShieldFingerprintRules.sys.mjs");
  const code = [module, rules].map(text => text.replace(/\/\*[\s\S]*?\*\/|\/\/.*$/gm, "")).join("\n");
  assert.doesNotMatch(code, /resistFingerprinting/);
  assert.doesNotMatch(code, /\bfetch\(|XMLHttpRequest|https?:\/\/|\.sync\(|\.maybeSync\(/);
  // Mozilla's list is read from the profile only, and a read that fails is not
  // taken for an empty list.
  const reads = [...code.matchAll(/RemoteSettings\(COLLECTION\)\.get\(([^)]*)\)/g)].map(m => m[1]);
  assert.deepEqual(reads, ["PROFILE_ONLY"]);
  assert.match(
    module,
    /const PROFILE_ONLY = Object\.freeze\(\{ syncIfEmpty: false, dumpFallback: false, emptyListFallback: false \}\);/
  );
  assert.match(module, /const TOR_PREF = "sadim\.tor\.window\.instance";/);
  assert.match(read("components/tor/profile/tor-window-prefs.js"), /^user_pref\("sadim\.tor\.window\.instance", true\);$/m);
  // Every SShield preference it reads ships in prefs.js.
  for (const m of module.matchAll(/"(sadim\.shield\.[A-Za-z.]+)"/g)) {
    assert.match(prefs, new RegExp(`^pref\\("${m[1].replace(/\./g, "\\.")}",`, "m"), m[1]);
  }
  // Gecko's switch for Mozilla's list is only read, and watched: off, the
  // exceptions do not repeat the list.
  assert.match(module, /const REMOTE_PREF = "privacy\.fingerprintingProtection\.remoteOverrides\.enabled";/);
  assert.doesNotMatch(code, /set(Bool|String|Int|Char)Pref\(REMOTE_PREF/);
  assert.match(module, /\[FINGERPRINT_PREF, ENABLED_PREF, REMOTE_PREF, \.\.\.GECKO_PREFS\]/);
  assert.match(module, /if \(!Services\.prefs\.getBoolPref\(REMOTE_PREF, true\)\) \{\s+records = \[\];/);
  // Only these four of Gecko's preferences are written, all on the default
  // branch, which libpref never saves to prefs.js: nothing of the switch is in
  // the profile but the person's choices, and a build without it starts with
  // Gecko's own values.
  const written = [
    ...new Set(
      [...module.matchAll(/"(privacy\.[A-Za-z.]+)"/g)]
        .map(m => m[1])
        .filter(name => name != "privacy.fingerprintingProtection.remoteOverrides.enabled")
    ),
  ].sort();
  assert.deepEqual(written, [
    "privacy.baselineFingerprintingProtection.granularOverrides",
    "privacy.baselineFingerprintingProtection.overrides",
    "privacy.fingerprintingProtection.granularOverrides",
    "privacy.fingerprintingProtection.overrides",
  ]);
  assert.doesNotMatch(code, /Services\.prefs\.(set(String|Bool|Int|Char)Pref|clearUserPref)\(/);
  assert.match(module, /const defaults = Services\.prefs\.getDefaultBranch\(""\);\s+this\.#writing = true;/);
  assert.match(module, /defaults\.setStringPref\(pref, value\);/);
  // The build's values are read before the first write and put back when the
  // switch goes off; a value set by hand or a lock keeps its mode as it is.
  assert.match(module, /this\.#built\[pref\] = defaults\.getStringPref\(pref, ""\);/);
  assert.match(module, /return Services\.prefs\.prefHasUserValue\(pref\) \|\| Services\.prefs\.prefIsLocked\(pref\);/);
  assert.match(module, /const mine = this\.#on && !byHand\(added\) && !byHand\(exceptions\);/);
  // At startup with no site off, the targets are in before the first window;
  // a write that fails reaches the caller.
  assert.match(module, /if \(this\.#on\) \{\s+this\.#listen\(\);\s+this\.#queue = this\.#write\(\)\.catch\(/);
  assert.match(module, /this\.#queue = run\.catch\([^\n]*\);\s+return run;/);
  // Started by SShield, before the first window.
  assert.match(read("components/sadimshield/SadimShield.sys.mjs"), /SadimShieldFingerprinting\.init\(\);/);
});

/**
 * The site panel's script run in a stand-in window, with a stand-in for the
 * fingerprinting module whose writes settle when the test says. stored.off is
 * the site's stored choice.
 */
function sitePanel(stored) {
  const elements = {};
  // The shield panel is the one open: the site panel is the other, and _hidePanel closes whichever is.
  const el = id =>
    (elements[id] ??= {
      id,
      hidden: false,
      disabled: false,
      pressed: false,
      state: id == "sadim-shield-popup" ? "open" : "closed",
    });
  const run = { calls: [], reloads: 0, closed: 0, pending: null };
  const browser = { contentPrincipal: {}, reloadWithFlags: () => run.reloads++ };
  const fingerprinting = {
    canChange: () => true,
    siteOff: () => stored.off,
    // As the module does: the permission at once, Gecko's list later, and the
    // permission put back when that write fails.
    setSiteOff(principal, off) {
      run.calls.push(off);
      const before = stored.off;
      stored.off = off;
      return new Promise((resolve, reject) => {
        run.pending = ok => {
          if (ok) {
            resolve();
          } else {
            stored.off = before;
            reject(new Error("not written"));
          }
        };
      });
    },
  };
  const context = vm.createContext({
    ChromeUtils: { importESModule: () => ({ SadimShield: {}, SadimShieldFingerprinting: fingerprinting }) },
    Services: { obs: { addObserver() {} }, prefs: { getBoolPref: (name, fallback) => fallback } },
    window: { windowUtils: { loadSheetUsingURIString() {} }, addEventListener() {} },
    console: { error() {} },
    gBrowser: { selectedBrowser: browser },
    document: { getElementById: el, l10n: { setAttributes: (node, id) => (node.l10nId = id) } },
    PanelMultiView: { hidePopup: () => run.closed++ },
    Ci: { nsIWebNavigation: { LOAD_FLAGS_BYPASS_CACHE: 1, LOAD_FLAGS_BYPASS_PROXY: 2 } },
  });
  vm.runInContext(read("components/sadimshield/content/panel.js"), context);
  const panel = context.gSadimShieldPanel;
  const toggle = el("sadim-shield-fingerprinting-site");
  return Object.assign(run, {
    toggle,
    note: el("sadim-shield-note"),
    open: () => panel._showFingerprinting(browser),
    // As moz-toggle: a disabled switch takes no click, else a click flips it and fires "toggle".
    click() {
      if (toggle.disabled) {
        return false;
      }
      toggle.pressed = !toggle.pressed;
      panel.handleEvent({ type: "toggle", currentTarget: toggle, target: toggle });
      return true;
    },
    async settle(ok) {
      run.pending(ok);
      await new Promise(resolve => setImmediate(resolve));
    },
  });
}

test("Settings has the switch under SShield's, and the site panel turns it off for one site", async () => {
  const settings = read("components/sadimshield/content/settings.mjs");
  assert.match(settings, /\{ id: "sadim\.shield\.fingerprinting", type: "bool" \}/);
  assert.match(settings, /id: "sadimShieldFingerprinting",\s+pref: "sadim\.shield\.fingerprinting",\s+deps: \["sadimShieldEnabled"\]/);
  assert.match(settings, /\{ id: "sadimShieldFingerprinting", l10nId: "sadim-shield-fingerprinting" \}/);
  const panel = read("components/sadimshield/content/panel.js");
  assert.match(panel, /<html:moz-toggle id="sadim-shield-fingerprinting-site"/);
  assert.match(panel, /this\.fingerprinting\.canChange\(principal\)/);
  // One change at a time, in the panel opened again too, until its write
  // settles; the page reloads only once Gecko has the exception; a write that
  // fails shows the stored choice and says so, and setSiteOff puts the
  // permissions back as they were.
  const stored = { off: false };
  const ui = sitePanel(stored);
  ui.open();
  assert.equal(ui.toggle.pressed, true);
  assert.ok(ui.click(), "off for the site");
  assert.equal(ui.toggle.disabled, true);
  assert.equal(ui.click(), false, "no second click while it is written");
  ui.open();
  assert.equal(ui.click(), false, "nor in the panel opened again");
  assert.deepEqual(ui.calls, [true]);
  assert.equal(ui.reloads, 0);
  await ui.settle(true);
  assert.equal(ui.toggle.disabled, false, "a click again once written");
  assert.equal(ui.closed, 1);
  assert.equal(ui.reloads, 1);
  ui.open();
  assert.equal(ui.toggle.pressed, false);
  assert.ok(ui.click(), "back on for the site");
  assert.equal(ui.click(), false);
  assert.deepEqual(ui.calls, [true, false]);
  await ui.settle(false);
  assert.equal(ui.toggle.disabled, false, "a click again once the write failed");
  assert.equal(stored.off, true);
  assert.equal(ui.toggle.pressed, false, "the stored choice");
  assert.equal(ui.note.l10nId, "sadim-shield-save-error");
  assert.equal(ui.reloads, 1);
  assert.doesNotMatch(panel, /setSiteOff\(principal, !off\)/);
  const module = read("components/sadimshield/SadimShieldFingerprinting.sys.mjs");
  assert.match(module, /getPermissionObject\(p, FINGERPRINT_PERMISSION, true\)/);
  assert.match(module, /addFromPrincipal\(perm\.principal, perm\.type, perm\.capability, perm\.expireType, perm\.expireTime\)/);
});

test("the documentation names every target the switch adds", () => {
  const doc = read("docs/SHIELD.md");
  const research = read("docs/research/2026-12-18-fingerprinting-protection.md");
  for (const target of new Set([...ADDITIONS.fpp, ...ADDITIONS.baseline])) {
    assert.ok(doc.includes(target), `docs/SHIELD.md names ${target}`);
    assert.ok(research.includes(target), `the research document names ${target}`);
  }
  for (const target of [...NEVER, ...Object.keys(LEFT_OUT)]) {
    assert.ok(research.includes(target), `the research document says why ${target} is left out`);
  }
});
