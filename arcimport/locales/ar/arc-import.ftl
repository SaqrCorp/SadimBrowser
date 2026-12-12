# This Source Code Form is subject to the terms of the Mozilla Public
# License, v. 2.0. If a copy of the MPL was not distributed with this
# file, You can obtain one at http://mozilla.org/MPL/2.0/.

## Sadim's Arc import (arcimport/ in SadimBrowser). [CONFIRM] native review.

migration-wizard-migrator-display-name-arc = Arc
sadim-arc-untitled-space = المساحة { $number }

## The import wizard, when importing from Arc. [CONFIRM] native review.

sadim-arc-spaces-option-label = المساحات والتبويبات المثبتة
sadim-arc-list-spaces-label =
    { $spaces ->
        [zero] لا مساحات
        [one] مساحة واحدة
        [two] مساحتان
        [few] { $spaces } مساحات
        [many] { $spaces } مساحةً
       *[other] { $spaces } مساحة
    } ({ $tabs ->
        [zero] لا تبويبات مثبتة
        [one] تبويب مثبت واحد
        [two] تبويبان مثبتان
        [few] { $tabs } تبويبات مثبتة
        [many] { $tabs } تبويبًا مثبتًا
       *[other] { $tabs } تبويب مثبت
    }، { $folders ->
        [zero] بلا مجلدات
        [one] مجلد واحد
        [two] مجلدان
        [few] { $folders } مجلدات
        [many] { $folders } مجلدًا
       *[other] { $folders } مجلد
    })
sadim-arc-progress-success-spaces =
    { $spaces ->
        [zero] لا مساحات
        [one] مساحة واحدة
        [two] مساحتان
        [few] { $spaces } مساحات
        [many] { $spaces } مساحةً
       *[other] { $spaces } مساحة
    }: { $pinnedTabs ->
        [zero] لا تبويبات مثبتة
        [one] تبويب مثبت واحد
        [two] تبويبان مثبتان
        [few] { $pinnedTabs } تبويبات مثبتة
        [many] { $pinnedTabs } تبويبًا مثبتًا
       *[other] { $pinnedTabs } تبويب مثبت
    }
sadim-arc-progress-success-spaces-groups =
    { $spaces ->
        [zero] لا مساحات
        [one] مساحة واحدة
        [two] مساحتان
        [few] { $spaces } مساحات
        [many] { $spaces } مساحةً
       *[other] { $spaces } مساحة
    }: { $pinnedTabs ->
        [zero] لا تبويبات مثبتة
        [one] تبويب مثبت واحد
        [two] تبويبان مثبتان
        [few] { $pinnedTabs } تبويبات مثبتة
        [many] { $pinnedTabs } تبويبًا مثبتًا
       *[other] { $pinnedTabs } تبويب مثبت
    }، و{ $groupedTabs ->
        [one] تبويب واحد
        [two] تبويبان
        [few] { $groupedTabs } تبويبات
        [many] { $groupedTabs } تبويبًا
       *[other] { $groupedTabs } تبويب
    } في { $groups ->
        [one] مجموعة تبويب واحدة
        [two] مجموعتي تبويب
        [few] { $groups } مجموعات تبويب
        [many] { $groups } مجموعة تبويب
       *[other] { $groups } مجموعة تبويب
    }
sadim-arc-progress-success-spaces-limit =
    { $spaces ->
        [zero] لا مساحات
        [one] مساحة واحدة
        [two] مساحتان
        [few] { $spaces } مساحات
        [many] { $spaces } مساحةً
       *[other] { $spaces } مساحة
    }: { $opened ->
        [one] فُتح تبويب واحد
        [two] فُتح تبويبان
        [few] فُتحت { $opened } تبويبات
        [many] فُتح { $opened } تبويبًا
       *[other] فُتح { $opened } تبويب
    }، والباقي ({ $skipped }) في العلامات فقط
sadim-arc-progress-already-open = مفتوحة من استيراد سابق
sadim-arc-progress-error = تعذّر فتح المساحات
