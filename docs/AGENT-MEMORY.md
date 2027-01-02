# Agent memory

What a session should carry after it finishes, and nothing else. History lives
in git; this page holds only the rules that should change what the next session
does, each with the case that taught it, what it cost, and how it is checked.

A rule goes in with the change that taught it, in the same pull request. A rule
written later is a rule reconstructed from memory, which is the thing that
failed in the first place.

## 1. Research the source before writing the fix

Read the upstream documentation, the bug or the MDN page for the exact API, or
another browser's implementation of the same thing. For anything a person sees,
read how a browser that carries a patch set like ours writes it: brave-core's
`patches/`, Floorp, LibreWolf, Waterfox; Vivaldi and Arc for a surface. Put the
URL beside each claim it supports.

A source tells you what the right fix is. It never proves the fix works - that
is still a run you watched.

## 2. No one-time gate without a version that moves with the change

A change gated by a hand-bumped constant in code never reaches a profile that
has already passed it. `sadim.toolbar.tidyVersion` taught us: the sidebar
button's order changed twice in `tidyNavbar` while `TIDY_VERSION` stayed at 2,
so a profile that had tidied at 2 kept the old row, and the owner reported the
same button again while the tree was right (`tabs/SadimTabs.sys.mjs`).

Checked by: a test that fails on a profile that has already run the old version.
A default in `settings/prefs.js` reaches an existing profile, so a change made
there does not need a gate.

## 3. A comment that names an API is a claim, and it expires

Before building on a comment that names a command, pref, id or function, check
that it still exists: in the tree, or in the shipped `omni.ja` when the API is
Firefox's.

On 2026-12-21 a Settings comment named an add-on's `_execute_sidebar_action`
and the key id built from it after the panel had stopped being a sidebar
action; the id that replaced it would have been one Firefox never creates,
because `buildKeyFromShortcut` sets an id for a sidebar-action key only
(`modules/ExtensionShortcuts.sys.mjs`).

## 4. A module's global is not the window's

A `.sys.mjs` has no window globals. `MozXULElement`, `gBrowser`, `gURLBar`,
`document` and `window` are all `ReferenceError` inside a module, and the throw
takes the rest of the function with it - so a call that fails this way looks
like "the feature is missing", not like a crash, and the suite never sees it
because importing a module does not evaluate the line.

On 2026-12-21 `SadimWaslPanel.sys.mjs` reached `MozXULElement` bare and threw on
every launch, which aborted `SadimFeatures.init` at its fifth step: no features
stylesheet, no F2, no read later, no Retype, and no `SadimUrlbar.init`, which is
what creates the shield button. The artifact of `89c2fe3` shipped with a shield
panel and no button to open it.

Checked by: `features/tests/module-globals.test.mjs`, which scans the modules in
`features/` for those names used bare. Reach a window global through the window:
`win.MozXULElement`, `doc.createXULElement`.

## 5. A measurement is not a claim until it has a number

"The rows are dimmed by opacity" was said on 2026-12-21 after measuring the URL
span on a row that has no URL: it was empty, so it computed to the inherited
colour, and the wrong node produced a confident sentence. The real node had its
own colour, `rgb(83, 91, 104)` on `rgb(59, 48, 87)` - **1.75:1**, a defect.

The same week, a tree reading said the address bar's background no longer
existed and an audit said it did, at 610x2 white. The selector matched exactly
one element, in the focused state, at 610x2: the audit was right and the
reading was wrong.

Checked by: name the node, the property and the number. A ratio, a size, a
count, a sha. "Readable", "looks right" and "should work" are not results.

## 6. Never report a fix as reaching him without checking which build he is on

The tree being right is not the same as the artifact carrying it. On
2026-12-21 the branch's test draft held a `cba96a4` Windows installer beside an
`89c2fe3` Linux tarball under one version string, and both were older than the
fixes being reported; the file he was most likely to open was the older one.

Checked by: read the artifact's own record before saying a fix is in it -
`application.ini`'s `BuildID` and `SourceStamp`, or the release asset's upload
time against the commit's. Say which commit the artifact was built from, in the
same sentence as the fix.
