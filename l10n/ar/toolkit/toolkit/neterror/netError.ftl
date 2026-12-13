# This Source Code Form is subject to the terms of the Mozilla Public
# License, v. 2.0. If a copy of the MPL was not distributed with this
# file, You can obtain one at http://mozilla.org/MPL/2.0/.

# تظهر حين تتعذّر صفحة في نطاق VPN لأن اتصالها منقطع (vpn/ وpatches/0071).
# زر «حاول مجددًا» يعيد تحميل الصفحة، وإعادة التحميل تعيد الاتصال.

fp-neterror-vpn-error-title = اتصال ⁨VPN⁩ منقطع
fp-neterror-vpn-error-description = لا يحمّل هذا التبويب الصفحات إلا عبر ⁨VPN⁩، لذلك أُوقفت هذه الصفحة بدل أن تُحمَّل عبر شبكتك أنت. حاول مجددًا لإعادة الاتصال، أو افحص الاتصال من زر ⁨VPN⁩ في شريط الأدوات.

# صفحات أخطاء الاتصال الشائعة بكلمات أقصر وأوضح: ما الذي حدث أولًا، ثم ما يمكن تجربته.
# [CONFIRM] مراجعة لغوية من متحدث أصلي.

neterror-dns-not-found-title = لم يُعثر على الموقع
fp-neterror-offline-intro = تعذّر على { -brand-short-name } الوصول إلى الخادوم على <strong>{ $hostname }</strong>.
fp-neterror-offline-intro-2 = لم يجد { -brand-short-name } الموقع <strong>{ $hostname }</strong>. ربما كُتب العنوان خطأً، أو لم يعد الموقع موجودًا.
fp-neterror-net-timeout-intro = استغرق الخادوم على <strong>{ $hostname }</strong> وقتًا طويلًا للرد.
neterror-http-empty-response = تحقّق من كتابة العنوان دون أخطاء، ثم حاول مجددًا بعد قليل.
neterror-dns-not-found-hint-check-network-2 = تحقّق من أنك متصل بالإنترنت.
neterror-dns-not-found-hint-firewall-2 = إن كنت متصلًا، فتحقّق من أن جدار حماية أو برنامج أمان لا يمنع { -brand-short-name }.
neterror-load-error-try-again = قد يكون الموقع متوقفًا أو مشغولًا. حاول مجددًا بعد دقائق.
neterror-load-error-connection = إن لم تُحمَّل أي صفحة، فتحقّق من اتصال حاسوبك بالشبكة.
neterror-load-error-firewall = إن كان جدار حماية أو خادوم وسيط يحمي حاسوبك أو شبكتك، فتأكّد من أنه يسمح لـ { -brand-short-name } بالوصول إلى الوِب.
neterror-proxy-connect-failure-settings = تأكّد من صحة إعدادات الخادوم الوسيط.
neterror-proxy-connect-failure-contact-admin = اسأل مدير شبكتك عمّا إذا كان الخادوم الوسيط يعمل.
neterror-net-offline = اضغط «حاول مجددًا» للعودة إلى الاتصال وإعادة تحميل الصفحة.
