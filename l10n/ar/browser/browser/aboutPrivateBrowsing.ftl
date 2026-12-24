# This Source Code Form is subject to the terms of the Mozilla Public
# License, v. 2.0. If a copy of the MPL was not distributed with this
# file, You can obtain one at http://mozilla.org/MPL/2.0/.

# Sadim overlay for browser/browser/aboutPrivateBrowsing.ftl: the private
# window's search box says what the new tab's and the address bar's say
# (browser.ftl overlay, newtab.ftl). [CONFIRM] native review.

about-private-browsing-handoff =
    .title = ابحث في { $engine } أو أدخل عنوانًا
about-private-browsing-handoff-no-engine =
    .title = ابحث أو أدخل عنوانًا
about-private-browsing-handoff-text = ابحث في { $engine } أو أدخل عنوانًا
about-private-browsing-handoff-text-no-engine = ابحث أو أدخل عنوانًا

# The private window's own copy (row ف6; owner, 2026-12-21: "the private window's Arabic copy is machine-translated:
# «الكعكات» for cookies, and «كل نوافذ الخاصة» is not grammatical"). Mozilla's Arabic for these strings is a
# word-for-word pass: «الكعكات» for cookies, «بيانات الولوج» for sign-in data, «أنت خارج نطاق التسجيل» for "you're off
# the record", and the spacing of a machine. This is the first thing a reader sees in private mode, and it tells them
# the product is translated rather than written. Rewritten in فصحى, with the words docs/DESIGN.md already fixes:
# «نافذة خاصة», «ملفات تعريف الارتباط», «السجل» (never «التأريخ»), «المتتبعات» (never «المتعقّبات»), and one term per
# concept across the whole window.
about-private-browsing-not-private = هذه ليست نافذة خاصة.
about-private-browsing-nova-info-header = لا يُسجَّل شيء مما تفعله هنا
about-private-browsing-nova-info-subheader2 = نحذف جميع عمليات البحث وبيانات تسجيل الدخول عند إغلاق جميع نوافذ التصفح الخاص. ووسائل الحماية المدمجة في { -brand-short-name } مفعّلة هنا أيضًا، مثل حظر المتتبعات.
about-private-browsing-nova-info-body = عند إغلاق جميع نوافذ التصفح الخاص، تُحذف ملفات تعريف الارتباط وسجل التصفح وبيانات المواقع.
about-private-browsing-nova-info-link = مَن قد يرى نشاطي؟
about-private-browsing-felt-privacy-v1-info-header = لا يترك أثرًا على هذا الجهاز
about-private-browsing-felt-privacy-v1-info-body = يحذف { -brand-short-name } ملفات تعريف الارتباط والسجل وبيانات المواقع عند إغلاق جميع نوافذ التصفح الخاص.
about-private-browsing-felt-privacy-v1-info-link = مَن قد يرى نشاطي؟
about-private-browsing-private-window-redesign-subheader = صُمّم { -brand-short-name } لحماية خصوصيتك أثناء التصفح، بوسائل حماية مدمجة من التتبع. عند إغلاق هذه النافذة تُحذف ملفات تعريف الارتباط وسجل التصفح وبيانات المواقع، فتبقى خصوصيتك محفوظة عن الآخرين الذين يستخدمون هذا الجهاز.
about-private-browsing-search-banner-title = محرّك البحث في النوافذ الخاصة هو { $engineName }
about-private-browsing-focus-promo-text = يمسح تطبيق الهاتف للتصفح الخاص السجل وملفات تعريف الارتباط في كل مرة.
about-private-browsing-focus-promo-text-c = يمسح { -focus-brand-name } سجل التصفح في كل مرة، ويمنع الإعلانات والمتتبعات في الوقت نفسه.
