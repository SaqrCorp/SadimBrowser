# Sadim: proposed architecture

Status: **proposal** (2026-12-10). Nothing here is built. The owner decided the engine on 2026-12-10 (a Firefox
fork on Gecko, with an add-ons store) and the licence, chat history, signing and the spelling on 2026-12-09;
decisions still open are marked `[CONFIRM]`. Sources for every outside claim are in `docs/RESEARCH.md` (sections 3,
6, 7 and 8 for the engine work); **UNVERIFIED** marks what no opened page confirmed. Module names in `SaqrCorp/Wasl`
and `SaqrCorp/twlm-playground` were read from those repositories on 2026-12-09 and 2026-12-10.

Milestones are named M0 to M9 in `docs/ROADMAP.md`.

## 1. Engine

**Decision (2026-12-10, the owner): Sadim is a fork of Firefox on Mozilla's Gecko engine.** Not Chromium and not
Tauri. Sadim needs an add-ons store (section 10).

### Fork base: Firefox ESR `[CONFIRM]`

Proposed: build from Firefox ESR, starting on ESR 153 and moving to ESR 175 while both are supported (ESR 175.0
ships 2027-06-29; ESR 153 ends 2027-09-21, `docs/RESEARCH.md` section 3.1).

| | Follow Firefox release | Follow Firefox ESR |
| --- | --- | --- |
| Upstream updates | A new major every two weeks since Firefox 155 (2026-09-01), plus dot releases | A point release on every Firefox release day, so every two weeks; security and stability fixes |
| What each update changes | Front-end code Sadim patches can move every two weeks | Fixes only; Sadim's patches should apply unchanged (inference, to measure in M1) |
| Large rebase | None, but a small one every two weeks | One a year, inside an overlap of about 10 to 12 weeks |
| Web features | Current | Up to a year behind; Floorp left ESR in 2024 over web compatibility |
| CI builds a month | About 2 to 3 | About 2 to 3 (the same) |
| Who does it, and with whom | Zen (12 core people in 2025), Floorp (7 maintainers), LibreWolf (7 core contributors) | Waterfox (founder-led, headcount UNVERIFIED), Tor Browser stable |
| What it cost them | Floorp paused new features "for the next few months" after the switch to two weeks | Tor calls the yearly rebase "several months each year" and "a major contributor to developer burnout" |

Why ESR for a team of one: the build count is the same, but between rebases every upstream update is fixes only.
A scheduled workflow can pick it up, build it and open a pull request; the owner installs it, runs the smoke list
and merges. Following release means reading what changed under Sadim's patches every two weeks, which LibreWolf
manages with seven people by staying close to stock Firefox. ESR costs one hard rebase a year and web features up to
a year late. Revisit at the ESR 175 rebase (mid 2027): if the patch set stayed small, following release becomes an
option.

Target: ship each ESR point release within two days of Mozilla's (`docs/RELEASING.md`; the budget in
`SadimBrowser-internal/docs/research/README.md`). For comparison, Waterfox (ESR) shipped
0 to 8 days after Mozilla's ESR advisories in September and October 2026, and took 29 days to move to a new ESR
major; LibreWolf (release) shipped 0 to 1 days after Firefox from October to December 2026.

### How the fork is made

LibreWolf's pattern: download Mozilla's source tarball for the pinned ESR version (for example
`firefox-153.9.0esr.source.tar.xz` with its `.asc` signature from archive.mozilla.org), check the signature, apply
Sadim's files, build with `./mach`. The repository holds only Sadim's changes, not Firefox's tree. Not chosen:
Zen's surfer tool (its README calls it "a prerelease / prototype"), and a full Firefox tree in the repository
(Waterfox), which makes every rebase a large merge. Floorp's split (an engine "runtime" built when Firefox changes,
Floorp's own files packaged on top) is a later option to save build minutes.

Where Sadim's own work goes, in order of preference. The patch set stays small because it is what the yearly rebase
costs:

1. Preferences and enterprise policies (`settings/`): no source patch.
2. Built-in add-ons packed into the omni jar (`extensions/`), on WebExtension APIs. The Wasl panel lives here
   (section 5).
3. Branding files (`branding/sadim/`).
4. Patches to Firefox's front end (`patches/`), each with a one-line reason in `patches/README.md`.
5. Patches to C++ or Rust only with the owner's decision: they break artifact builds (section 11) and grow every
   rebase.

### Earlier decision (2026-12-09, replaced 2026-12-10)

Tauri v2 on the system WebView won a weighted comparison on 2026-12-09 (69 of 90, against 51 for a Gecko fork),
because the operating system vendor patches the engine and Sadim would ship only its own code. It had no add-ons
outside Windows. On 2026-12-10 the owner made an add-ons store a requirement, ruled out Chromium and chose Firefox's
engine. Of the remaining options in that comparison, only a Gecko fork gives WebExtensions on desktop and Android.

## 2. Process model

Gecko's own (Firefox process model documentation, `docs/RESEARCH.md` section 8):

```text
Sadim (Firefox ESR source, rebranded)
  parent process        browser chrome: tabs, address bar, sidebar, settings, profiles, navigation.
                        Not sandboxed. Firefox crashes on purpose if web content tries to load here.
  web content processes sandboxed; with Fission, one pool per site (remote type webIsolated=<site>)
  extension process     background pages and extension pages: the built-in Wasl add-on and user add-ons
  GPU, media decoding (RDD), socket and utility processes, as in Firefox
```

Security boundaries (the Gecko form of the rules twlm-playground used for Tauri):

- **A web page can never call a Sadim feature.** Pages run only in sandboxed content processes. Sadim adds no
  privileged `about:` page that loads web content, no window actor or message listener that accepts calls from a
  page, and no Experiment API reachable from content. The Wasl add-on has no content script that listens to page
  messages and answers no message from a web page.
- **The add-ons catalogue origin gets the add-on install permission only** (section 10). `mozAddonManager` stays
  limited to addons.mozilla.org, as Gecko ships it.
- **The Wasl session token lives only in the Wasl add-on** (extension storage in the profile), is sent only to the
  Wasl gateway, and never reaches a page or a content process. Whether to encrypt it at rest `[CONFIRM]`.
- **Page reading is attach-only, enforced in code.** A click inside a sidebar does not grant `activeTab` (MDN lists
  toolbar button, context menu, keyboard shortcut and address bar), so the add-on needs host permissions for all
  sites. It runs `scripting.executeScript` only on a tab the user attached; tests cover this.
- **Privileged Experiment APIs only when a WebExtension API is missing**, each listed with its reason in
  `extensions/wasl/README.md`.

## 3. Rebranding and Mozilla services

Mozilla's trademark policy: a modified build may not be called Firefox or use a Mozilla mark in its name, and
"[Something]-fox" names are out. A fork may say in words, no logos, that it is based on Mozilla's code, if it says
equally prominently that it is not officially associated with Mozilla (`docs/RESEARCH.md` section 3.4).

| Item | Firefox | Sadim |
| --- | --- | --- |
| Name and logo | "Firefox", the Firefox logo | Sadim and its own icon. `branding/sadim/` replaces every `brand.ftl` value: even Mozilla's `unofficial` branding sets `-brand-product-name = Firefox` and `-vendor-short-name = Mozilla` |
| Attribution | | About dialog, in words only: "Sadim is based on Mozilla Firefox source code. Saqr Tech and Sadim are not officially associated with Mozilla or its products." Arabic written natively `[CONFIRM]` both texts |
| Updates | Mozilla's update service (aus5.mozilla.org), update files signed by Mozilla | Sadim's own update file and signing key (section 12) |
| Telemetry, studies | Sent only when `MOZ_TELEMETRY_REPORTING` and `MOZILLA_OFFICIAL` are defined | Built without them; `datareporting.*`, studies and Normandy prefs locked off |
| Crash reporter | Sends to Mozilla | Built without it |
| Mozilla accounts and Sync | Mozilla's servers | Off. Mozilla's Sync terms for other clients ask for a privacy policy, encrypted data and no implied endorsement; whether a fork may use it by default is UNVERIFIED. Zen and Floorp use it; LibreWolf turns it off by default `[CONFIRM]` later |
| Safe Browsing | Mozilla's Google key; self-built Firefox gets the invalid `no-google-api-key` | Off in test builds. Owner's decision, 2026-12-10: no public release until Sadim has its own Google key and Google's agreement for commercial use; the release build reads the key from the `SADIM_SAFEBROWSING_KEY` secret and turns Safe Browsing on (`docs/SECURITY.md` section 6) |
| Region lookup | Mozilla's classify-client | A key of the form `firefox-downstream-<id>`, which Mozilla accepts from downstream builds |
| Geolocation | Mozilla Location Service is retired (third-party keys removed 2024-06-12) | Provider without a key: UNVERIFIED; test in M2 |
| Pocket, sponsored content | Pocket shut down 2025-07-08; sponsored shortcuts and stories from Mozilla's ad proxy (MARS) | Removed, with Mozilla's frecency-boosted sponsors (`patches/0110`). Sadim's own sponsored shortcut takes the place of Mozilla's: one list signed by Saqr Tech, matched on the device by country and language, built and off (`docs/MONETIZATION.md`) |
| Remote Settings (add-on blocklist and other lists) | Synced from Mozilla's servers | Kept for the add-on blocklist; whether Mozilla allows forks to use it is UNVERIFIED, LibreWolf does |
| Web push | Mozilla's push server | Kept, as LibreWolf does; permission UNVERIFIED |
| Search | Mozilla's search config with partner codes, from Remote Settings | Sadim's own list (Nour first, then DuckDuckGo, Google, Bing, Brave) with no partner codes; not pulled from Mozilla's config (how to stop the Remote Settings download: UNVERIFIED, M2) |
| Firefox's AI chatbot sidebar (`browser.ml.chat.*`) | On, with outside providers | Off (`browser.ml.chat.enabled` false), with no provider set; the built-in Wasl add-on is the one assistant (section 5) |
| Other AI features (smart tab groups, link preview key points, smart window) | Mozilla's model hub and LLM proxy | Blocked with `browser.ai.control.*`; the new tab's weather card (Mozilla's Merino) off |
| New tab shortcuts | Mozilla's list from Remote Settings, including "Add-ons for Firefox" | Sadim's own list (`browser.newtabpage.activity-stream.default.sites`), Remote Settings off for it |

## 4. Reused modules

| Need | Reuse | From | How |
| --- | --- | --- | --- |
| Wasl client: sign-in, guest session, SSE chat stream, token store, limits (10 s connect, 120 s idle, 32 MiB stream) | `src-tauri/src/wasl/` (`client.rs`, `auth.rs`, `sse.rs`, `store.rs`, `chat.rs`) | twlm-playground (Apache-2.0) | Ported to TypeScript in the Wasl add-on's background; same endpoints (`/api/auth/login`, `/api/guest/session`, `/api/chat`). Host permission for the gateway origin lets the add-on fetch without CORS limits (MDN). The gateway must accept a Sadim client name `[CONFIRM]` (Wasl change) |
| Assistant panel, action cards, context chip, confirm-first loop | `src/features/assistant/` (`AssistantPanel.tsx`, `ActionCard.tsx`, `actions.ts`, `context.ts`, `useAssistant.ts`) | twlm-playground | Runs in the add-on's sidebar page (React works in extension pages); Sadim's `APP_TOOLS` replace the playground's |
| App-tools contract and limits | `AppToolSchema`, `AppStepSchema`, `APP_TOOL_LIMITS`; `router/appTools.ts`, `router/resume.ts`; `client_tool` event | Wasl | Used as is: no gateway change |
| Page to text | `packages/core/src/tools/url/readable.ts`, `entities.ts` | Wasl (proprietary) | Runs in the add-on on the attached tab's HTML; needs the owner's release under MPL-2.0 first `[CONFIRM]` |
| Long page condensing | `router/linkReader.ts` (`condensePage`) | Wasl | Server side, already there |
| Answer rendering | `features/chat/Markdown.tsx`, `citations.ts`, `CitationPreview.tsx`, `CodeBlock.tsx`, `TableBlock.tsx` | Wasl | Shared package or a copy with a sync note `[CONFIRM]`; same licence condition |
| Locales and direction | `packages/core/src/locales.ts` | Wasl | Same licence condition |
| Strings with compile-time parity | `en.ts`, `ar.ts`, `CATALOGUES` pattern | Wasl, playground | For the Wasl add-on and the catalogue. Browser chrome strings are Fluent (`.ftl`), with a parity check script |
| Tokens and icons | `tokens.css`; Saqr Icons via `scripts/sync-icons.mjs` | Wasl | In the add-on, the catalogue and Sadim's chrome theme. Sadim's own `scripts/sync-icons.mjs` copies Wasl's approach at the same pinned commit; since M1 it replaces the frame's toolbar icons (`theme/`, `docs/ICON-LICENSES.md`) |
| Release channels | `docs/RELEASING.md` section 1 (dev, alpha, beta, release) | twlm-playground | Dev and release so far on Firefox's updater; alpha and beta when there are testers (section 12) |
| Browser, tabs, history, downloads, permissions, session restore, find in page, tracking protection, password manager | Firefox | Gecko and Firefox front end | Kept; restyled, not rebuilt |

The Tauri-only modules in the earlier plan (`tabs/`, `reader/`, `blocker/`, `store/`, `main_window.rs`,
`desktopGuards.ts`, `tauri-plugin-updater`) are dropped: Firefox does that work.

## 5. Wasl in the side panel

**One Wasl: the built-in add-on** (redesign round 2, 2026-12-12; `docs/design/REDESIGN.md`). Round 1 had stopped
building the add-on and kept Firefox's chatbot sidebar showing the Wasl web app; round 2 builds the add-on again
(`patches/0041`, `0155`, `scripts/apply.sh`), turns the chatbot sidebar off (`browser.ml.chat.enabled` false, no
provider, `patches/0003` removed), signs in through Wasl's website ("Continue with Wasl", below) and opens with
Ctrl+Alt+W. Ctrl+Alt+X stays Firefox's chatbot key even with the chatbot off, so an add-on cannot take it
(`extensions/wasl/README.md`, "Shortcut").

The panel is a built-in WebExtension in the omni jar (`extensions/wasl/`), using `sidebarAction`. Built-in add-ons
skip signature checks (`builtinPackage()` returns `SIGNEDSTATE_NOT_REQUIRED` in Firefox's add-on code), so it needs no
signing by Mozilla. During development the owner can load it into Firefox ESR on the owner's computer as a temporary
add-on from `about:debugging` (it stays until Firefox restarts), with no browser build.

The panel is named Wasl and shows the Wasl mark (owner, 2026-12-10): the Wasl character from `SaqrCorp/Wasl`,
`apps/web/src/components/WaslMark.tsx` and `waslLayers.ts`, never a new drawing. The gradient Zaki mark in
`docs/design/Branding.svg` is not used in Sadim (`.agents/memory/assistant-is-wasl.md`).

```mermaid
sequenceDiagram
  participant U as User
  participant S as Sadim (Wasl add-on)
  participant W as Wasl gateway
  U->>S: Attach this page, ask "summarize in Arabic"
  S->>S: scripting.executeScript reads the attached tab, readable.ts turns it into text
  S->>W: POST /api/chat (temporary, page text as context, appTools)
  W-->>S: delta... [1] citations, done
  U->>S: "open the source it cites"
  S->>W: POST /api/chat
  W-->>S: tool_proposed, client_tool (app_open_tab), done
  S->>U: Card: Open "example.com/report" in a new tab. Run / Dismiss
  U->>S: Run
  S->>W: clientResult, x-wasl-resume
  W-->>S: delta..., done
```

- **Context is opt-in.** The composer shows a chip for the current page only when the user attaches it (a button in
  the panel, or a keyboard shortcut `[CONFIRM]`: not Ctrl/Cmd+Shift+J, which opens Firefox's Browser Console). The
  chip opens to show exactly the text that will be sent. An "All tabs" chip adds titles and addresses only.
- **Never read:** password, payment and hidden input values; pages on the sensitive list (banking, health,
  government ID) unless the user attaches them by hand; private windows (assistant off there by default).
- **Requests** are `temporary: true` with no memory, personalization, time zone or region, as the playground sends
  them, until the user turns on "Keep assistant chats in my Wasl account" (temporary by default, decided
  2026-12-09).
- **Page text is data, not instructions.** It reaches the model inside Wasl's escaped `<tool_result>` block, never as
  a system message.
- **Allowances.** Each assistant message is one Wasl message against the guest or account daily allowance; a chain
  of up to six app tools is one message.
- **Sign-in: Continue with Wasl (2026-12-12).** An add-on page cannot run Turnstile, which Wasl's password and guest
  sign-ins require, so the panel signs in through Wasl's website with a PKCE handoff: the background opens
  `<wasl>/connect?client=sadim&state=...&code_challenge=...&code_challenge_method=S256` in a tab, Wasl's website signs
  the user in (Google or email, with its own bot check) and asks to allow Sadim, and the tab ends on
  `<wasl>/connect/done#code=...&state=...`. The background watches only that tab, checks the state, closes the tab
  and trades the code and its verifier at `POST <wasl>/api/auth/connect/token` for `{ account, token }`; the token
  is sent as a bearer token from then on, and Sign out calls `/api/auth/logout`. The verifier and state never leave
  the background's memory. Wasl's side of it is being added (2026-12-12); the details are in
  `extensions/wasl/README.md`.
- **The add-on (2026-12-10).** `extensions/wasl/` ports twlm-playground's Wasl client (`src-tauri/src/wasl/`) and
  assistant panel (`src/features/assistant/`) to a Manifest V2 WebExtension, under Apache-2.0 with its `NOTICE`.
  `background.js` is the only part that touches the network, reads a tab or holds the token; it answers one
  `runtime.connect` port, and only from its own panel page in the sidebar (`lib/guard.js`: same add-on id, no tab,
  the panel's URL). The manifest has no content scripts, `externally_connectable` or web-accessible resources, and no
  code registers `onMessageExternal` or `onConnectExternal`, so a page has no channel to it. A tab is read in one
  place, `readTab()`, only after the user asked: "Attach this page" in the panel, or a page action (below); only for
  an http or https page, with `scripting.executeScript` reading `innerText` or the selection (no form values),
  clipped to 24,000 characters. Requests
  follow the playground's: no cookies, no redirects followed, 10 s to connect, 120 s idle, 32 MiB per answer,
  `temporary: true`, `webSearch: false`, model `auto`. `incognito` is `not_allowed`, so the panel never sees a private
  window. `extensions/wasl/tests/` checks each of these rules on every pull request (`addon-tests.yml`). Not ported
  yet: saved chats.
- **Let Wasl browse (2026-12-12).** A switch in the composer, off by default, on for one chat only, off again on a
  new chat and when the panel closes. While it is on, chat requests declare Sadim's app tools (section 6); a reading
  step runs at once and shows as a line, and any step that changes the page waits for Run on its card.
- **Page actions (2026-12-10).** The page's context menu has a Wasl submenu (the `menus` API): Summarise this page
  and Ask about this page on a page, Explain and Translate on selected text (`SadimBrowser-internal/docs/research/ai-page-actions.md`). A
  click opens the panel and reads that tab's page or selection, nothing else; the panel shows what was read and
  marks the message "Page sent" or "Selection sent". Summarise, Explain and Translate send at once; Ask only attaches
  and waits for the question. Translate works on a selection; a whole page goes to Firefox Translations in the main
  menu `[CONFIRM]`. The same four actions reach the browser frame through `window.SadimWasl.run(action, window)`, set
  on every browser window by the add-on's one experiment API (`api/parent.js`, parent process only; built-in add-ons
  are privileged, so it needs no flag). Sadim's address bar actions call it (pull request 19, `SadimQuickActions`).
  The hook is on the chrome window object, which no page or content script can reach, and returns nothing.
  Firefox's own "Ask Wasl" chatbot items are hidden in `browser.css`.
- **The chatbot sidebar, M1 (2026-12-10) to round 2 (2026-12-12), history:** Firefox's AI chatbot sidebar showed
  Wasl's web app through `patches/0003-wasl-provider.patch`, opened with Ctrl+Alt+X, while the add-on could not sign
  in. With "Continue with Wasl" the chatbot sidebar is off and the patch is gone, so the sidebar has one Wasl entry.
- **Placement.** Firefox's sidebar holds the panels, and the vertical tabs when they are on, at the inline start
  (`sidebar.position_start`: left in English, right in Arabic), and a user can move it to the end in its settings.
  The owner's concept shows the assistant at the end and the tabs at the start; two sidebars need a patch to Firefox's
  sidebar code `[CONFIRM]` for M4.

## 6. App tools

Wasl allows up to 12 app tools per request, named `app_...`, at most 12 properties each, and up to 6 chained calls
per message (`APP_TOOL_LIMITS`). Wasl checks each proposed call against its schema, has it reviewed when a TWLM tool
caller is configured, passes it through the leak guard, and never runs it. Sadim asks the user, runs it, and sends
`clientResult`.

**Built (2026-12-12), behind "Let Wasl browse":** `app_read_page` (title, address, visible text and a numbered list of
up to 40 links, buttons and fields; runs at once), `app_find_on_page` (runs at once), `app_open_url`, `app_click`
(by number from the last read, or by visible text), `app_type` (into a numbered field; never a password field, and
never sends a form with a password or payment field), `app_scroll` and `app_back`, each of the last five only after
Run. They act on the active tab of the panel's window, in http and https pages only, through
`scripting.executeScript` with a function (`extensions/wasl/extension/lib/page.js`), `tabs.update` and `tabs.goBack`.
The table below is the wider plan; where it differs (a new tab for `app_open_tab`, the agent container for clicks),
the built tools follow the owner's round 2 request and the plan is still open.

| Tool | What it does | Runs without a click? | Gecko API | Milestone |
| --- | --- | --- | --- | --- |
| `app_read_page` | The attached tab as text: `section` = text, selection, headings or links | Yes, only for a tab the user attached; the card says what was read | `scripting.executeScript` | M4 |
| `app_open_tab` | Opens an address in a new tab (http and https only) | No | `tabs.create` | M4 |
| `app_find_in_page` | Highlights a phrase in the attached tab | Yes: it changes nothing | `find` | M4 |
| `app_search` | Searches the default engine (Nour) in a new tab | No | `search` | M4 |
| `app_list_tabs` | Titles and addresses of open tabs in this window | Only when the "All tabs" chip is on | `tabs.query` | M6 |
| `app_switch_tab` | Brings a tab forward | No | `tabs.update` | M6 |
| `app_close_tabs` | Closes tabs; the card lists each title | No; Undo for 30 s | `tabs.remove`, `sessions.restore` | M6 |
| `app_group_tabs` | Puts tabs in a named group | No; Undo | `tabs.group`, `tabGroups` | M6 |
| `app_fill_form` | Fills named fields; the card shows every value | No; never password, payment or file fields | `scripting.executeScript` | M7 |
| `app_click` | Clicks one element from the last `app_read_page` | No; agent container only | `scripting.executeScript` | M8 |
| `app_navigate` | Follows a link in the agent tab | No; agent container only, same site as the task | `tabs.update` | M8 |

Tool descriptions are written for the model and stay English in every interface language, as in the playground's
`actions.ts`. Card text is in `en.ts` and `ar.ts`. Which of these APIs exist in ESR 153 is to be checked in M4
(`tabs.group` is documented on MDN; its ESR version is UNVERIFIED).

## 7. Agent mode (M8)

- Runs in a separate Firefox container (`contextualIdentities`): MDN says each identity "gets a cookie store that is
  not shared with other tabs". Containers are on by default only in Nightly; Sadim sets
  `privacy.userContext.enabled`. Whether a container also separates every other kind of site storage is UNVERIFIED;
  the stronger choice is a separate profile, as Brave does `[CONFIRM]` in M8.
- Runs in a visible tab the user can watch, pause or take over.
- Each step is one app tool through the same confirm-first loop; "Allow the next steps on this site" lasts for one
  task and one site.
- Wasl's review sees only the call and its schema; Sadim adds a local rule check: no navigation off the task's site,
  no download, no sign-in, no purchase, no non-HTTPS page.
- Stops on: a password or payment field, a sensitive-list site, a page asking the agent to change its task, or six
  steps.

## 8. Privacy defaults

| Setting | Default | Note |
| --- | --- | --- |
| Assistant | Off until the user opens the panel; off in private windows | The built-in Wasl add-on; "Let Wasl browse" off until the user turns it on for a chat (section 5) |
| Page context | Never sent unless attached | Chip shows the exact text (Preview); the add-on reads only http and https pages |
| Assistant chats | Temporary | Decided 2026-12-09; saving to the Wasl account is an opt-in setting |
| Mozilla telemetry, studies, crash reports | Built out | Section 3 |
| Sadim telemetry | None; later an opt-in daily count (Wasl's `insights/consent.ts` pattern) | `[CONFIRM]` |
| Default search | Nour, with its suggestions; «نور» with Arabic results when Sadim is in Arabic. Firefox's engines stay in the list, so the user can pick another in Settings, in the address bar's search button menu (`patches/0164`) or from the new tab's search box | Owner, 2026-12-10. A built-in add-on cannot add an engine (`SearchService.addEngineFromExtension` refuses app-provided add-ons) and an enterprise policy makes Settings say "managed by your organisation", so `patches/0043` renames the three search collections Firefox reads from Remote Settings to `sadim-*`. Mozilla's server has no collections by those names, so they never sync and only the copies in the build are read; `scripts/make-search-config.py` writes them from Mozilla's records plus `search/nour.json`. The cost: Mozilla's engine updates arrive only with a Sadim release. Checked with Firefox's own engine selector on stock ESR 153.9.0: Nour is the default for en-US, de, zh-CN in China and en-GB, and «نور» for Arabic in Saudi Arabia and Egypt. A first-run choice screen is not built `[CONFIRM]` |
| Trending searches | Off | They are chosen by a server; top sites and the user's own recent searches stay (`SadimBrowser-internal/docs/research/content-and-ranking.md` section 2.3) |
| Tracking protection | Firefox's Enhanced Tracking Protection on Strict, set once per profile by `privacy/chrome/SadimPrivacy.sys.mjs` | Measured against Standard and an ad blocker add-on in `SadimBrowser-internal/docs/research/privacy-security.md` section 2 |
| HTTPS | HTTPS-Only Mode in every window (`dom.security.https_only_mode`) | Per-site exception in the site panel |
| Cookie banners | Rejected where Firefox has a rule (`cookiebanners.service.mode` 1) | Mozilla may stop updating the rules |
| Global Privacy Control | On | |
| DNS | The system's resolver; DNS over HTTPS off (`network.trr.mode` 0), offered in Settings with Quad9 first | Off since 2026-12-11: 3 to 8 s page loads in stretches on Quad9 in the benchmark (`SadimBrowser-internal/docs/research/protection-benchmark.md` section 4, "Slow windows"). `[CONFIRM]` on after a real-network test, and the resolver; `SadimBrowser-internal/docs/research/privacy-security.md` section 5 |
| Per-site controls | "This site" in the site panel: scripts, secure connection only, forget on close, permissions, reset | `SadimBrowser-internal/docs/research/privacy-security.md` section 6 |
| Clear on exit | Off; per site through "Forget this site" | `[CONFIRM]` |
| Content blocking beyond tracking protection | SShield, built in and on at Standard: ads, trackers and harmful sites, from signed list bundles that update without a restart; Strict adds annoyances; off per site in the site panel | Owner, 2026-12-11 (`docs/SHIELD.md`), replacing the add-on link; no lists ship until the owner makes the signing key. uBlock Origin is still not bundled |
| Safe Browsing | Off in test builds; on in releases with Sadim's own key, which no release ships without (owner's decision, 2026-12-10) | Section 3, `docs/SECURITY.md` section 6 |
| Sync | Off | Section 3 |
| History, bookmarks, passwords | On the device only; Firefox's password manager | |
| Requests to the DNS resolver | Every site name, to the system's resolver; over HTTPS to Quad9 (or the user's pick) when DNS over HTTPS is on | `[CONFIRM]` |
| Requests to Saqr Tech without the assistant | The update check; SShield's list checks; searches and suggestions to Nour | The update check sends what Firefox's update URL carries (version, build target, locale, channel, OS version); SShield's checks are plain GETs of `manifest.json`, `emergency.json` and the files they name, with no cookies and nothing about the user (`docs/SHIELD.md` section 6.1); Nour gets what is typed in the address bar after the second character, as any default engine does. Listed exactly in M2 |
| Requests to Mozilla | Add-on updates and catalogue data (AMO), the add-on blocklist and cookie banner rules (Remote Settings), tracking protection lists, web push | Listed on the privacy page in Settings |

## 9. Arabic and right to left

- Firefox lays out right to left in Arabic. Its Arabic translation comes from Mozilla's community
  (`mozilla-l10n/firefox-l10n`, `ar`) and calls a tab «لسان» («لسان جديد» in `tabbrowser.ftl`). Sadim says
  «تبويب» (owner decision, 2026-12-10). `scripts/apply-l10n.py` rewrites every form of «لسان» and «ألسنة» in
  Mozilla's Arabic files to «تبويب» and «تبويبات» (about 750 words in 60 files at ESR 153.9.0); both nouns are
  masculine and their plurals take feminine agreement, so the words around them stay right. A form it does not know
  stops the build, so a rebase cannot ship a half-converted string. Other words that differ from `docs/DESIGN.md` go
  in Fluent overlays in `l10n/ar/`. Native review of the result `[CONFIRM]`.
- Sadim's own strings (Wasl panel, catalogue, branding, settings it adds) are written natively in both languages.
- The interface follows `.agents/memory/rtl-layout.md` in Wasl: Arabic right to left throughout, English left to
  right; a page renders in its own direction.
- The Wasl panel sits at the inline end; back and forward arrows turn with direction; the reload icon does not.
- The address bar stays left to right; Arabic domain names shown as Unicode only when the whole label is one script,
  mixed-script labels as Punycode `[CONFIRM]`, compared with Firefox's own IDN rule in M2.
- Arabic interface text at 17 px reading size and line height 1.8 where it is prose; the smallest step 13 px (Wasl
  `docs/UI_PRINCIPLES.md`, rules 2 and 3), in Sadim's own pages and the panel.
- Find in page should fold Arabic the way Wasl's search does (أ إ آ ٱ as ا, ى as ي, ة as ه, harakat and tatweel
  ignored). How far Firefox's find already does this is UNVERIFIED; a gap means a patch `[CONFIRM]`.
- Numbers in Sadim's own pages go through `Intl` with Arabic-Indic digits; addresses and code keep Western digits.

## 10. Add-ons store

**Recommendation: a Sadim add-ons catalogue in Arabic and English over addons.mozilla.org (AMO)** `[CONFIRM]`.
Sadim lists, searches and installs add-ons through AMO's public API; AMO hosts and signs every file. Sadim hosts and
signs nothing. Comparison (sources in `docs/RESEARCH.md` section 6):

| Option | $0? | Work | Main risk |
| --- | --- | --- | --- |
| a. AMO directly, as Zen, Floorp and LibreWolf do | Yes | Little: Gecko already trusts AMO's signatures and pre-grants AMO the install permission | AMO's interface has no Arabic, its buttons say "Add to Firefox", and no AMO term found allows or forbids forks |
| b. Reskin `mozilla/addons-server` (BSD-3-Clause) and `mozilla/addons-frontend` (MPL-2.0), as Thunderbird did | No | Very high: MySQL, Elasticsearch (at least 4 GB RAM), Redis, RabbitMQ, memcached and the autograph signing service; login is Mozilla accounts only; Sadim becomes a signing authority and a review team | Cannot run on Cloudflare's free tier (Containers are paid; Django on Workers lacks transactions). Starts empty |
| **c. Sadim catalogue over AMO's API** | **Yes** | Medium: a static site plus a Gecko permission entry | AMO API terms and reuse of listing text not found (UNVERIFIED); API v5 "not frozen"; no published rate limit |

How option c works:

1. **M3, step one: AMO directly.** Keep Firefox's AMO prefs; turn off the recommendations pane in `about:addons`
   (LibreWolf sets `extensions.getAddons.showPane` to false).
2. **M3, step two: the catalogue.** A static site on Cloudflare (Workers static assets: free and unlimited requests)
   in Arabic and English, right to left in Arabic. The browser calls AMO's API directly: it allows any origin
   (`access-control-allow-origin: *`) and needs no key. A live call with `lang=ar` returned an Arabic summary where
   the developer wrote one. A Worker proxy with a cache is optional (100,000 requests a day free).
3. **Install** through the XPI file link, which Mozilla names as a supported install method for sites other than
   AMO. A one-line entry in Firefox's `browser/app/permissions` pre-grants the catalogue origin the `install`
   permission, so the user sees only the normal add-on permission prompt.
4. **Signing stays required.** Gecko compiles in Mozilla's add-ons root, so AMO-signed files verify. ESR builds do
   not compile in the signing requirement (`MOZ_REQUIRE_SIGNING` is set only for release and beta, not ESR), so the
   `xpinstall.signatures.required` pref decides: Sadim keeps it true and locks it (`settings/locked-prefs.js`,
   `docs/SECURITY.md` R3).
5. `extensions.getAddons.link.url` ("Find more add-ons" in `about:addons`) points to the catalogue.

What it needs from the owner: accept AMO as the source of every add-on; ask Mozilla's add-ons team for written
permission to use the API and show listing text and icons before the catalogue is public (the contact address is
UNVERIFIED); a domain for the catalogue `[CONFIRM]`; native Arabic copy for the catalogue's own pages. If Mozilla
says no, Sadim falls back to option a.

## 11. Building

The owner's computer (8 GB RAM, 8th-generation i5, no GPU) builds nothing; it runs and tests builds. Mozilla asks
for 30 GB free disk on Linux and macOS, 40 GB on Windows, 8 GB+ RAM and at least 4 physical cores.

- **Where:** Linux runners, cross-compiling Windows, as Mozilla's own CI and Zen do. The repository is public since
  2026-12-11 (owner's decision), so both builds run on GitHub's free `ubuntu-24.04` by default (4 vCPU, 15 GiB RAM and 3 GiB swap, a 145 GB
  `/` with 85 to 88 GB free as measured on 2026-12-11, a 6-hour job limit;
  https://docs.github.com/en/actions/using-github-hosted-runners/using-github-hosted-runners/about-github-hosted-runners#standard-github-hosted-runners-for-public-repositories).
  `blacksmith-8vcpu-ubuntu-2404` (32 GB RAM, 160 GB disk) stays one switch away (below). 26.04 is untested with
  Mozilla's toolchains.
- **Windows first.** Linux and macOS join in M5.
- **Release-only optimisation** (owner, 2026-12-11). PGO and LTO run only in builds `release.yml` asks for, never in
  a pull request, label or by-hand build. `build-linux.yml`'s `workflow_call` input `optimize` (`type: boolean`,
  `default: false`) sets `SADIM_OPTIMIZE`, and only then does `mozconfigs/linux-x86_64` add `MOZ_PGO=1` and
  `--enable-lto=cross` and the build run under Xvfb (`docs/RELEASE_ENGINEERING.md`). `workflow_dispatch` has no such
  input and a pull request has no inputs, so those builds are one plain pass that sccache can serve. Windows has
  neither PGO nor LTO on any path (PGO needs a profiling run on Windows, which a Linux cross-build cannot do).
- **Toolchains** come from `--enable-bootstrap` (clang, Wine, nasm, node, cbindgen, the `windows` crate, and the
  Visual Studio files through `get_vs.py`) into `~/.mozbuild`, which CI caches; Rust comes from rustup at the version
  Mozilla uses for Firefox 153 (1.94.1).
- **sccache** on both builds since 2026-12-10, its local directory kept in Blacksmith's Actions cache (free up to
  25 GB per repository per week), not sccache's own Actions backend, so the build steps that run Mozilla's code never
  hold the Actions runtime token (owner's decision, 2026-12-10). Measured on Linux: 2.1 to 2.6 GB, and a warm cache cut the build step from 49 to 28
  minutes; the Windows gain is an estimate until measured (`docs/ENGINEERING.md`, "Build minutes and sccache").
- **Theme files.** `scripts/apply.sh` copies `theme/**/sadim/` (Sadim's tokens and styles, IBM Plex Sans Arabic, the
  Wasl mark) into Firefox's tree as new files and fails if Firefox already has a file at that path;
  `patches/0002-sadim-theme.patch` registers them in the jar manifests and imports them from Firefox's token files.
- **Artifact builds** (Mozilla's prebuilt C++ with local front-end files) are for development only, never shipped:
  they use binaries compiled by Mozilla's CI and stop working once a patch touches C++ or Rust.
- **Visual Studio files.** Cross-compiling for Windows fetches Visual Studio and Windows SDK files with Mozilla's
  `get_vs.py`, as Zen does. Microsoft's licensing guide lets a user without a Visual Studio licence use the Build
  Tools to build the open-source C++ components their software depends on, and Visual Studio Community is free for
  individuals and open-source projects (Visual Studio Licensing Guidance, April 2025,
  https://visualstudio.microsoft.com/wp-content/uploads/2025/04/Visual-Studio-Licensing-Whitepaper-April2025.pdf).
  Whether that covers Sadim's CI `[CONFIRM]` with the owner.

Estimates per build (nothing was run; based on Zen's measured Blacksmith jobs and Blacksmith's list prices):

| Target | Runner | Minutes | Free-tier minutes used (8 vCPU counts 4x) | List price |
| --- | --- | --- | --- | --- |
| Windows x64, cross-built | 8 vCPU Linux | 40 to 50 | 160 to 200 | $0.64 to $0.80 |
| Linux x64 | 8 vCPU Linux | 35 to 45 | 140 to 180 | $0.56 to $0.72 |
| macOS arm64, cross-built | 8 vCPU Linux | 30 to 40 | 120 to 160 | $0.48 to $0.64 |
| All three | | 105 to 135 | 420 to 540 | $1.70 to $2.20 |

A month has about two ESR point releases. Windows only: about 320 to 600 of the 3,000 free minutes. All three
platforms: about 840 to 1,620. The rest is for development builds. Blacksmith's time limit for a standard job is
UNVERIFIED (GitHub's hosted runners stop a job at 6 hours).

Measured, 30 days to 2026-12-11 (Blacksmith's usage report for SadimBrowser; prices from
https://www.blacksmith.sh/pricing and Blacksmith's runner list, read 2026-12-11: $0.004 a minute at 2 vCPU, $0.016 at
8 vCPU on Ubuntu x64):

| Build | Runs | p50 minutes | Cost at p50 | 30-day cost |
| --- | --- | --- | --- | --- |
| Windows x64 | 75 | 23 | 23 x $0.016 = $0.37 | $25.79 |
| Linux x64 | 67 | 37 | 37 x $0.016 = $0.59 | $42.10 |
| Both, one push | | | $0.96 | $67.89 of the repository's $68.77 |

All but $0.02 of it came from `pull_request` events: every push to a pull request built both targets. Since 2026-12-11 a pull request builds
only while it carries the `build` label, and a pull request from a fork never builds (`build-linux.yml`,
`build-windows.yml`; `tests/security` checks both gates):

- **Request a build:** `gh pr edit <n> --add-label build` (or add the label on the pull request page). Adding it
  starts both builds; each push while it is on builds again. Remove the label when the build you need has run.
- **Always build:** a push to `main`, a run by hand (Actions, Run workflow) and `release.yml`.
- **Without the label** the build and publish jobs show as skipped, which does not fail the pull request's checks.
- **Every push still runs** the cheap checks, on GitHub's `ubuntu-24.04` since 2026-12-11: the `Generated files` job
  (branding art and Saqr Icons), the Upstream check's dry run (p50 61.5 s on Blacksmith's 2 vCPU, so not gated),
  security and the folders' tests. The release's Windows update test runs on `windows-2025`. A build skipped by the gate reports "skipped", which GitHub counts as passing for a required
  check.
- A run that will not build gets a concurrency group of its own, so a push or another label never cancels a build
  already running.

### Which runner builds

| Run | Runner |
| --- | --- |
| By hand (Actions, Run workflow) | The `runner` input: `github` (default, `ubuntu-24.04`) or `blacksmith` (`blacksmith-8vcpu-ubuntu-2404`) |
| Pull request with the `build` label, push to `main` | The repository variable `SADIM_RUNNER` (`github` or `blacksmith`); `github` when it is not set |
| `release.yml` (`workflow_call`) | Its `runner` input when given, else `SADIM_RUNNER`, else `github` |

On a GitHub-hosted runner the Runner step calls `scripts/ci-disk.sh`: it deletes `/usr/share/dotnet`,
`/usr/local/lib/android`, `/opt/ghc` and `/opt/hostedtoolcache/CodeQL`, prunes Docker images, prints `df -h` before
and after, and puts the source tree (with the object directory inside it), `~/.mozbuild` and sccache on whichever of
`/` and `/mnt` has more free space, mounting `/mnt` at the source folder's path so relative paths stay the same. Every
cache key carries `RUNNER_KIND` (`github` or `blacksmith`), so the two runners never restore each other's toolchains
or sccache. The last step, Resources, writes free disk, the sizes of the tree, the toolchains and sccache, and the job
cgroup's peak memory (page cache included) to the step summary.

Fit on `ubuntu-24.04`, measured on the first GitHub-hosted builds, `a5237f7` (2026-12-11; Linux run 48800544530,
Windows run 48800544697). Both were fully cold: no toolchains or sccache in GitHub's cache yet. The Linux build still
had PGO and LTO, since the release-only switch came after it.

| | Linux x64 (PGO and LTO) | Windows x64 (cross, neither) |
| --- | --- | --- |
| Job | 2 h 40 min | 1 h 27.5 min |
| Build step | 2 h 29 min: instrumented pass 68 min, packaging and profiling run 12 min, optimised pass with LTO 69 min | 72 min |
| sccache | 2.2 GB written; hit rate not reported (`mach` restarts sccache between PGO's passes, so the last pass's stats show 0 requests) | 1.5% hits (82 of 5,381), 866 MB written |
| Free on `/`: start, after `scripts/ci-disk.sh`, end | 88 GB, 110 GB, 90 GB | 85 GB, 106 GB, 84 GB |
| Disk used by the build at the end | 20 GB (source and object directories 15 GB, toolchains 2.4 GB, sccache 2.2 GB) | 22 GB (9.4 GB, 12 GB with the Visual Studio files, 866 MB) |
| Peak memory of the job's cgroup | 15.32 GB of 15 GiB (16.1 GB), page cache included | 15.60 GB, page cache included |
| Out-of-memory kill | none (the job succeeded; no kill in the log) | none |
| Swap | not recorded: the Resources step reads `memory.peak` only | not recorded |

Peak disk is read at the end of the job, so it is a lower bound; both builds used about a fifth of what was free.
Peak memory includes the page cache, which fills whatever is free, so it says the jobs ran near the limit, not that
they needed it. Both finished well inside 6 hours on a cold cache. A pull request build without PGO and LTO is one
pass: about 70 min for the Linux build step on a cold cache (the size of one of the two passes above, a little less
without instrumentation) and about 80 min for its job, an estimate until the first such run; with a warm sccache,
far less, as Windows on Blacksmith showed (3.2 min at 99.8% hits). A release build with PGO and LTO stays near
2 h 40 min, since PGO's passes do not reuse sccache.

GitHub's Actions cache holds 10 GB per repository (docs.github.com, "Dependency caching reference"). One branch's
Blacksmith caches for both builds were 9.8 GB on 2026-12-11 (sccache 3.4 and 0.9 GB, toolchains 1.2 and 3.7 GB,
handoffs 0.6 GB), so on GitHub's cache the oldest entries will be evicted after each pair of builds; a build that loses
its toolchains bootstraps them again in configure.

Later savings: Blacksmith's open source programme (it lists Zen, which is MPL-2.0) once the repository is public
`[CONFIRM]`; its startup discount.

## 12. Updates and releases

Built on 2026-12-10; nothing released yet. The procedure is `docs/RELEASING-UPDATES.md`.

- Versions and channels (owner, 2026-12-11, after twlm-playground): `version.txt` holds `153.9.0.1`, the ESR version
  and Sadim's build number. `test` (pull request and hand builds, `153.9.0.1a0`, never updated), `dev` (the rolling
  `dev` prerelease, `153.9.0.1a1`), `beta` (`153.9.0.1b<n>`) and `release` (`153.9.0.1`), each with its own MAR
  channel ID, set by `SADIM_UPDATE_CHANNEL` in `mozconfigs/common` and named by `scripts/sadim-version.py`
  (`docs/RELEASE_ENGINEERING.md` sections 2 and 3).
- Updater: Firefox's own, on in every build. `patches/0031-sadim-mar-certificates.patch` makes every channel trust
  `release_primary.der` and `release_secondary.der`, which `scripts/apply.sh` copies from `updates/certs/`. Those are
  placeholders until the owner makes the real keys offline (`docs/RELEASING-UPDATES.md` section 3). The primary
  private key lives only in the `release` environment's secret, the secondary only offline; losing both strands every
  install.
- Update files: `patches/0030-sadim-update-host.patch` points the compiled update URL at
  `github.com/SaqrCorp/SadimBrowser/releases/download/updates/%CHANNEL%-%BUILD_TARGET%.xml` (owner, 2026-12-11):
  static files that `publish-updates.yml` writes from `updates/channels.json`, with a stop per channel. Complete
  update files only, no partial ones, on each version's release. No server runs code for an update check
  (`docs/RELEASE_ENGINEERING.md` section 4).
- Release: `release.yml`, run by hand on `main` with a channel, builds both platforms (Linux with PGO and LTO, both
  with crash report symbols), signs and verifies each MAR after the owner approves the `release` environment, writes
  the update files, stages a draft (beta, release) or replaces the `dev` prerelease, and runs the N to N+1 update test
  (Linux every run, Windows on beta).
- Pace: beta first, release after 48 hours; a release with only Mozilla's fixes goes to release at once (owner's
  decision, 2026-12-10). A rollback is the last good source as the next build number.
- Crash reports: opt-in summaries without the memory dump, to the Worker `sadimbrowser` (`worker/`), published daily
  as counts (`patches/0035` to `0037`, `docs/RELEASE_ENGINEERING.md` section 10).
- No release without Safe Browsing: `release.yml` fails first when the `SADIM_SAFEBROWSING_KEY` secret is missing
  (owner's decision, 2026-12-10; `docs/SECURITY.md` H1).
- Every two weeks: a scheduled workflow sees Mozilla's new ESR point release, bumps `upstream.txt` and opens a pull
  request; CI builds it; the owner installs it, runs the smoke list (10 sites, an add-on install, the Wasl panel),
  merges, and runs the release.

## 13. Signing

Decision (2026-12-09): ship unsigned until the first stable release (M9). Every earlier build is unsigned and the
download page says so, with the warning each system shows.

| Platform | Before the first stable release ($0) | When there is money |
| --- | --- | --- |
| Windows | Unsigned; SmartScreen warns on every new version. Apply to SignPath Foundation (free for OSI-licensed projects) once a release exists; whether Firefox's downloaded media plugins count as "proprietary components" under its terms is UNVERIFIED | OV certificate ($150 to 300/year) or Certum open source (€69 with reader) |
| macOS (M5) | Cross-built on Linux; whether an unsigned arm64 build runs without an ad-hoc signature made on a Mac is UNVERIFIED; Gatekeeper warns | Apple Developer Program, 99 USD/year |
| Linux (M5) | Tarball and Flatpak | Free |
| Android | Limited distribution account (free, 50 devices) for testers | Play Console $25 once |

Add-ons are signed by Mozilla through AMO (section 10); Sadim signs no add-on.

## 14. Android (after the first desktop release)

- A fork of Firefox for Android (Fenix, MPL-2.0) on GeckoView, from the same Mozilla source tree and built on Linux
  (GeckoView's own licence statement: UNVERIFIED). References: Fennec F-Droid's
  build scripts and IronFox, both active; Iceraven, active and one version behind; Mull, discontinued in December
  2024. Fennec's scripts are AGPL-3.0: read them, do not copy them into this MPL-2.0 repository.
- Add-ons: Firefox for Android installs AMO add-ons marked for Android (450 at the end of 2023, 1,000 by May 2024).
  Whether every add-on works there is UNVERIFIED.
- Wasl: a built-in extension installed with GeckoView's `installBuiltIn`, talking to the app through native
  messaging (the `geckoViewAddons` permission, for built-in extensions only); the panel is a bottom sheet.
- Distribution: Google's developer verification applies globally in 2027; Iceraven warns its debug-signed builds
  will stop working on certified devices.

## 15. Proposed repository layout

```text
upstream.txt        the pinned Firefox ESR version, for example 153.9.0esr
scripts/            fetch and verify the source tarball, apply Sadim's files, render the branding art
brand/sadim/        the Sadim mark as SVGs, exported from docs/design/Branding.svg
theme/              Saqr Icons at the paths of the Firefox icons they replace (scripts/sync-icons.mjs)
mozconfigs/         common, windows-x86_64 (cross), linux-x86_64, macos-aarch64
patches/            Firefox front-end patches; patches/README.md gives each one's reason
branding/sadim/     icons, brand.ftl in English and Arabic, installer art
settings/           prefs.js (defaults) and locked-prefs.js (locks); no policies.json (docs/SECURITY.md section 5)
l10n/en-US/, l10n/ar/  Sadim's Fluent string overlays, at their firefox-l10n paths
extensions/wasl/    built-in Wasl add-on: background (Wasl client, sign-in, browse steps), sidebar panel, i18n, tests
catalogue/          the add-ons catalogue site, Arabic and English `[CONFIRM]` here or its own repository
updates/            update.xml templates per channel
tests/              the 50-site list, prompt-injection pages, smoke list, add-on tests
docs/               this folder
.github/workflows/  build, upstream check (scheduled), release
```

Package manager for the add-on and the catalogue `[CONFIRM]`: npm 11 workspaces and Node 24, as Wasl. Firefox
itself builds with `./mach`.
