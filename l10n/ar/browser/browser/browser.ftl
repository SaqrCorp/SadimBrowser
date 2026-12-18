# This Source Code Form is subject to the terms of the Mozilla Public
# License, v. 2.0. If a copy of the MPL was not distributed with this
# file, You can obtain one at http://mozilla.org/MPL/2.0/.

# Sadim overlay for browser/browser/browser.ftl: the site panel (trust panel)
# speaks plainly about what it does, with no mascot voice («على الحراسة»،
# «خارج الخدمة»), and in the masculine for Sadim. internal privacy-security notes,
# "The site panel". [CONFIRM] native review.

trustpanel-header-enabled = { -brand-product-name } يحميك
trustpanel-etp-description-disabled = شغّل الحماية لحظر المتتبعات في هذا الموقع.
trustpanel-description-disabled = الحماية متوقفة في هذا الموقع. أعد تشغيلها لحظر المتتبعات فيه.

# The address bar's search-mode hint names the key, as Chrome's Arabic does
# («مفتاح Tab»), where Mozilla's Arabic writes a bare Latin "tab" (internal identity notes,
# row I19). [CONFIRM] native review.
press-tab-label = اضغط على مفتاح Tab لتحديد:

# شريط العنوان (الجولة 3، internal redesign notes؛ internal urlbar notes).
# عناوين المجموعات تقول ما فيها لا اسم منتج، وصف التبويب المفتوح يقول إلى أين
# يذهب Enter، والنص البديل في الحقل بفعل «ابحث في» كما في سطر Enter.
# [CONFIRM] native review.

urlbar-group-firefox-suggest =
    .label = السجل والإشارات المرجعية والتبويبات
urlbar-group-quickactions =
    .label = الإجراءات
urlbar-result-action-switch-tab = انتقل إلى التبويب المفتوح
urlbar-switch-to-tab =
    .value = انتقل إلى التبويب المفتوح:

# The address bar says what the new tab's search box says (the newtab/newtab.ftl
# overlay, owner 2026-12-11): «ابحث في نور أو أدخل عنوانًا», with «في» for the
# engine where Mozilla writes «بـ», and «عنوانًا» with its tanween (owner's
# review, 2026-12-17). [CONFIRM] native review.
urlbar-placeholder =
    .placeholder = ابحث أو أدخل عنوانًا
urlbar-placeholder-with-name =
    .placeholder = ابحث في { $name } أو أدخل عنوانًا

# Sadim's Arabic for Firefox's Enhanced Tracking Protection: «الحماية من التتبع»,
# with «التتبع», SShield's one word for tracking; trackers are «المتتبعات», one
# «متتبع», and block is «يحظر» (owner, 2026-12-15). In the site panel it is a
# quiet row under SShield's switch: the name only, the switch shows on or off
# (components/sadimshield/content/panel.js). [CONFIRM] native review.

trustpanel-etp-label-enabled = الحماية من التتبع

trustpanel-etp-label-disabled = الحماية من التتبع

trustpanel-etp-toggle-on =
    .aria-label = الحماية من التتبع مفعّلة لـ{ $host }

trustpanel-etp-toggle-off =
    .aria-label = الحماية من التتبع معطّلة لـ{ $host }
