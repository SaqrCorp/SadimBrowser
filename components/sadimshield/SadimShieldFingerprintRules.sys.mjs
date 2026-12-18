/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/. */

/*
 * Fingerprinting protection's rules (docs/SHIELD.md section 13): which of
 * Gecko's fingerprinting protection targets the switch adds, and the
 * exceptions that take them off again on the sites where the person turned
 * the protection off. No browser objects, so Node tests them
 * (tests/shield/fingerprinting.test.mjs). SadimShieldFingerprinting.sys.mjs
 * writes them into Gecko's preferences.
 *
 * Gecko has two modes (toolkit/components/resistfingerprinting/nsRFPService.cpp,
 * Firefox ESR 153.9.0): "fpp" in private windows and under Strict tracking
 * protection, Sadim's default, and "baseline" in normal windows under Standard.
 * Each mode has its own preference for added targets and its own exceptions,
 * so the switch writes both. It only adds: no target Firefox turns on is ever
 * taken off, and an exception takes off only what the switch added.
 */

export const MODES = Object.freeze(["fpp", "baseline"]);

// Added in both modes. Each name is a target in RFPTargets.inc; the research
// document's table (docs/research/2026-12-18-fingerprinting-protection.md)
// says what each changes, and why every other target stays out.
const COMMON = [
  // WebGL's RENDERER and UNMASKED_RENDERER_WEBGL read "Mozilla", so the graphics
  // card's model goes. Its maker (UNMASKED_VENDOR_WEBGL) stays: libraries pick
  // driver workarounds from it and draw wrongly without it (Mozilla bug 2055176).
  "WebGLRendererConstant",
  // outerWidth and outerHeight read the page's own size: the toolbars, the
  // sidebar and the tab strip around it stop telling sites apart.
  "WindowOuterSize",
  // screenX and screenY read 0: where the window sits on the screen.
  "WindowScreenXY",
  // mozInnerScreenX and mozInnerScreenY read 0, the same place.
  "WindowInnerScreenXY",
  // A mouse event's screenX and screenY are its clientX and clientY, which is
  // what a window at 0,0 with no toolbars gives: the four agree.
  "MouseEventScreenPoint",
  // screen.colorDepth and screen.pixelDepth read 24, as most screens do.
  "ScreenPixelDepth",
  // MediaError.message is empty: it named the system's media decoders.
  "MediaError",
];

// Firefox's own Strict defaults that Standard lacks (RFPTargetsDefault.inc
// against RFPTargetsDefaultBaseline.inc), so with the switch on Standard hides
// as much as Strict.
const STRICT_ONLY = [
  // In 2D and WebGL canvases EfficientCanvasRandomization, on in both modes,
  // comes first and this changes nothing (dom/canvas/CanvasUtils.cpp,
  // ImageExtractionResult). It adds pixel noise to a WebGPU canvas copied with
  // toBlob (dom/webgpu/CanvasContext.cpp), WebGPU being on in Windows builds.
  "CanvasRandomization",
  // Pages see only the fonts that ship with the system and its language packs.
  "FontVisibilityLangPack",
  // Math.sin and its kin give the same digits on every system.
  "JSMathFdlibm",
  // navigator.hardwareConcurrency reads 4 below 8 cores, else 8.
  "NavigatorHWConcurrencyTiered",
];

export const ADDITIONS = Object.freeze({
  fpp: Object.freeze([...COMMON]),
  baseline: Object.freeze([...STRICT_ONLY, ...COMMON]),
});

// Targets the switch never adds, because each would change what a site knows
// about the person and so how it works: phone or computer (touch, pointer,
// orientation, sensors, screen and viewport sizes, pixel ratio), language,
// locale formats and the fonts pages in the person's language use, time zone,
// the user agent and the platform, the person's display and accessibility
// settings, the keys and events pages listen for, whether the connection is
// up, and what calls, audio, video, games and heavy pages need to run (a
// fixed core count of 4 slows a page that starts one worker per core).
// WebGL's vendor stays real: a constant or random one breaks map libraries
// and sets off bot checks (Mozilla bugs 2055176 and 2056780).
// tests/shield/fingerprinting.test.mjs keeps ADDITIONS clear of them, and the
// research document's table says why each of the rest is left out.
export const NEVER = Object.freeze([
  "TouchEvents",
  "PointerEvents",
  "MaxTouchPoints",
  "ScreenOrientation",
  "DeviceSensors",
  "CSSPointerCapabilities",
  "ScreenRect",
  "ScreenAvailRect",
  "CSSDeviceSize",
  "WindowDevicePixelRatio",
  "CSSResolution",
  "RoundWindowSize",
  "KeyboardEvents",
  "WidgetEvents",
  "JSLocale",
  "JSLocalePrompt",
  "JSDateTimeUTC",
  "FontVisibilityBaseSystem",
  "FontVisibilityRestrictGenerics",
  "UseHardcodedFontSubstitutes",
  "NavigatorAppVersion",
  "NavigatorBuildID",
  "NavigatorOscpu",
  "NavigatorPlatform",
  "NavigatorUserAgent",
  "HttpUserAgent",
  "CSSPrefersColorScheme",
  "CSSPrefersReducedMotion",
  "CSSPrefersContrast",
  "CSSPrefersReducedTransparency",
  "CSSInvertedColors",
  "CSSColorInfo",
  "CSSVideoDynamicRange",
  "UseStandinsForNativeColors",
  "SiteSpecificZoom",
  "SpeechSynthesis",
  "MediaDevices",
  "StreamVideoFacingMode",
  "MediaCapabilities",
  "WebCodecs",
  "AudioSampleRate",
  "AudioContext",
  "VideoElementMozFrames",
  "VideoElementMozFrameDelay",
  "VideoElementPlaybackQuality",
  "Gamepad",
  "ReduceTimerPrecision",
  "FrameRate",
  "NavigatorHWConcurrency",
  "WebGLRenderCapability",
  "WebGLRenderInfo",
  "WebGLVendorConstant",
  "WebGLVendorRandomize",
  "WebGPULimits",
  "WebGPUIsFallbackAdapter",
  "WebGPUSubgroupSizes",
  "CanvasImageExtractionPrompt",
  "CanvasExtractionFromThirdPartiesIsBlocked",
  "CanvasExtractionBeforeUserInputIsBlocked",
  "DiskStorageLimit",
  "NetworkConnection",
  "AllTargets",
]);

// Split as Gecko does (nsRFPService.cpp, CreateOverridesFromText): no
// trimming, so a token with a space before it means nothing there and is kept
// as it is here. Empty tokens mean nothing either and are dropped.
function tokens(text) {
  return String(text ?? "")
    .split(",")
    .filter(Boolean);
}

/** The switch's targets the added-targets preference's text does not already end up adding: the ones the switch owns. */
export function missing(text, mode) {
  return ADDITIONS[mode].filter(t => !adds(text, t));
}

/** The added-targets preference's text with the switch's targets added where it does not add them yet, keeping anything else in it. */
export function addTokens(text, mode) {
  return [...tokens(text), ...missing(text, mode).map(t => `+${t}`)].join(",");
}

/**
 * The same text with the targets the switch added taken out again, and nothing
 * else: for each, the last addition, the one the switch appended.
 *
 * @param {string} text
 * @param {string[]} owned The targets the switch added (missing() before it did).
 */
export function removeTokens(text, owned) {
  const list = tokens(text);
  for (const target of owned) {
    const at = list.lastIndexOf(`+${target}`);
    if (at != -1) {
      list.splice(at, 1);
    }
  }
  return list.join(",");
}

/** Whether an exception's text ends up adding a target, read left to right as Gecko does (CreateOverridesFromText). */
export function adds(text, target) {
  let added = false;
  for (const t of tokens(text)) {
    const name = t.slice(1);
    if ((name == target || name == "AllTargets") && (t[0] == "+" || t[0] == "-")) {
      added = t[0] == "+";
    }
  }
  return added;
}

function keyOf(firstParty, thirdParty) {
  return thirdParty ? `${firstParty},${thirdParty}` : firstParty;
}

/**
 * Gecko's exceptions for the sites where the person turned the protection off,
 * in one mode: entries for privacy.fingerprintingProtection.granularOverrides
 * ("fpp") or privacy.baselineFingerprintingProtection.granularOverrides
 * ("baseline").
 *
 * Gecko keys an exception by the top-level page's registrable domain and finds
 * it, from the most general, as "*", then "site,*" (every frame under the
 * site), then "site" for the site's own documents, or "*,frame" and
 * "site,frame" for another site's frame (nsRFPService.cpp,
 * GetOverriddenFingerprintingSettingsForURI). An exception written later
 * replaces Mozilla's with the same key, so each entry repeats what Mozilla's
 * list, or an exception already in the preference before the switch went on,
 * says for that place and appends the switch's own targets as removals,
 * leaving out any that text adds. The exceptions already there are kept, less
 * those an entry replaces. A site off here then gets exactly what it gets with
 * the switch off.
 *
 * @param {object} options
 * @param {string[]} options.sites Registrable domains where the protection is off.
 * @param {object[]} options.records Mozilla's list (Remote Settings,
 *   fingerprinting-protection-overrides): {firstPartyDomain, thirdPartyDomain?,
 *   overrides, isBaseline?}.
 * @param {string} options.mode "fpp" or "baseline".
 * @param {string[]} [options.owned] The targets the switch added in this mode.
 * @param {object[]} [options.own] The mode's exceptions preference as it was
 *   before the switch went on.
 * @returns {object[]} {firstPartyDomain, thirdPartyDomain?, overrides}
 */
export function exceptionsFor({ sites, records = [], mode, owned = ADDITIONS[mode], own = [] }) {
  const baseline = mode == "baseline";
  const mozilla = new Map();
  const frames = new Set();
  const valid = r => r && typeof r.firstPartyDomain == "string" && typeof r.overrides == "string";
  const add = r => {
    mozilla.set(keyOf(r.firstPartyDomain, r.thirdPartyDomain), r.overrides);
    if (r.thirdPartyDomain && r.thirdPartyDomain != "*") {
      frames.add(r.thirdPartyDomain);
    }
  };
  for (const r of records) {
    if (valid(r) && !!r.isBaseline == baseline) {
      add(r);
    }
  }
  // The preference's own exceptions come after Mozilla's list and replace it.
  const kept = own.filter(valid);
  kept.forEach(add);
  const entry = (site, frame, base) => {
    const removals = owned.filter(t => !adds(base, t)).map(t => `-${t}`);
    const overrides = [...tokens(base), ...removals].join(",");
    const e = { firstPartyDomain: site };
    if (frame) {
      e.thirdPartyDomain = frame;
    }
    e.overrides = overrides;
    return e;
  };
  const out = [];
  for (const site of [...new Set(sites)].sort()) {
    const all = mozilla.get(keyOf(site, "*")) ?? mozilla.get("*") ?? "";
    // Every frame under the site, then the site's own documents.
    out.push(entry(site, "*", all));
    out.push(entry(site, null, mozilla.get(site) ?? all));
    // Mozilla's exceptions for another site's frames come before "site,*"
    // there, so the site needs its own entry for each of them.
    for (const frame of [...frames].sort()) {
      const base = mozilla.get(keyOf(site, frame)) ?? mozilla.get(keyOf("*", frame));
      if (base !== undefined) {
        out.push(entry(site, frame, base));
      }
    }
  }
  const ours = out.filter(e => e.overrides);
  const replaced = new Set(ours.map(e => keyOf(e.firstPartyDomain, e.thirdPartyDomain)));
  return [...kept.filter(r => !replaced.has(keyOf(r.firstPartyDomain, r.thirdPartyDomain))), ...ours];
}
