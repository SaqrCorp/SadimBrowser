# This Source Code Form is subject to the terms of the Mozilla Public
# License, v. 2.0. If a copy of the MPL was not distributed with this
# file, You can obtain one at http://mozilla.org/MPL/2.0/.

# Sadim's controls for one site in the site panel (privacy/chrome/sitePanel.js).
# scripts/apply.sh installs this file as browser/sadim/privacy.ftl in the
# Arabic l10n checkout. Written in Arabic, not translated; [CONFIRM] native review.

sadim-privacy-site-header = هذا الموقع

sadim-privacy-scripts =
    .label = البرامج النصية
    .description = أوقفها لحظر البرامج النصية لهذا الموقع. تحتاجها مواقع كثيرة لتعمل.
sadim-privacy-https =
    .label = الاتصال الآمن فقط
    .description = يفتح هذا الموقع عبر HTTPS، وينبّهك أولًا إن تعذّر ذلك.
sadim-privacy-forget =
    .label = انسَ هذا الموقع عند إغلاق { -brand-short-name }
    .description = يحذف ملفات تعريف الارتباط وبيانات الموقع عند إغلاقك { -brand-short-name }.

# Variables:
#   $count (Number) - Permissions this site has, such as camera or location; picks the plural form.
#   $shown (String) - The same number, already in the reader's digits (privacy/chrome/sitePanel.js).
sadim-privacy-permissions =
    .label =
        { $count ->
            [0] لا أذونات لهذا الموقع
            [one] إذن واحد لهذا الموقع
            [two] إذنان لهذا الموقع
            [few] { $shown } أذونات لهذا الموقع
            [many] { $shown } إذنًا لهذا الموقع
           *[other] { $shown } إذن لهذا الموقع
        }

sadim-privacy-reset =
    .label = إعادة ضبط هذا الموقع
sadim-privacy-reset-done = عاد هذا الموقع إلى إعدادات { -brand-short-name } الافتراضية.
sadim-privacy-forget-on = سيحذف { -brand-short-name } بيانات هذا الموقع عند إغلاقه.
sadim-privacy-forget-off = سيحتفظ { -brand-short-name } ببيانات هذا الموقع.
sadim-privacy-save-error = تعذّر الحفظ. حاول مرة أخرى.
