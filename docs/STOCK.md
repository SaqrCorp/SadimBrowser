# What looks wrong and is Firefox's

Screens that read as defects, are stock behaviour, and are recorded here so the
next audit does not open them again. An entry earns its place with three things:
the file that does it, what it does on purpose, and why we are not overriding it.

## The private window's search box draws no placeholder

**What it looks like.** about:privatebrowsing's search box is the violet bar and
the magnifier, and nothing else: no "Search the web", no «ابحث في الويب». It
reads as a missing string, or as a text colour that matches the fill.

**What it is.** Firefox's own `contentSearchHandoffUI` draws the placeholder in
`.fake-textbox`, a div inside the button, at `opacity: 0.54`
(`browser/components/search/content/contentSearchHandoffUI.css`), and the
`about-private-browsing-search-btn` message the button also carries is an
attribute message (`.title`), so it draws no text of its own. Measured in the
dev2 artifact (BuildID 20261220113433, 1229x810 page, Xvfb and Marionette): the
div holds "Search the web" with
`data-l10n-id="about-private-browsing-search-placeholder"`, a box of 629x17,
opacity 0.54, colour #ececee, visibility visible, and zero pixels in that box
lighter than the fill in the same run. Forcing that div's opacity to 1 paints
the text at once; forcing only its colour, or repainting elsewhere on the page,
paints nothing; re-setting the same 0.54 paints nothing.

**Why we leave it.** It is Firefox's, not ours, and the comparison is direct:
stock Firefox 153.9.0esr (BuildID 20261202012535, ftp.mozilla.org, the same
1366x900 window, the same private page) also draws nothing there, with the same
opacity and colour on the same element. Sadim's own stylesheet sets only that
component's colour variables for the private page
(`theme/toolkit/themes/shared/sadim/content.css`, `:root.private
content-search-handoff-ui`: #ececee on #392a51) and never touches
`.fake-textbox`. Raising the opacity to 1 in our skin would paint the string by
treating the symptom, and would leave whatever makes it invisible in place for
the next person.

**The stock line.** The repository holds no copy of that stylesheet or of
`contentSearchHandoffUI.mjs` and no patch touches either, so both come from the
tree byte for byte.

**Not verified.** Why Firefox's own opacity leaves nothing painted at all rather
than a faint line is not established here; that is a Gecko paint question, and
the two builds behave identically, so it is not Sadim's to answer.

## The restart bar shows two languages at once

**What it looks like.** After a language change, Settings shows two message bars
one under the other: "Restart Sadim to apply these changes" with "Apply and
Restart", and «أعد تشغيل سديم لتطبيق التغييرات» with «طبّق وأعد التشغيل». It
reads as the same bar drawn twice.

**What it is.** One bar per locale, on purpose. Firefox's own component builds
them:
`browser/components/preferences/widgets/browser-language-restart-message.mjs`,
whose `loadMessages` says so in its comment ("Load the restart message in both
the old and new locales, or just one if the strings are the same") and keeps
both rows unless the message and the button label are identical. Measured in a
dev2 artifact (buildID 20261220113433) by rendering that component with
`pendingLocale: "ar"` in about:preferences: `shadowRoot.querySelectorAll("moz-message-bar").length === 2`.

**Why we leave it.** The two rows exist so a person who reads only one of the
two languages can still read the bar. Making it one row means overriding an
upstream component to change how a deliberate accessibility behaviour is
presented, and owning that patch across every ESR move, for a bar a person sees
once when they change language. `docs/AUDIT-RELEASE-2026-12.md`'s rule is the
same one: we do not spend a release's risk on a screen that is right.

**The stock line.** The repository holds no copy of that file (`git ls-files`
finds none) and no patch touches it, so the component in a Sadim build is
Firefox's own code, byte for byte, as it comes from the tree. That is the
evidence and it stands on its own.

What was not done, as a separate statement: this bar was not compared against a
stock build. One is available - `firefox-153.9.0esr.tar.xz` from
ftp.mozilla.org, BuildID 20261202012535 - and was run for the entry below, but
not for this one.

**Not verified in place.** The render above put the component in a plain host in
the page, so the bars carry Firefox's message-bar styling rather than their real
place in the Languages pane. The count of bars is what was measured.

## Performance is a group, not a pane

**What it looks like.** A person reading the settings markup, or a grep of the
package, finds `setting-group groupid="performance"` twice: once carrying
`hidden="true"` and `data-category="paneGeneral"`, and once where it actually
draws. It reads as a pane that has gone missing from the rail.

**What it is, measured.** The Performance settings render as one group inside
**Tabs and browsing**, not as a rail section. In the dev2 artifact (buildID
20261220113434, 1366x900, `gotoPref("paneTabsBrowsing")`, read back from the
DOM): `setting-group[groupid=performance]` has no `hidden` attribute, no
`data-category`, `display: flex`, a box of 720 by 502, and it holds Firefox's
own rows (`performance-group`, the recommended-settings switch, hardware
acceleration) with Sadim's rows in the same group: `sadim-memory-saver` and its
timeout, the energy saver, and the data saver.

The rail has no Performance entry in either language. The markup's second copy,
hidden in General, is the pre-migration home Firefox keeps in the package; it
never renders. That copy is why a grep suggests a hidden group in General, and
the element that draws is the one measured above.

**Why we leave it.** It is stock's arrangement, and our rows already sit in the
visible group where they belong. Nothing of ours to change.

**The consequence, and the reason this entry exists.** No capture, caption,
release note or page may name a "Performance pane", in either language: the
browser does not have one. A figure of these settings is a figure of the Tabs and
browsing pane.
