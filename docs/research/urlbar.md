# The address bar: research for round 3

What other browsers do with the address bar, what people complain about, and what Sadim takes from it. Every source
was read on the live web on 2026-12-12 unless a row says otherwise. No vendor image is copied into this repository;
the reference captures made while working (Brave 1.101.63, Chrome 159 on Linux) were for comparison only.

The design this led to is in `docs/design/REDESIGN.md`, section 10, and the rules in `docs/DESIGN.md`, "Address bar".

## 1. Where Sadim starts

| Fact | Source |
| --- | --- |
| Sadim 153 is Firefox ESR 153. ESR 153 has the Firefox 138 address bar (the unified search button) and the 149 site panel (trust panel); the "Nova" restyle of Firefox 157 is off (`browser.nova.enabled` false), so `urlbar/view-proton.css` is the stylesheet that draws the list | The build's own `omni.ja`, read 2026-12-12 |
| Firefox's site button shows a shield with a check on a secure page (`trust-icon-active.svg`) and a struck lock with the words "Not Secure" on one that is not | `browser/themes/shared/identity-block/identity-block.css` in the build |
| Firefox joins a row's title and host with an em dash (`content: "\2014"` on `.urlbarView-title-separator::before`) | `view-proton.css` in the build |
| Arc, often cited for its command bar, closes on 2026-12-22 | https://resources.arc.net/hc/en-us/articles/44412972248471-Arc-Sunset-Key-Dates-and-What-to-Expect and https://www.theverge.com/tech/1016832/arc-browser-shutting-down |

## 2. What other browsers do

| Finding | Source | What Sadim does |
| --- | --- | --- |
| Chrome replaced the lock with a "tune" icon (sliders) in Chrome 117, because only 11% of people in its study understood what the lock meant; many read it as "this site is trustworthy" | https://blog.chromium.org/2023/05/an-update-on-lock-icon.html | The site button is Saqr Icons' `sliders-horizontal` on a secure page: it says "settings for this site", not "safe" |
| People read Firefox's new shield with a check as a verdict that the site is safe, which it is not | https://connect.mozilla.org/t5/discussions/trustpanel-s-shield-with-checkmark-icon-may-create-a/m-p/121404 | No check mark on the site button. The shield in the field is SShield's alone, and it counts what was stopped rather than promising safety |
| A connection problem shows as words next to an icon | Chromium's guidelines (next row); Firefox's own "Not Secure" label | The open lock and "Not secure" / «غير آمن» in a capsule, never colour alone |
| Chromium's URL display guidelines: show the registrable domain (eTLD+1) prominently, keep URLs left to right and isolated from surrounding text, never let page text spoof the origin | https://chromium.googlesource.com/chromium/src/+/HEAD/docs/security/url_display_guidelines/url_display_guidelines.md | Firefox already emphasises the domain and isolates the URL; Sadim keeps it and sets every host placeable in Arabic strings inside isolates (U+2068, U+2069) |
| Brave puts the Shields button at the far end of the field, with a count badge: no badge at 0, "99+" above 99, white on neutral grey, grey when Shields are down | Brave 1.101.63 on Linux, observed 2026-12-12; https://github.com/brave/brave-browser/issues/18630 | `#sadim-shield-button` at the end of the field: no figures at 0, "99+" above 99, a neutral capsule, the struck shield and "Off" when SShield is off |
| Brave added a setting to hide the count because a rising number distracted people | https://github.com/brave/brave-browser/issues/3121 and https://github.com/brave/brave-core/pull/3150 | Right click on the button: "Show the count" (`sadim.urlbar.shieldCount`) |
| Vivaldi labels each group of results in the address field's list | https://vivaldi.com/blog/address-field-drop-down-guide/ and https://help.vivaldi.com/desktop/navigation/address-bar/ | Group labels say what is in the group ("History, bookmarks and tabs", "Actions"), at full contrast |
| Baymard: keep suggestion lists short (around 10 rows at most) so they can be scanned | https://baymard.com/blog/autocomplete-design | Firefox's limit of 10 rows stays |
| NN/g: style what the user typed and what the list suggests differently, so people see what will be searched | https://www.nngroup.com/articles/site-search-suggestions/ | Firefox's bold typed match stays; the host is muted so the title leads |

## 3. What people complain about, and what Sadim avoids

| Complaint | Source | Rule for Sadim |
| --- | --- | --- |
| The lock is misread as "the site is safe" | Chromium blog above | No trust promise in the site button |
| A check mark on a shield reads as a safety verdict | Mozilla Connect thread above | No check mark |
| A count badge that cannot be hidden | Brave issue 3121 above | The count can be hidden from the button's own menu |
| Enter goes somewhere the user did not mean (an autofilled site instead of a search) | NN/g above; Firefox's switch to tab and autofill rows | The line under the list says what Enter will do with the chosen row, before Enter is pressed |
| "Switch to tab" is unclear about which tab and what happens | Firefox's own wording | "Go to open tab" / «انتقل إلى التبويب المفتوح», with a window icon |
| Sponsored rows and trending searches in the list | Firefox Suggest, Chrome | None in Sadim (already off); the group label no longer names a product |
| A list that pops open full of rows when the field is only focused | Firefox's top sites on focus | Not changed in this round; noted for the next |
| The bar growing and bouncing when it opens | Firefox's 150 ms scale from 98% | Turned off: the field opens in place |
| Right to left text spoofing a host | Chromium guidelines above | Hosts and engine names in Arabic strings are isolated |

## 4. Not verified

- The 11% figure is Google's own study as reported in its blog; the study itself is not public.
- Brave's badge colours were observed in one version on Linux, not read from a specification.
