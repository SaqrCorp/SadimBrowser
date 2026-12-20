> **Provenance.** Recovered from the agent message of 20 December 2026; the contents are verbatim and the
> original file no longer exists. Frozen: it records what was decided at the time, including the parts since
> changed. A correction belongs in a new document that cites this one, not in an edit to it.

Dev2, re-cut in three parts after your corrections. Nothing started.
Full text also at /downloads/sadim-audit/dev2-proposal-v2.md.

Corrected dev2 list, three parts. Corrections applied: items 1, 3, 5, 6, 10, 11 are already in dev1 at 09d15c3
and are removed; items 2 (WebGPU) and 4 (PDF scripting) are rejected by Karim and are removed.

## Part 1: fixes, small and certain

1. CRLite and OCSP policy. settings/prefs.js, security.pki.crlite_mode 2 with the OCSP pair. 0.5 h. Risk: pref
   only. It is a strictness decision: it removes a class of OCSP errors and stops hard-failing. Needs his word,
   not just ours.
2. Certificate pinning level 2. settings/prefs.js, security.cert_pinning.enforcement_level 2. 0.25 h. Risk: pref
   only, with a real cost: breaks under TLS-intercepting antivirus and corporate proxies. Needs his word.
3. Safe negotiation required. settings/prefs.js, security.ssl.require_safe_negotiation true. 0.25 h. Risk: pref
   only. Cost: old servers fail to connect.
4. QR code generator. New module beside features/, entry in the toolbar menu or the actions list. 2-3 h. Risk:
   chrome JS, one dependency-free encoder; the only real risk is pulling in a library we would rather not have.
5. New-tab watermark. newtab/ and theme/. 3 h. Risk: chrome and CSS only, but it is a design call and needs his
   eye before it ships.
6. Tab menu: share the page, move the tab to another container. tabs/SadimTabs.sys.mjs addContextMenuItem().
   3 h. Risk: chrome JS, menu only. Move-to-space already went into dev1; this is the pair beside it.

Part 1 total: about 9 hours. Nothing here can break a page, except the two TLS prefs, which is why they are
marked as needing his word.

## Part 2: features worth a week each, ranked for someone arriving from Arc

The ranking is by what an Arc user loses when they switch, not by how interesting the work is.

1. Spaces parity: swipe between spaces, per-space essentials, optional lock. Files: tabs/SadimSpaces.sys.mjs,
   tabs/SadimTabs.sys.mjs, a wheel and trackpad handler in the window's chrome. 5-7 days. Risk: medium. Chrome
   JS, no engine patch, but gesture handling is the one place where a wrong delta makes the browser feel broken;
   ship it behind a pref and a test that feeds synthetic wheel events.
   What a person gets: the gesture Arc users do without thinking, two fingers, space to space. This is the single
   strongest thing on the list for that audience.

2. Link previews: peek a link without leaving the page. Files: a new module beside features/, a panel in the
   chrome. 4-5 days. Risk: medium. Chrome JS, but the preview has to load a page without letting it run scripts
   in our window, so the isolation needs care.
   What a person gets: Arc's peek habit, and one fewer tab opened to check something.

3. Notes: a list of notes beside the page, saved on the device. Files: a new module beside features/, its own
   page in the sidebar, styled by the sheet patch 0178 introduced (0178 restyles Firefox's own pages, so a new
   page would follow it rather than come free with it), storage through our own module rather than Firefox's. 5 days. Risk: medium. New surface plus persistence; the risk is scope
   creep, not breakage.
   What a person gets: the place Arc users keep half of their work, and it makes the sidebar worth opening.

4. Media controls in the toolbar: what is playing, from any tab. Files: a new module beside features/, chrome
   buttons. 4-5 days. Risk: low-medium. Chrome JS over Firefox's own media controller.
   What a person gets: pause and switch without hunting for the tab.

5. Custom keybindings: a settings page that rebinds our commands. Files: features/ plus a section in the settings
   patches. 4-5 days. Risk: medium, because a rebinding surface that conflicts with Firefox's own keys is a
   support problem.
   What a person gets: real, but it is the least felt of the five for an Arc switcher, who is used to Arc's fixed
   set. I would rank it last.

6. PWA install and app windows: honest answer, this is not a week. Firefox has no site-specific browser path, so
   it is 2-3 weeks of work before it feels finished, and half a product if rushed. It should not be in a build
   whose promise is "every remaining error fixed"; it is a feature release of its own.

## Part 3: the two I would still keep out

7. One-step split view. browser/components/tabbrowser/content/tabbrowser-tabs.js and the split view code. Engine
   patch. The picker works today; the gain is one click; the risk is the tab menu and tab lifecycle in a launch
   build. First build after the release.

8. New tab first paint. newtab/, components/sadimshield/SadimShieldBundle.sys.mjs, components/sadimperformance/.
   Chrome JS, but we cannot yet prove it helps. Take it as a measurement task in dev2 only if the bench runs
   before and after; otherwise it is an unmeasured change in a release.

## The shape to put to him

Part 1 is a day and closes the last of the small defects. Part 2 is where dev2 gets bigger than dev1: one feature
from that list is a week, two are ten days, and the two I would pick first are spaces parity and link previews,
because they are the two habits an Arc user brings with them. That gives dev2 a story of its own rather than
being dev1 with more fixes in it.
