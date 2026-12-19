# Fingerprinting protection: research and design, 2026-12-18

Written 2026-12-18 for SShield's "Fingerprinting protection" switch («تمويه البصمة الرقمية» `[CONFIRM]`), built in
`components/sadimshield/SadimShieldFingerprintRules.sys.mjs` and `SadimShieldFingerprinting.sys.mjs` and described
for users and maintainers in `docs/SHIELD.md` section 13. This document is the why: what other browsers do, what the
research says, every Gecko target with the reason it is on, added or left out, and what was measured.

Labels: **verified** means run on a Sadim build or read in Firefox ESR 153.9.0's source on 2026-12-18; **reported**
means a source below says so and it was not checked here; **UNVERIFIED** means neither. Every web page cited was read
on 2026-12-18 (marked "accessed 2026-12-18" in section 9). Product names appear here as research; Sadim's interface
names none of them.

## 1. The ask

The owner, Karim, on 2026-12-18:

> "make it also in sadim have something called fingerprinting protoction (off by default) make it not affecting the
> browsingof the user when its on, it just tricks sites and any tracker that is not spotted yet to not be able to
> indeify the user who is and track on the web it gives fake device data for fringerprinting wtithout afecting
> features of the site that depends on if u are on phone or desktiop or specfic region or country etc"

Read as rules for the build:

- Off by default; a switch in Settings under SShield's. The per-site off in the site panel is SadimBrowser #131's
  addition, not part of the request (below).
- On, browsing must not change: no breakage and no slowdown. Whether the device is a phone or a computer, its
  language, region, country and time zone, and the person's display and accessibility settings stay real.
- It must defeat trackers no blocking list has caught yet, so it works in every page, not per list.
- It builds on Gecko's fingerprinting protection ("FPP"), never `privacy.resistFingerprinting` ("RFP"), which forces
  UTC, a light theme, rounded windows and English page requests.
- No new connection (`docs/NETWORK.md` is unchanged), no C++ or Rust, no new window actor.

Sadim's earlier privacy research (the internal privacy and security notes, section 6) left per-site
fingerprinting menus out of the site panel because "a per-site menu is a way to break a site without knowing it".
SadimBrowser #131 changes that for this switch, to keep the owner's rule that browsing must not change. What ships is
one switch, shown only while the protection is on, that turns the protection off for the site: a way to fix a site,
not a menu of protections.

## 2. Two ways to resist fingerprinting

A fingerprint is the set of values a page can read that differ between devices: the graphics card, fonts, screen and
window, audio stack, core count and many more. Combined, they can single out one browser without a cookie.

**Uniformity** makes everyone report the same value, so the value says nothing. Tor Browser and Firefox's RFP do this
for most values, with letterboxing for the window size in Tor Browser (reported: Tor Project support page). Safari and
Tor Browser give a constant WebGL renderer (reported: Ritter, 2026-06-01). Uniformity works when the crowd is large and
the values look ordinary; a constant that only a few browsers give is itself a signal.

**Randomisation** reports values that change between sites and sessions, so a value read on one site cannot be matched
on another. Brave "farbles" canvas, WebGL, audio, the core count and other values with a seed per site and per session
(reported: Brave's wiki and its 2020 posts). Safari's Private Browsing adds noise to canvas and audio reads (reported:
WebKit blog).

What the research adds:

- **PriVaricator** (WWW 2015) lied about a few values with randomisation policies and broke fingerprint linking with
  little breakage (reported).
- **FPRandom** (ESSoS 2017) changed Firefox to randomise canvas, audio and the order in which JavaScript lists
  properties, so a fingerprint was not stable across sessions (reported).
- **FP-Scanner** (USENIX Security 2018) found fingerprinting countermeasures by the inconsistencies they create, values
  that disagree with each other, and sometimes recovered the real values (reported). Any value the switch changes must
  agree with the values beside it.
- **Hiding in the Crowd** (WWW 2018) measured fingerprints of about two million visitors to a large French site and
  found far fewer unique ones than earlier, smaller studies, about a third (reported). Ordinary values hide people.
- **The paradox of fingerprintable privacy tools** (Eckersley, 2010; reported through anoni.net's 2026-08-19 article):
  a protection that changes values can make its users rarer, and so easier to single out, unless everyone using it
  looks alike.
- **Detectable randomness**: arkenfox's Thorin notes that random values can be detected, and a detected protection is a
  signal of its own (reported).
- **Averaging**: fingerprint.com showed that Safari 17's audio noise changed on every call, so averaging many reads
  removed it (reported). Noise that is fixed per site and session cannot be averaged away.

Sadim's choice: keep Gecko's own randomisation where Gecko does it (the keyed canvas tag, fixed per site and session),
add constants only for values that have no use to a site (the graphics card's model, the window's frame and place, the
colour depth, the text of media errors), and keep real every value sites use to work. The aim is that one Sadim user
with the switch on cannot be told from another, not that Sadim passes for Firefox: pages can already tell Sadim apart
by its bundled fonts (verified: IBM Plex Sans Arabic is visible to pages, section 7).

## 3. What other browsers do

| Browser | Approach | What changes | What stays real | Source |
| --- | --- | --- | --- | --- |
| Firefox, Standard | Baseline FPP in every window | The keyed canvas tag, the screen's `avail` size, the touch point count (verified, `RFPTargetsDefaultBaseline.inc`) | Everything else | ESR 153.9.0 source |
| Firefox, Strict and private windows | FPP | Adds Strict's fonts, maths, core count and canvas targets (verified, `RFPTargetsDefault.inc`); Nightly also gives a constant WebGL renderer and a vendor family (reported: Mozilla bugs 2050515, 2055176) | The rest | ESR 153.9.0 source; Bugzilla |
| Firefox, RFP | Uniformity, opt-in | Every target: UTC, English page requests, a light theme, rounded windows, a fixed user agent, 4 cores, a fixed WebGL answer | Little | Mozilla's support page |
| Tor Browser | RFP plus letterboxing | As RFP, and the page's size in steps | Little; everyone looks alike | Tor Project |
| Brave, Standard | Randomisation per site and session | Canvas and `getImageData`, audio, the core count, the window's place (measured below); since 1.93 one generic WebGL vendor and renderer for everyone, empty WebGPU adapter fields and a per-site WebGL extension list (reported: anoni.net on Brave's post 38) | The screen size; Chromium's media error text (measured) | Brave's wiki and posts; our run |
| Safari | Uniformity and noise | Private Browsing: noise in canvas and audio reads (reported); a constant WebGL renderer (reported: Ritter) | Most values | WebKit blog; fingerprint.com |
| Chrome | Reduction, no randomisation | A reduced user agent string; IP Protection for some third parties in Incognito (reported; a report that it was retired is UNVERIFIED) | The exact WebGL renderer (reported: Ritter) | Privacy Sandbox pages |

Mozilla's write-up of its CCS 2026 paper, "Large-Scale Measurement and Real-World Mitigation of Web Browser
Fingerprinting in the Wild" (blog post of 2026-11-10), describes measuring fingerprinting across about 25 million
Firefox users and the protections that followed, among them hiding the taskbar's size in the screen size and reporting
4 or 8 cores; some are on in every window, others first in private windows and Strict, and the latest shipped in
Firefox 145 (reported). Tom Ritter's post of 2026-06-01 says Firefox has bucketed the WebGL renderer since 2021,
taking 83,705 raw values down to 131, and that the vendor adds little beside the renderer (reported).

Brave, measured on 2026-12-18 (Brave 159.1.101.66, Chrome/159 user agent, English, UTC) on the same two local test
sites as Sadim in section 7:

| Value | fp-a.test | fp-b.test |
| --- | --- | --- |
| Canvas `toDataURL` hash | `178d9e7aecee33` | `1d462bde8ae78c` |
| Canvas `getImageData` hash | `1841d441e7cdde` | `14c8940dd590a3` |
| Audio sum | 172.56996224523027 | 172.55819380482717 |
| `hardwareConcurrency` (8 cores) | 7 | 7 |
| `screenX`, `screenY` | 3, 5 | 5, 4 |
| Screen | 1680x1050 | 1680x1050 |
| `MediaError.message` | "PipelineStatus::DEMUXER_ERROR_COULD_NOT_OPEN: FFmpegDemuxer: open context failed" | Same |

WebGL was unavailable in Brave in the sandbox ("WebGL1 blocklisted"). Brave changes the pixels themselves, per site,
and the audio; Sadim does neither (section 8). Sadim hides the media error text and the window's frame, which Brave's
Standard mode left as they were.

## 4. Ideas taken, and what Sadim does better

| Idea | Source | What we improved |
| --- | --- | --- |
| A canvas answer keyed per site and session | Firefox's `EfficientCanvasRandomization`; Safari's per-call audio noise, averaged away by fingerprint.com | Kept as Gecko ships it: repeated reads on a site match, so they cannot be averaged out. No pixel noise, which in Firefox broke Google Maps, Meet and SoundCloud and slowed `getImageData` (reported: Mozilla bugs 1882761, 2025570, 1852541, 2010274, 1887161) |
| A constant WebGL renderer | Firefox Nightly (Mozilla bugs 2050515, 2055176); Brave 1.93 (anoni.net); Safari and Tor Browser (Ritter) | The renderer reads "Mozilla" for every Sadim user with the switch on, while the vendor stays real, so libraries such as luma.gl keep their driver workarounds (Mozilla bug 2055176); Google Maps verified working (section 7) |
| Hide the window's frame and place | Tor Browser and RFP; Mozilla's CCS 2026 paper on the taskbar | Without letterboxing, `RoundWindowSize` or a made-up screen (`ScreenRect`): the page keeps its real size, so layouts do not change; only the frame round it and its place on the screen go |
| Lies that agree with each other | FP-Scanner (USENIX Security 2018) | `MouseEventScreenPoint` makes a mouse event's screen point agree with a window at 0,0, so the window's place cannot be read back from the mouse (verified) |
| Mozilla's list of sites that need an exception | Firefox's Remote Settings collection `fingerprinting-protection-overrides` | Repeated in Sadim's own exceptions, so a site turned off gets exactly Firefox's answer, Mozilla's exception included; no list of Sadim's own to keep, and no request |
| A per-site switch | Brave Shields' per-site fingerprinting control | One switch that turns the protection off for one site; a private window's choice ends with the private session; apart from SShield's own pause; the page reloads once Gecko has the change |
| A coarse core count | Mozilla's CCS 2026 paper (4 or 8); Brave (a lower random count, 7 in our run); RFP (a fixed 4) | `NavigatorHWConcurrencyTiered` in Standard too: 4 or 8 stays near the machine's real count, unlike a fixed 4 that slows an 8-core machine or a count of 2, which made YouTube limit AV1 video to 480p and Meet send low-quality video (reported: Mozilla bugs 1982336, 1984132, fixed by bug 1984333) |
| Hide fonts people install | Firefox's Strict default `FontVisibilityLangPack` | `FontVisibilityBaseSystem` is never used: on Windows it hides the Arabic Script Supplemental Fonts (Aldhabi, Andalus, Sakkal Majalla, Simplified Arabic, Traditional Arabic, Urdu Typesetting; `StandardFonts-win10.inc`), which Arabic pages use |
| Camera and microphone lists | Gecko's spec mode (`media.devices.enumerate.legacy.enabled` false) | Kept: before permission a page sees at most one unnamed microphone and camera and no speakers. The `MediaDevices` target would also hide a person's headset and second camera after they allow access |
| Audio noise | Brave; Safari | Not shipped: ESR 153 has no target for it, and its `AudioContext` target fixes the latency and channel count that audio apps need. Written down as open (section 8) |
| A standardised profile | W3C fingerprinting guidance | Values with no use to a site read the same for every Sadim user with the switch on |
| A reduced user agent | Chrome's User-Agent Reduction | Firefox's user agent is already frozen; the switch never touches it, so sites' browser checks see the same thing |
| No detectable randomness | arkenfox Thorin | The switch adds no random value of its own: only constants, beside Gecko's keyed canvas tag |
| Strict's protections in Standard | Firefox's own Strict defaults | With the switch on, Standard gets exactly Strict's targets, `CanvasRandomization` included (verified in the preference) |
| A crowd to hide in | The paradox of fingerprintable privacy tools | Measured against Cover Your Tracks' data (section 7): the constant renderer is rare there today; it stays, because every Sadim user with the switch on gives the same one and Firefox is moving to it |

## 5. What Gecko 153 offers

Gecko has three modes, checked in this order (`nsRFPService::GetFingerprintingProtectionType`, verified): RFP, FPP
(`privacy.fingerprintingProtection`, true under Strict, and `.pbmode` for private windows) and baseline
(`privacy.baselineFingerprintingProtection`, true by default, so it applies in normal windows under Standard). Sadim
sets Strict once per profile (`SadimPrivacy.init`), so FPP is the usual mode.

| | FPP (Strict, private windows) | Baseline (Standard) |
| --- | --- | --- |
| Desktop defaults | `RFPTargetsDefault.inc`: `CanvasRandomization`, `EfficientCanvasRandomization`, `FontVisibilityLangPack`, `JSMathFdlibm`, `ScreenAvailToResolution`, `NavigatorHWConcurrencyTiered`, `MaxTouchPointsCollapse` | `RFPTargetsDefaultBaseline.inc`: `EfficientCanvasRandomization`, `ScreenAvailToResolution`, `MaxTouchPointsCollapse` |
| Added targets | `privacy.fingerprintingProtection.overrides` | `privacy.baselineFingerprintingProtection.overrides` |
| Exceptions | `privacy.fingerprintingProtection.granularOverrides` | `privacy.baselineFingerprintingProtection.granularOverrides` |

- **Syntax.** An overrides text is `+Target` and `-Target` separated by commas, read left to right, with no trimming;
  `AllTargets` stands for every target (`CreateOverridesFromText`, verified).
- **Exceptions.** A JSON list of `{firstPartyDomain, thirdPartyDomain?, overrides}`, each worked out against the
  targets on when Gecko fills its list (`SetFingerprintingOverrides`). For a page Gecko looks up `*`, then `site,*`,
  then `site`; for another site's frame `*`, `site,*`, `*,frame`, then `site,frame`; the last found wins
  (`GetOverriddenFingerprintingSettingsForURI`, verified).
- **Mozilla's list.** The Remote Settings collection `fingerprinting-protection-overrides`, applied by
  `FingerprintingWebCompatService.sys.mjs`, came with the startup bundle Firefox already downloads: 376 records over
  189 sites, last changed 2026-06-25 (verified in the test profile). 187 Google domains each have one FPP record
  (`-CanvasRandomization,-WebGLVendorRandomize,-WebGLVendorConstant,-WebGLVendorSanitize`) and one baseline record
  (`-CanvasRandomization,-EfficientCanvasRandomization`); bing.com takes the three WebGL vendor targets off and
  wpt.fyi takes `CanvasRandomization` off. No record names another site's frame.
- **When a change applies.** A change to an `overrides` preference applies to the next page that loads. Exceptions are
  worked out when the list is filled, so after the added targets change, the list must be filled again; Firefox does
  that whenever an exceptions preference changes. Open pages keep their values until they reload.
- **No schema check.** ESR 153 does not check the format of Mozilla's records (verified), so a format change at a
  rebase could make repeated exceptions wrong.
- **No audio noise target**, and no WebGL defaults in ESR 153 (verified).

## 6. Every target

All 82 targets of `toolkit/components/resistfingerprinting/RFPTargets.inc` in ESR 153.9.0, in its order (values 1 to
80, then 0 and 127). "In Sadim" is one of: **on** (Gecko's default in both modes), **on in Strict, added in Standard**,
**added** (by the switch, in both modes), **never** (in `NEVER`, which a test keeps out of the switch) or **left out**
(neither, for the reason given; `LEFT_OUT` in `tests/shield/fingerprinting.test.mjs`). Values a page reads were read in
the source (verified) unless marked.

| Value | Target | What it changes | In Sadim | Why |
| --- | --- | --- | --- | --- |
| 1 | `TouchEvents` | A touch's `screenX` and `screenY` equal its `clientX` and `clientY`; its radius, angle and force read 0 | Never | Drawing, signing and handwriting pages read a touch's size and force (phone or computer) |
| 2 | `PointerEvents` | Pen and touch pointers report default pressure, tilt, twist and angles and a fixed id; the touch event API is turned on in every desktop but macOS | Never | A desktop would look like a touch device to pages that test for touch, and pens lose pressure (phone or computer) |
| 3 | `KeyboardEvents` | `code`, `keyCode` and modifiers as on a US English keyboard, the only layout Gecko spoofs | Never | Shortcuts and games on Arabic and other layouts (language) |
| 4 | `ScreenOrientation` | The orientation is taken from the viewport's shape, with no change events | Never | Phone and tablet layouts and video players follow it (phone or computer) |
| 5 | `SpeechSynthesis` | `speechSynthesis.getVoices()` is empty, with no `voiceschanged` | Never | Read-aloud and accessibility features (accessibility) |
| 6 | `CSSPrefersColorScheme` | `prefers-color-scheme` reads light | Never | Dark mode (display) |
| 7 | `CSSPrefersReducedMotion` | `prefers-reduced-motion` reads no preference | Never | People who need less motion (accessibility) |
| 8 | `CSSPrefersContrast` | `prefers-contrast` reads no preference | Never | Higher contrast (accessibility) |
| 9 | `CanvasRandomization` | Pixel noise in canvas reads; in ESR 153 only a WebGPU canvas copied with `toBlob` gets it (`dom/webgpu/CanvasContext.cpp`), because `EfficientCanvasRandomization` comes first for 2D and WebGL (`CanvasUtils.cpp`, `ImageExtractionResult`) | On in Strict, added in Standard | Firefox's Strict default; Standard gets what Strict gets. WebGPU is on in Windows builds and off in Linux ones |
| 10 | `CanvasImageExtractionPrompt` | A prompt before a page may read a canvas; until it is allowed, reads are blank | Never | Image editors, maps and uploads would stop behind a prompt |
| 11 | `CanvasExtractionFromThirdPartiesIsBlocked` | Another site's frame reads blank canvases | Never | Embedded editors, players and checks in frames |
| 12 | `CanvasExtractionBeforeUserInputIsBlocked` | Canvas reads before the person interacts are blank | Never | Pages that draw and save without a click |
| 13 | `JSLocale` | JavaScript's default locale becomes en-US, only once the person accepts the English prompt (`privacy.spoof_english` 2) | Never | Language and locale formats (language) |
| 14 | `NavigatorAppVersion` | `navigator.appVersion` fixed per platform family ("5.0 (Windows)", "5.0 (X11)") | Never | The same as Firefox's own value on Sadim's builds; the switch never touches the user agent |
| 15 | `NavigatorBuildID` | `navigator.buildID` reads 20181001000000 | Never | Pages off mozilla.org already read that value; user agent family, kept out by rule |
| 16 | `NavigatorHWConcurrency` | `navigator.hardwareConcurrency` reads 4 (8 on macOS) | Never | A page that starts one worker per core slows down on a larger machine; `NavigatorHWConcurrencyTiered` is used instead (heavy pages) |
| 17 | `NavigatorOscpu` | `navigator.oscpu` fixed per platform family ("Windows NT 10.0; Win64; x64", "Linux x86_64") | Never | The same as Firefox's own value on Sadim's builds; user agent |
| 18 | `NavigatorPlatform` | Ignores `general.platform.override`; otherwise the default | Never | User agent family; no change on Sadim's builds |
| 19 | `NavigatorUserAgent` | The operating system part of `navigator.userAgent` fixed per platform family | Never | The same as Firefox's own on Sadim's Windows x64 and Linux x64 builds (verified on Linux); the switch never touches the user agent |
| 20 | `PdfjsSpoof` | Pages see the PDF viewer's plugin and MIME entries even when `pdfjs.disabled` is set | Left out | `pdfjs.disabled` is false unless about:config or the PDFjs enterprise policy sets it (Settings only reads it), so the lists already read the same |
| 21 | `StreamVideoFacingMode` | A camera track's facing mode reads "user" | Never | Phone calls switch between the front and back cameras by it (calls) |
| 22 | `JSDateTimeUTC` | The time zone reads UTC | Never | Times, calendars and bookings would show the wrong hour (time zone) |
| 23 | `JSMathFdlibm` | `Math` functions use fdlibm, the same digits on every system | On in Strict, added in Standard | Firefox's Strict default; no site depends on the last digit |
| 24 | `Gamepad` | `navigator.getGamepads()` is empty, with no connect events | Never | Games and controllers (games) |
| 25 | `HttpUserAgent` | The `User-Agent` header's operating system part fixed per platform family | Never | As `NavigatorUserAgent` |
| 26 | `WindowOuterSize` | `outerWidth` and `outerHeight` equal the page's own size | Added | The frame round the page has no use to a site; it told Sadim's tab layouts, sidebar and toolbars apart |
| 27 | `WindowScreenXY` | `screenX` and `screenY` read 0 | Added | Where the window sits on the screen has no use to a site |
| 28 | `WindowInnerScreenXY` | `mozInnerScreenX` and `mozInnerScreenY` read 0 | Added | As `WindowScreenXY` |
| 29 | `ScreenPixelDepth` | `screen.colorDepth` and `pixelDepth` read 24 | Added | Most screens are 24-bit, so a deeper one stands out; the colour media queries stay real (`CSSColorInfo` is never added) |
| 30 | `ScreenRect` | `screen.width` and `height` read the top window's inner size | Never | Pages and players read the screen to choose phone or computer layouts and video sizes (phone or computer) |
| 31 | `ScreenAvailRect` | `screen.availWidth` and `availHeight` read the top window's inner size | Never | As `ScreenRect` |
| 32 | `VideoElementMozFrames` | `mozParsedFrames`, `mozDecodedFrames`, `mozPresentedFrames` and `mozPaintedFrames` read spoofed counts | Never | Players adapt quality to dropped frames (video) |
| 33 | `VideoElementMozFrameDelay` | `mozFrameDelay` reads 0 | Never | As above (video) |
| 34 | `VideoElementPlaybackQuality` | `getVideoPlaybackQuality()` reads spoofed counts | Never | Streaming sites choose a resolution from it (video) |
| 35 | `ReduceTimerPrecision` | Timers round to 16.667 ms instead of 1 ms (20 µs when cross-origin isolated) | Never | Games, animation and audio timing (heavy pages) |
| 36 | `WidgetEvents` | Alt, Shift, Control and AltGraph key events reach only the browser, not the page | Never | Shortcuts and keyboard handling in pages (language) |
| 37 | `MediaDevices` | One device per kind, even after the person allows access | Never | Choosing a headset or a second camera in a call (calls); before permission Gecko's spec mode already shows at most one unnamed microphone and camera |
| 38 | `MediaCapabilities` | Media Capabilities, Media Source and EME support answers are spoofed | Never | Streaming sites choose codecs and resolutions from them (video) |
| 39 | `AudioSampleRate` | The audio sample rate reads 44100 | Never | Audio and call apps need the device's real rate (calls) |
| 40 | `NetworkConnection` | `navigator.onLine` is always true and online and offline events stop, in workers too; media preloading is fixed (`metadata`, and `auto` loads enough to play), ignoring the `media.preload.*` preferences Sadim's data saver sets; `navigator.connection` is hidden, which is already off on desktop | Never | Apps that work offline, and the data saver (connection) |
| 41 | `WindowDevicePixelRatio` | `devicePixelRatio` reads 2 at 100% zoom | Never | Which images a page loads and how sharp text and canvases are (phone or computer) |
| 42 | `MouseEventScreenPoint` | A mouse event's `screenX` and `screenY` equal its `clientX` and `clientY` | Added | Agrees with the window at 0,0; otherwise the screen point gives the window's place away |
| 43 | `FontVisibilityBaseSystem` | Pages see only the base system fonts; on Windows, fonts from language packs go, among them the Arabic Script Supplemental Fonts | Never | Arabic pages would lose their fonts on Windows (language) |
| 44 | `FontVisibilityLangPack` | Pages see only the system's fonts and its language packs'; fonts the person installed go | On in Strict, added in Standard | Firefox's Strict default; the Arabic fonts of Windows' language packs stay |
| 45 | `DeviceSensors` | No device motion or orientation events | Never | Phone and tablet features and 360-degree media (phone or computer) |
| 46 | `FrameRate` | Animation frames are paced at 60 per second | Never | Screens faster than 60 Hz and games (heavy pages) |
| 47 | `RoundWindowSize` | New windows, and windows a page opens, get rounded sizes | Never | Changes how windows open; the owner's rule is that browsing does not change |
| 48 | `UseStandinsForNativeColors` | System colours read stand-in values | Never | Forced colours and high-contrast themes (accessibility) |
| 49 | `AudioContext` | A fixed output latency (0.04 on Windows) and at most 2 channels | Never | Audio apps and surround sound |
| 50 | `MediaError` | `MediaError.message` is empty | Added | The text named the system's media decoders; players show their own message |
| 51 | `DOMStyleOsxFontSmoothing` | Hides `-moz-osx-font-smoothing` | Left out | macOS only, and Sadim has no macOS build |
| 52 | `CSSDeviceSize` | `device-width` and `device-height` read the viewport's size | Never | Phone or computer layouts |
| 53 | `CSSColorInfo` | `color` and `color-gamut` read sRGB and 8 bits | Never | Wide-gamut pictures and video (display) |
| 54 | `CSSResolution` | `resolution` reads 2dppx at 100% zoom | Never | As `WindowDevicePixelRatio` |
| 55 | `CSSPrefersReducedTransparency` | `prefers-reduced-transparency` reads no preference | Never | Accessibility |
| 56 | `CSSInvertedColors` | `inverted-colors` reads none | Never | Accessibility |
| 57 | `CSSVideoDynamicRange` | `video-dynamic-range` reads standard | Never | HDR video (display) |
| 58 | `CSSPointerCapabilities` | `pointer` and `hover` read fine and hover on desktop | Never | Touch layouts (phone or computer) |
| 59 | `WebGLRenderCapability` | WebGL's limits (texture sizes, texture units, vectors) are capped to common values | Never | 3D pages and games that need the real limits (heavy pages) |
| 60 | `WebGLRenderInfo` | WebGL's vendor and renderer, and the unmasked pair, read "Mozilla"; `WEBGL_debug_shaders` is hidden | Never | The vendor must stay real (Mozilla bugs 2055176, 2056780); `WebGLRendererConstant` hides the model alone |
| 61 | `SiteSpecificZoom` | Zoom is no longer kept per site | Never | People who zoom some sites (accessibility) |
| 62 | `FontVisibilityRestrictGenerics` | Font visibility limits also apply to the serif, sans-serif and monospace fonts chosen in Settings | Never | A font the person picked could stop showing (fonts) |
| 63 | `WebVTT` | Every caption track loads, shown or not | Left out | Costs data |
| 64 | `WebGPULimits` | WebGPU's limits read the defaults | Never | WebGPU apps that need more (heavy pages) |
| 65 | `WebGPUIsFallbackAdapter` | `isFallbackAdapter` reads false | Never | Apps choose a software path from it (heavy pages) |
| 66 | `WebGPUSubgroupSizes` | Subgroup sizes read 4 and 128 | Never | No change in ESR 153, where both branches give 4 and 128; listed for later versions |
| 67 | `JSLocalePrompt` | Shows the prompt that offers to request English pages | Never | Language |
| 68 | `ScreenAvailToResolution` | `screen.availWidth` and `availHeight` read the whole screen | On | Firefox's default in both modes; the taskbar's size goes |
| 69 | `UseHardcodedFontSubstitutes` | Windows only: fixed font substitutes instead of the system's | Never | Changes which font a page gets for a name (fonts) |
| 70 | `DiskStorageLimit` | The storage estimate reads 50 GiB | Never | Offline apps and large downloads decide from it |
| 71 | `WebCodecs` | Hides WebCodecs and `ImageDecoder` | Never | Video editors and calls use them (calls, video) |
| 72 | `MaxTouchPoints` | `navigator.maxTouchPoints` reads 10 on Windows, 0 on macOS, 5 on Linux | Never | A Windows desktop would look like a touch device (phone or computer) |
| 73 | `MaxTouchPointsCollapse` | Counts up to 1 stay; more read 5 | On | Firefox's default in both modes; touch or not stays real |
| 74 | `NavigatorHWConcurrencyTiered` | `navigator.hardwareConcurrency` reads 4 below 8 cores, else 8 | On in Strict, added in Standard | Firefox's Strict default; a page's worker pool stays near the machine's |
| 75 | `WebGLRandomization` | Pixel noise in WebGL reads | Left out | Changes nothing while `EfficientCanvasRandomization` is on, in both modes: it is checked only after it, and Gecko makes the session key for any of the three canvas targets |
| 76 | `EfficientCanvasRandomization` | A canvas copied as a PNG carries 16 bytes worked out from the picture and a key for the site and the session (a `deBG` chunk, `nsPNGEncoder.cpp`); the pixels stay real, and JPEG and WebP copies are unchanged | On | Firefox's default in both modes; repeated reads on a site match |
| 77 | `WebGLVendorSanitize` | `UNMASKED_VENDOR_WEBGL` is bucketed: twelve answers in ESR 153 (`SanitizeVendor`) | Left out | The vendor names little beyond the maker, and ESR 153's buckets match neither Firefox release (the raw vendor) nor Nightly (four families and "Other" since commit e29e0a1bf9f4, Mozilla bug 2055176); revisit at the next ESR |
| 78 | `WebGLVendorConstant` | `UNMASKED_VENDOR_WEBGL` reads "Mozilla" | Never | Broke libraries that choose driver workarounds from the vendor (Mozilla bug 2055176) |
| 79 | `WebGLVendorRandomize` | `UNMASKED_VENDOR_WEBGL` reads "Mozilla" and a new random part on every call | Never | Raised CAPTCHA rates and was taken out of Nightly's defaults (Mozilla bug 2056780) |
| 80 | `WebGLRendererConstant` | WebGL's `RENDERER` and `UNMASKED_RENDERER_WEBGL` read "Mozilla" | Added | The graphics card's model is the strongest WebGL value (Ritter); Firefox Nightly gives the same (Mozilla bugs 2050515, 2055176) |
| 0 | `IsAlwaysEnabledForPrecompute` | Gecko's own marker that a document may have protections | Left out | Not a protection; `RFPTargets.inc` calls it undefined behaviour in an overrides text |
| 127 | `AllTargets` | Every target at once | Never | Would turn on everything above |

Count: 3 on, 4 on in Strict and added in Standard, 7 added, 62 never, 6 left out: 82. The switch adds 11 targets
(`ADDITIONS`): 7 in both modes and 4 in Standard only.

## 7. Measurements

On 2026-12-18 on a Linux x64 beta build, 153.9.0.1b3 (BuildID 20261218033745, built from commit `f358a201`, which is
not on this repository's `main`), with this change's files copied into its `omni.ja` files, driven over Marionette and
by hand, on two local test sites (fp-a.test and fp-b.test, the same page). The change has no C++ or Rust, but the
build's compiled code is from that other commit. The first runs used new profiles; the Standard runs used one profile
in which fp-a.test and google.com were turned off. Tracking protection was Strict unless stated.

| Value | Switch off | Switch on |
| --- | --- | --- |
| Canvas PNG `toDataURL`, fp-a / fp-b | `1b484191ce5981` / `185329a8a958bd` | The same |
| WebGL PNG `toDataURL`, fp-a / fp-b | `1d99e6dc29f729` / `05f405dd873c33` | The same |
| Canvas `getImageData`, both sites | `1db1237ccc0f9a` | The same |
| WebGL `readPixels` | 51,102,153,255 | The same |
| `Math` hash | `1c8c97bb4a856d` | The same |
| Audio sum, sample rate | 75.83002272993326, 44100 | The same |
| Screen | 3018x1886, `avail` the same | The same |
| Window inner / outer | 1268x953 / 1280x1040 | 1268x953 / 1268x953 |
| `screenX,Y` / `mozInnerScreenX,Y` | 869,423 / 875,504 | 0,0 / 0,0 |
| Mouse event screen / client | 1085,664 / 210,160 | 210,160 / 210,160 |
| `colorDepth` / `pixelDepth` | 24 / 24 | 24 / 24 |
| WebGL vendor / renderer | Mozilla / llvmpipe, or similar | Mozilla / Mozilla |
| WebGL unmasked vendor / renderer | Mesa / llvmpipe, or similar | Mesa / Mozilla |
| `MediaError.message` | "Failed to open media" | Empty |
| User agent | `Mozilla/5.0 (X11; Linux x86_64; rv:153.0) Gecko/20100101 Firefox/153.0` | The same |
| Languages, time zone, number and date format | en-US, en; UTC; 1,234,567.891 1/1/1970 | The same |
| Touch points, pointer fine and hover, `devicePixelRatio`, cores | 0; true and true; 1; 8 | The same |
| Fonts seen | DejaVu Sans, Liberation Serif, Noto Sans Arabic, FreeSans, Noto Color Emoji, Arial, IBM Plex Sans Arabic | The same |

- **Off for one site.** With fp-a.test turned off in the site panel, fp-a.test read exactly the "Switch off" column
  and fp-b.test the "Switch on" column.
- **Standard.** With tracking protection set to Standard (baseline mode), the preference read
  `+CanvasRandomization,+FontVisibilityLangPack,+JSMathFdlibm,+NavigatorHWConcurrencyTiered` and the seven targets of
  both modes, and fp-b.test read the same window, mouse, WebGL and media error values as under Strict; with the switch
  off, the real ones. The four Strict targets showed no difference on this machine: Linux builds have WebGPU off, the
  test page's maths read the same either way, the sandbox has 8 cores and fonts were not compared under Standard.
- **Arabic.** With Arabic first and the time zone Asia/Riyadh, the switch on: languages "ar, en-US, en", time zone
  Asia/Riyadh (offset -180), the outer size equal to the inner one (1428x1013) and the window at 0,0.
- **Each session** gets a new canvas key: a later run read other PNG hashes for the same drawing, while
  `getImageData` stayed `1db1237ccc0f9a`.
- **BrowserLeaks** (WebGL page): the renderer read "Mozilla".
- **CreepJS**: the fingerprint ID changed (`47bf04f6...` to `7a525b95...`) while its time zone (`aeaa9c59`) and Intl
  (`3ba47749`) hashes stayed the same.
- **AmIUnique**: the vendor "Mesa" was seen in 0.42% of its browsers either way; the renderer "llvmpipe, or similar"
  in 0.32% before and "Mozilla" in 1.44% after.
- **Cover Your Tracks**: "unique" overall before and after. The WebGL vendor and renderer pair went from 7.7 bits
  ("Mesa~llvmpipe, or similar", one in 207.36) to 18.27 bits ("Mesa~Mozilla", one in 315,653.0). A real vendor beside
  "Mozilla" is rare in that site's data, likely because full protection gives "Mozilla" for both. The constant stays:
  every Sadim user with the switch on gives the same pair, Firefox Nightly gives the same renderer, and on real
  hardware the renderer names the exact graphics card (UNVERIFIED here: the sandbox has none, and "llvmpipe" is shared
  by every machine without one).
- **Sites with the switch on**: Google Maps (Riyadh), Google sign-in (to the account step), YouTube playback,
  aljazeera.net in Arabic and an Amazon search worked.
- **Speed** was not measured (UNVERIFIED).

## 8. Limits, and what would need C++

- **Audio.** No target adds noise in ESR 153; an audio fingerprint stays the same. Noise fixed per site and session,
  as Brave does, would need C++ in Gecko.
- **Canvas pixels.** Gecko's tag changes only a PNG copy. `getImageData`, `readPixels`, JPEG and WebP copies, and a PNG
  copy drawn back into a canvas give the real pixels, so a script that reads pixels can still fingerprint the canvas.
  Pixel noise would need C++, or taking `EfficientCanvasRandomization` out so `CanvasRandomization` applies
  everywhere, which the switch never does and which broke sites in Firefox (section 4).
- **`WEBGL_debug_shaders`** stays available; Gecko hides it only with `WebGLRenderInfo`, which also fixes the vendor
  (reported: Mozilla bug 2104464).
- **The screen's size and pixel ratio** stay real, because layouts depend on them.
- **Colour depth.** On a 30-bit screen, `screen.colorDepth` reads 24 while the `color` media query still reports 10
  bits per channel; the mismatch shows that the protection is on, not who the person is (UNVERIFIED on such a screen).
- **Touch.** On a touchscreen a touch's `screenX` and `screenY` stay real; `TouchEvents` would hide them but also zero
  a touch's size and force.
- **Rebase.** Mozilla's record format is not checked by ESR 153; re-read it at every ESR rebase, with
  `WebGLVendorSanitize`.
- **Private windows.** A site turned off in a private window is off in every window until the private session ends,
  because Gecko keeps one exception list.
- **No list in the package.** Mozilla's exceptions arrive with Remote Settings' startup bundle; until a profile has
  them, Gecko's and the repeated exceptions are both missing.
- **No Settings list** of the sites where it is off.
- **Open pages** keep their values until they reload.
- **Not run**: Windows (where WebGPU gives `CanvasRandomization` in Standard something to change, and where
  `FontVisibilityLangPack` under Standard should keep the Arabic language pack fonts), a CI build
  of this branch, the Tor window (code review only: its profile uses RFP, which Gecko checks first, and sets
  `sadim.tor.window.instance`).

## 9. Sources

All accessed 2026-12-18.

Brave

- Fingerprinting protections (wiki): https://github.com/brave/brave-browser/wiki/Fingerprinting-Protections, accessed
  2026-12-18
- Fingerprint randomization (2020): https://brave.com/privacy-updates/3-fingerprint-randomization/, accessed 2026-12-18
- Fingerprinting defenses 2.0 (2020): https://brave.com/privacy-updates/4-fingerprinting-defenses-2.0/, accessed
  2026-12-18
- Farbling test page: https://dev-pages.bravesoftware.com/fingerprinting/farbling.html, accessed 2026-12-18
- WebGL and WebGPU fingerprinting protections: https://brave.com/privacy-updates/38-webgl-webgpu-fingerprinting-protections/,
  cited through the anoni.net article below, accessed 2026-12-18
- anoni.net, Brave's GPU fingerprinting changes (published 2026-08-19):
  https://anoni.net/docs/en/blog/2026/08/brave-gpu-fingerprinting/, accessed 2026-12-18
- Brave issue 53973: https://github.com/brave/brave-browser/issues/53973, accessed 2026-12-18

Safari

- WebKit, Private Browsing 2.0: https://webkit.org/blog/15697/private-browsing-2-0/, accessed 2026-12-18
- fingerprint.com, bypassing Safari 17's audio fingerprinting protection:
  https://fingerprint.com/blog/bypassing-safari-17-audio-fingerprinting-protection/, accessed 2026-12-18

Tor Project

- Fingerprinting protections: https://support.torproject.org/tor-browser/features/fingerprinting-protections/,
  accessed 2026-12-18
- Browser fingerprinting, an introduction and the challenges ahead:
  https://blog.torproject.org/browser-fingerprinting-introduction-and-challenges-ahead/, accessed 2026-12-18

Firefox and Mozilla

- Open research, stronger privacy (2026-11-10):
  https://blog.mozilla.org/security/2026/11/10/open-research-stronger-privacy-making-firefox-users-harder-to-fingerprint/,
  accessed 2026-12-18
- Fingerprinting protections: https://blog.mozilla.org/en/firefox/fingerprinting-protections/, accessed 2026-12-18
- Firefox's protection against fingerprinting: https://support.mozilla.org/en-US/kb/firefox-protection-against-fingerprinting,
  accessed 2026-12-18
- Mozilla wiki, Fingerprinting: https://wiki.mozilla.org/Fingerprinting, accessed 2026-12-18
- Tom Ritter, the WebGL renderer (2026-06-01): https://ritter.vg/blog-webgl_renderer.html, accessed 2026-12-18
- Commit e29e0a1bf9f4, the vendor bucketed to a GPU family: https://github.com/mozilla-firefox/firefox/commit/e29e0a1bf9f4,
  accessed 2026-12-18
- luma.gl's platform defines, which choose workarounds from the vendor:
  https://github.com/visgl/luma.gl/blob/01dd287e7bf8c2a3e65d46173a9785063266ba10/modules/shadertools/src/lib/shader-assembly/platform-defines.ts,
  accessed 2026-12-18
- Firefox ESR 153.9.0 source, from https://archive.mozilla.org/pub/firefox/releases/153.9.0esr/source/ (checked against
  `SHA256SUMS`): `toolkit/components/resistfingerprinting/` (`RFPTargets.inc`, `RFPTargetsDefault.inc`,
  `RFPTargetsDefaultBaseline.inc`, `nsRFPService.cpp`), `dom/canvas/` (`CanvasUtils.cpp`, `ClientWebGLContext.cpp`,
  `SanitizeRenderer.cpp`), `image/encoders/png/nsPNGEncoder.cpp`, `dom/webgpu/CanvasContext.cpp`, accessed 2026-12-18

Mozilla bugs, titles read through Bugzilla's REST API, accessed 2026-12-18

- 1850672, standard fonts list without the localised name: https://bugzilla.mozilla.org/show_bug.cgi?id=1850672
- 1852541, Meet cannot join with canvas randomization: https://bugzilla.mozilla.org/show_bug.cgi?id=1852541
- 1854950, broken Linux font rendering in private mode: https://bugzilla.mozilla.org/show_bug.cgi?id=1854950
- 1876149, `getImageData` returns unexpected data in private browsing: https://bugzilla.mozilla.org/show_bug.cgi?id=1876149
- 1882761, Google Maps route symbols wrong with canvas randomization: https://bugzilla.mozilla.org/show_bug.cgi?id=1882761
- 1887161, `getImageData` slow in private windows: https://bugzilla.mozilla.org/show_bug.cgi?id=1887161
- 1957427, image comparison is a worst case for canvas noising: https://bugzilla.mozilla.org/show_bug.cgi?id=1957427
- 1982336, YouTube resolution restricted by the processor count: https://bugzilla.mozilla.org/show_bug.cgi?id=1982336
- 1984132, Meet sends low-quality video: https://bugzilla.mozilla.org/show_bug.cgi?id=1984132
- 1984333, bump the spoofed processor count: https://bugzilla.mozilla.org/show_bug.cgi?id=1984333
- 2010274, SoundCloud waveform broken: https://bugzilla.mozilla.org/show_bug.cgi?id=2010274
- 2025570, Maps highway labels broken by canvas randomization by default: https://bugzilla.mozilla.org/show_bug.cgi?id=2025570
- 2036879, graphics-heavy sites' vendor and renderer detection: https://bugzilla.mozilla.org/show_bug.cgi?id=2036879
- 2050515, WebGL vendor and renderer protection in Nightly's private windows: https://bugzilla.mozilla.org/show_bug.cgi?id=2050515
- 2055176, flightradar24 broken in private windows on Linux: https://bugzilla.mozilla.org/show_bug.cgi?id=2055176
- 2056780, CAPTCHA rates after vendor randomization: https://bugzilla.mozilla.org/show_bug.cgi?id=2056780
- 2104464, `WEBGL_debug_shaders` stays enabled: https://bugzilla.mozilla.org/show_bug.cgi?id=2104464

Chrome

- User-Agent Reduction: https://privacysandbox.google.com/protections/user-agent, accessed 2026-12-18
- IP Protection: https://privacysandbox.google.com/protections/ip-protection and
  https://github.com/GoogleChrome/ip-protection, accessed 2026-12-18

Standards and research

- W3C, Mitigating Browser Fingerprinting, a standardized profile:
  https://w3c.github.io/fingerprinting-guidance/#a_standardized_profile, accessed 2026-12-18
- arkenfox Thorin, randomizing: https://arkenfox.github.io/thorin/items/02browserfingerprinting.html#random, accessed
  2026-12-18
- FP-Scanner (USENIX Security 2018): https://www.usenix.org/conference/usenixsecurity18/presentation/vastel, accessed
  2026-12-18
- FPRandom (ESSoS 2017): https://link.springer.com/chapter/10.1007/978-3-319-62105-0_7, accessed 2026-12-18
- PriVaricator (WWW 2015): https://dl.acm.org/doi/10.1145/2736277.2741090, accessed 2026-12-18
- Hiding in the Crowd (WWW 2018): https://dl.acm.org/doi/10.1145/3178876.3186097, accessed 2026-12-18

Test sites used in section 7

- Cover Your Tracks: https://coveryourtracks.eff.org/, accessed 2026-12-18
- AmIUnique: https://amiunique.org/, accessed 2026-12-18
- CreepJS: https://abrahamjuliot.github.io/creepjs/, accessed 2026-12-18
- BrowserLeaks WebGL: https://browserleaks.com/webgl, accessed 2026-12-18
