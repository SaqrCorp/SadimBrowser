# This Source Code Form is subject to the terms of the Mozilla Public
# License, v. 2.0. If a copy of the MPL was not distributed with this
# file, You can obtain one at http://mozilla.org/MPL/2.0/.

# Sadim overlay for browser/browser/preferences/preferences.ftl, after the en-US overlay. [CONFIRM] native review.

data-collection =
    .label = جمع البيانات في { -brand-short-name }
    .description = لا يرسل { -brand-short-name } أي بيانات تقنية أو بيانات تفاعل، ولا إشارات استخدام أو دراسات. ولا يرسل ملخّص انهيار إلا إذا سمحت بذلك.
    .searchkeywords = قياس عن بعد

data-collection-backlogged-crash-reports =
    .label = أرسل ملخّصات الانهيار دون أن تسألني
    .description = يضم الملخّص الإصدار والنظام والموضع الذي انهار فيه { -brand-short-name } من شيفرته، ولا يضم عناوين الصفحات ولا شيئًا من الذاكرة.
    .accesskey = س

collection-backlogged-crash-reports2 =
    .label = أرسل ملخّصات الانهيار دون أن تسألني
    .accesskey = س
collection-backlogged-crash-reports-description = يضم الملخّص الإصدار والنظام والموضع الذي انهار فيه { -brand-short-name } من شيفرته، ولا يضم عناوين الصفحات ولا شيئًا من الذاكرة.

account-sync-section =
    .heading = عام

pane-account-sync-title2 = عام
    .title = عام

is-default-browser-2 =
    .message = { -brand-short-name } هو متصفحك المبدئي.

is-not-default-browser-2 =
    .message = { -brand-short-name } ليس متصفحك المبدئي.

# Mozilla's Arabic has no translation of this message yet, so Firefox showed it in English; added here.
security-privacy-status-trackers-label = { $trackerCount ->
        [zero] لم يُحظر أي متتبع خلال الشهر الماضي
        [one] حُظر متتبع واحد خلال الشهر الماضي
        [two] حُظر متتبعان خلال الشهر الماضي
        [few] حُظرت { $trackerCount } متتبعات خلال الشهر الماضي
        [many] حُظر { $trackerCount } متتبعًا خلال الشهر الماضي
       *[other] حُظر { $trackerCount } متتبع خلال الشهر الماضي
    }

# Sadim's Arabic for Firefox's Enhanced Tracking Protection: «الحماية من التتبع»,
# with «التتبع», SShield's one word for tracking; trackers are «المتتبعات», one
# «متتبع», and block is «يحظر» (owner, 2026-12-15). [CONFIRM] native review.

content-blocking-enhanced-tracking-protection = الحماية من التتبع

security-privacy-status-ok-header = { -brand-short-name } يحميك

security-privacy-status-ok-label = الحماية من التتبع مفعّلة

preferences-etp-status-header =
    .description = تستعمل المواقع المتتبعات لتتبعك من موقع إلى آخر. يحظرها { -brand-short-name } وأنت تتصفّح.
    .label = الحماية من التتبع

preferences-etp-header =
    .heading = الحماية من التتبع

preferences-etp-manage-exceptions-button =
    .description = إدارة المواقع الإلكترونية التي تم تعطيل «الحماية من التتبع» فيها.
    .label = أدر الاستثناءات
