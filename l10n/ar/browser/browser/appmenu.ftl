# This Source Code Form is subject to the terms of the Mozilla Public
# License, v. 2.0. If a copy of the MPL was not distributed with this
# file, You can obtain one at http://mozilla.org/MPL/2.0/.

# Sadim overlay for browser/browser/appmenu.ftl. The menu button shows three lines and says what it does, where
# Mozilla's Arabic names the application: SadimBrowser #130's answer to the owner's report of 2026-12-18, "why sadim
# menu is just sadim logo?". The update rows at the top of the menu, which show as soon as an update is ready
# (settings/prefs.js, app.update.badgeWaitTime), say what to do without Mozilla's dash; the restart row follows
# Mozilla's own Arabic for the same action («أعد التشغيل لتحديث»).

appmenuitem-banner-update-available =
    .label = نزّل تحديث { -brand-short-name }
appmenuitem-banner-update-manual =
    .label = نزّل تحديث { -brand-short-name }
appmenuitem-banner-update-unsupported =
    .label = تعذّر التحديث: هذا النظام غير مدعوم
appmenuitem-banner-update-restart =
    .label = أعِد التشغيل لتحديث { -brand-short-name }

# تبدأ القائمة الرئيسية بأربعة مربعات (Rooms، كريم، 2026-12-19)، لكل منها اسم قصير: تبويب جديد، نافذة جديدة،
# نافذة خاصة، نافذة تور (components/tor/locales).
appmenuitem-new-private-window =
    .label = نافذة خاصة

appmenu-menu-button-closed2 =
    .tooltiptext = افتح القائمة
    .label = القائمة
appmenu-menu-button-opened2 =
    .tooltiptext = أغلِق القائمة
    .label = القائمة
