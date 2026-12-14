# This Source Code Form is subject to the terms of the Mozilla Public
# License, v. 2.0. If a copy of the MPL was not distributed with this
# file, You can obtain one at http://mozilla.org/MPL/2.0/.

# Sadim overlay for browser/browser/aboutDialog.ftl: Sadim's own wording, after the en-US overlay. [CONFIRM] native review.
#
# Every Latin run in an Arabic sentence (Mozilla, Firefox, 2.0, the version, the architecture, an address) sits
# between U+2068 FIRST STRONG ISOLATE and U+2069 POP DIRECTIONAL ISOLATE, invisible here, so it cannot reorder the
# Arabic around it. Firefox's Fluent does not isolate placeables in chrome documents (the built About window's
# version line has no isolates), so placeables holding Latin are isolated by hand too. tests/identity/test_about.py
# fails on a Latin run without them.

community-exp = { -brand-short-name } من صنع { -vendor-short-name }، مبنيّ على الشيفرة المصدرية لـ ⁨Mozilla Firefox⁩ التي يطوّرها <label data-l10n-name="community-exp-creditsLink">مجتمعٌ عالميّ</label>.
community-2 = { -brand-short-name } من صنع { -vendor-short-name }، مبنيّ على الشيفرة المصدرية لـ ⁨Mozilla Firefox⁩ التي يطوّرها <label data-l10n-name="community-creditsLink">مجتمعٌ عالميّ</label>.
helpus = { -brand-short-name } مفتوح المصدر، برخصة ⁨Mozilla⁩ العامة ⁨2.0⁩، وهي رخصة ⁨Firefox⁩ نفسها.
bottom-links-privacy = إعدادات الخصوصية

# قناة التحديث بالكلمات؛ نسخة الإصدار العام تُخفي السطر.
aboutdialog-channel-description =
    { $channel ->
        [test] هذه نسخة اختبار، ولا تصلها التحديثات.
        [dev] قناة التطوير: نسخ مبكرة للمختبِرين، تُحدَّث كثيرًا.
        [beta] القناة التجريبية: تصل إليها الإصدارات الجديدة أولًا.
        [nightly] القناة الليلية: نسخة جديدة كل يوم.
       *[other] تصل التحديثات إلى هذه النسخة من قناة خاصة بها.
    }

aboutdialog-help-user = مساعدة { -brand-product-name }
aboutdialog-submit-feedback = أرسِل ملاحظاتك
releaseNotes-link = ما الجديد
aboutDialog-version = الإصدار ⁨{ $version }⁩ ({ $bits } بت)
aboutDialog-version-nightly = الإصدار ⁨{ $version }⁩ (بُني في ⁨{ $isodate }⁩، { $bits } بت)
aboutdialog-version-arch = الإصدار ⁨{ $version }⁩ (⁨{ $arch }⁩)
aboutdialog-version-arch-nightly = الإصدار ⁨{ $version }⁩ (بُني في ⁨{ $isodate }⁩، ⁨{ $arch }⁩)

# No access key in Arabic: Firefox underlines the key's letter, which cuts through the joined Arabic word (owner's
# rule C, 2026-12-13). The button has focus when the window opens, so Enter still presses it. The `.accesskey`
# stays, empty: the build drops a message whose Arabic lacks one, and the button then shows the English.
update-checkForUpdatesButton =
    .label = تحقق مِن التحديثات
    .accesskey = { "" }
update-updateButton =
    .label = أعد التشغيل لتحديث { -brand-shorter-name }
    .accesskey = { "" }

# The address and the progress isolated; no dash in the progress line.
aboutdialog-update-downloading = يجري تنزيل التحديث (<label data-l10n-name="download-status">⁨{ $transfer }⁩</label>)
aboutdialog-update-manual-with-link = التحديثات متاحة في <label data-l10n-name="manual-link">⁨{ $displayUrl }⁩</label>
update-internal-error2 = تعذر التحقق من وجود تحديثات بسبب خطأ داخلي. التحديثات متاحة في <label data-l10n-name="manual-link">⁨{ $displayUrl }⁩</label>
