# This Source Code Form is subject to the terms of the Mozilla Public
# License, v. 2.0. If a copy of the MPL was not distributed with this
# file, You can obtain one at http://mozilla.org/MPL/2.0/.

# Sadim overlay for browser/browser/tabbrowser.ftl, after the en-US overlay: the tab group and split view strings,
# written in Arabic. Mozilla's translation called the saved groups «التبويبات المغلقة» (closed tabs), opened a saved
# group "in a new tab group" instead of a new window, and gave no count of the tabs a menu item moves.
# These items carry no access key in Arabic: the underline falls on joined letters and breaks them (owner,
# 2026-12-13). Their `.accesskey` stays, empty, or the build drops the message and the menu shows the English
# (tests/identity/test_l10n.py). [CONFIRM] native review.

tab-group-menu-closed-tab-group =
    .label = { $tabGroupName }
    .title = { $tabGroupName }، محفوظة

tab-group-description = { $tabGroupName }، مجموعة تبويبات
tab-group-label-tooltip-collapsed = { $tabGroupName }، مطويّة
tab-group-label-tooltip-expanded = { $tabGroupName }، مفتوحة

tab-context-move-tab-to-new-group =
    .label =
        { $tabCount ->
            [1] أضف التبويب إلى مجموعة جديدة
            [one] أضف التبويب إلى مجموعة جديدة
            [two] أضف التبويبين إلى مجموعة جديدة
            [few] أضف { $tabCount } تبويبات إلى مجموعة جديدة
            [many] أضف { $tabCount } تبويبًا إلى مجموعة جديدة
           *[other] أضف { $tabCount } تبويب إلى مجموعة جديدة
        }
    .accesskey = { "" }
tab-context-move-tab-to-group =
    .label =
        { $tabCount ->
            [1] أضف التبويب إلى مجموعة
            [one] أضف التبويب إلى مجموعة
            [two] أضف التبويبين إلى مجموعة
            [few] أضف { $tabCount } تبويبات إلى مجموعة
            [many] أضف { $tabCount } تبويبًا إلى مجموعة
           *[other] أضف { $tabCount } تبويب إلى مجموعة
        }
    .accesskey = { "" }

tab-context-move-tab-to-group-saved-groups =
    .label = المجموعات المحفوظة

tab-context-reopen-tab-group =
    .label = أعد فتح مجموعة التبويبات

tab-group-context-open-saved-group-in-new-window =
    .label = افتح المجموعة في نافذة جديدة

tab-context-separate-split-view =
    .label = افصل العرض المنقسم
    .accesskey = { "" }

split-view-menuitem-separate-tabs =
    .label = افصل التبويبين

split-view-menuitem-close-both-tabs =
    .label = أغلق التبويبين
