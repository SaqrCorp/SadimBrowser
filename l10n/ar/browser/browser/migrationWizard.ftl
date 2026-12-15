# This Source Code Form is subject to the terms of the Mozilla Public
# License, v. 2.0. If a copy of the MPL was not distributed with this
# file, You can obtain one at http://mozilla.org/MPL/2.0/.

## The import wizard's result lines. Mozilla's Arabic at ESR 153.9.0 has none
## of them, so they showed in English («3 bookmarks»). scripts/apply-l10n.py
## adds an id Mozilla's Arabic lacks when en-US has it. [CONFIRM] native review.

migration-wizard-progress-success-new-passwords =
    { $newEntries ->
        [zero] لم تُضف أي كلمة سر
        [one] أُضيفت كلمة سر واحدة
        [two] أُضيفت كلمتا سر
        [few] أُضيفت { $newEntries } كلمات سر
        [many] أُضيفت { $newEntries } كلمة سر
       *[other] أُضيفت { $newEntries } كلمة سر
    }
migration-wizard-progress-success-updated-passwords =
    { $updatedEntries ->
        [zero] لم تُحدّث أي كلمة سر
        [one] حُدّثت كلمة سر واحدة
        [two] حُدّثت كلمتا سر
        [few] حُدّثت { $updatedEntries } كلمات سر
        [many] حُدّثت { $updatedEntries } كلمة سر
       *[other] حُدّثت { $updatedEntries } كلمة سر
    }
migration-wizard-progress-success-new-bookmarks =
    { $newEntries ->
        [zero] لا علامات
        [one] علامة واحدة
        [two] علامتان
        [few] { $newEntries } علامات
        [many] { $newEntries } علامةً
       *[other] { $newEntries } علامة
    }
migration-wizard-progress-success-bookmarks =
    { $quantity ->
        [zero] لا علامات
        [one] علامة واحدة
        [two] علامتان
        [few] { $quantity } علامات
        [many] { $quantity } علامةً
       *[other] { $quantity } علامة
    }
migration-wizard-progress-success-favorites =
    { $quantity ->
        [zero] لا عناصر في المفضّلة
        [one] عنصر واحد في المفضّلة
        [two] عنصران في المفضّلة
        [few] { $quantity } عناصر في المفضّلة
        [many] { $quantity } عنصرًا في المفضّلة
       *[other] { $quantity } عنصر في المفضّلة
    }
migration-wizard-progress-success-extensions =
    { $quantity ->
        [zero] لا امتدادات
        [one] امتداد واحد
        [two] امتدادان
        [few] { $quantity } امتدادات
        [many] { $quantity } امتدادًا
       *[other] { $quantity } امتداد
    }
migration-wizard-progress-success-passwords =
    { $quantity ->
        [zero] لا كلمات سر
        [one] كلمة سر واحدة
        [two] كلمتا سر
        [few] { $quantity } كلمات سر
        [many] { $quantity } كلمة سر
       *[other] { $quantity } كلمة سر
    }
migration-wizard-progress-success-history =
    { $maxAgeInDays ->
        [one] من اليوم الأخير
        [two] من آخر يومين
        [few] من آخر { $maxAgeInDays } أيام
        [many] من آخر { $maxAgeInDays } يومًا
       *[other] من آخر { $maxAgeInDays } يوم
    }
migration-wizard-progress-success-payment-methods =
    { $quantity ->
        [zero] لا طرق دفع
        [one] طريقة دفع واحدة
        [two] طريقتا دفع
        [few] { $quantity } طرق دفع
        [many] { $quantity } طريقة دفع
       *[other] { $quantity } طريقة دفع
    }

# When no other browser is found, said plainly, with «إشارات مرجعية» for bookmarks and «سجل» for history
# (docs/DESIGN.md, Words). Mozilla's Arabic listed «بيانات أو علامات أو تأريخ أو كلمات سر».

migration-wizard-import-browser-no-browsers = لم يجد { -brand-short-name } على هذا الحاسوب متصفحًا آخر فيه إشارات مرجعية أو سجل أو كلمات سر لاستيرادها.
