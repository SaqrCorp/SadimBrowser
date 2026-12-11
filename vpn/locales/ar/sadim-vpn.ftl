# This Source Code Form is subject to the terms of the Mozilla Public
# License, v. 2.0. If a copy of the MPL was not distributed with this
# file, You can obtain one at http://mozilla.org/MPL/2.0/.

# معالج VPN في سديم: زر شريط الأدوات ولوحته وقسم الإعدادات ونافذة الاتصال.
# تبقى «VPN» بالحروف اللاتينية كما في نصوص Firefox العربية.

## زر شريط الأدوات. ‎$name‎ اسم الاتصال، و‎$country‎ اسم بلد المخرج.

sadim-vpn-button-off =
    .label = VPN
    .tooltiptext = VPN: غير مفعّل في هذا التبويب
sadim-vpn-button-connecting =
    .label = VPN
    .tooltiptext = VPN: جارٍ الاتصال عبر { $name }
sadim-vpn-button-on =
    .label = VPN
    .tooltiptext = VPN: متّصل عبر { $name }
sadim-vpn-button-on-country =
    .label = VPN
    .tooltiptext = VPN: متّصل عبر { $name }، والمخرج في { $country }
sadim-vpn-button-failed =
    .label = VPN
    .tooltiptext = VPN: ‏{ $name } غير متّصل. لن تُحمَّل الصفحات في هذا التبويب حتى يعود.

## اللوحة

sadim-vpn-panel-title = VPN
sadim-vpn-status-off = غير مفعّل في هذا التبويب
sadim-vpn-status-connecting = جارٍ الاتصال عبر { $name }
sadim-vpn-status-on = متّصل عبر { $name }
sadim-vpn-status-failed = { $name } غير متّصل
sadim-vpn-status-exit = المخرج في { $country }
sadim-vpn-status-exit-hidden = تُحمَّل الصفحات عبر النفق. فحص بلد المخرج معطّل في الإعدادات.
sadim-vpn-status-blocked = لن تُحمَّل الصفحات في هذا التبويب حتى يعود الاتصال، ولن تُحمَّل أبدًا من دونه.
sadim-vpn-status-off-detail = تُحمَّل الصفحات في هذا التبويب عبر شبكتك أنت.
sadim-vpn-reconnect-button =
    .label = أعِد الاتصال
sadim-vpn-scope-select =
    .label = ينطبق على
sadim-vpn-scope-window =
    .label = هذه النافذة
sadim-vpn-scope-container =
    .label = الحاوية: { $name }
sadim-vpn-scope-private =
    .label = النوافذ الخاصة
sadim-vpn-scope-profile =
    .label = كل التبويبات
sadim-vpn-scope-window-note = حتى تُغلق هذه النافذة فقط.
sadim-vpn-choice-group =
    .label = الاتصال
sadim-vpn-choice-inherit =
    .label = اتبع الإعداد الأعمّ
sadim-vpn-choice-off =
    .label = معطّل
sadim-vpn-empty = أضف ملف WireGuard أو خادومًا وسيطًا لتستخدمه هنا. لا يتضمّن { -brand-short-name } خدمة VPN.
sadim-vpn-empty-button =
    .label = أضف اتصالًا
sadim-vpn-settings-button =
    .label = إعدادات VPN

## سبب فشل الاتصال: sadim-vpn-error-<code>

sadim-vpn-error-missing = جسر WireGuard غير موجود في هذا التثبيت. ثبّت { -brand-short-name } من جديد.
sadim-vpn-error-start = لم يبدأ جسر WireGuard.
sadim-vpn-error-timeout = استغرق بدء جسر WireGuard وقتًا طويلًا.
sadim-vpn-error-config = تعذّرت قراءة ملف WireGuard المحفوظ. أضفه من جديد في الإعدادات.
sadim-vpn-error-unreachable = الخادوم الوسيط لا يستجيب.
sadim-vpn-error-no-internet = تمّ الاتصال، لكن الصفحات لا تُحمَّل عبره. تأكّد أن الخادوم يعمل وأن المفاتيح سارية.
sadim-vpn-error-bridge-exit = توقّف جسر WireGuard.
sadim-vpn-error-unknown = فشل الاتصال. جرّب «أعِد الاتصال».

## الإعدادات

sadim-vpn-pane-title = VPN
    .title = VPN
sadim-vpn-pane-header =
    .heading = VPN
    .description = استخدم ملف WireGuard أو خادومك الوسيط لكل التبويبات أو للنوافذ الخاصة أو لحاوية أو لنافذة واحدة. لا يتضمّن { -brand-short-name } خدمة VPN، ولا يرسل شيئًا عن اتصالاتك إلى { -vendor-short-name }.
sadim-vpn-connections-group =
    .label = الاتصالات
    .description = لا يُستخدم الاتصال إلا حيث تختاره قاعدة أدناه أو زر VPN في شريط الأدوات.
sadim-vpn-add-wireguard-button =
    .label = أضف ملف WireGuard
sadim-vpn-add-proxy-button =
    .label = أضف خادومًا وسيطًا
sadim-vpn-connections-empty =
    .label = لا اتصالات بعد
sadim-vpn-connection-item =
    .label = { $name }
    .description =
        { $kind ->
            [wireguard] WireGuard، الخادوم { $server }
            [socks5] خادوم وسيط SOCKS5، ‏{ $server }
            [http] خادوم وسيط HTTP، ‏{ $server }
           *[https] خادوم وسيط HTTPS، ‏{ $server }
        }
sadim-vpn-edit-button =
    .title = حرّر
    .aria-label = حرّر { $name }
sadim-vpn-remove-button =
    .title = أزِل
    .aria-label = أزِل { $name }
sadim-vpn-remove-title = أتريد إزالة { $name }؟
sadim-vpn-remove-message = سيُحذف ملفه أو كلمة سرّه المحفوظة، وستتوقّف التبويبات التي تستخدمه عن استخدام VPN.
sadim-vpn-remove-ok = أزِل
sadim-vpn-remove-cancel = ألغِ

sadim-vpn-rules-group =
    .label = أين يُستخدم
    .description = يأتي اختيار النافذة من شريط الأدوات أولًا، ثم اختيار الحاوية، ثم النوافذ الخاصة، ثم كل التبويبات.
sadim-vpn-rule-profile =
    .label = كل التبويبات
sadim-vpn-rule-private =
    .label = النوافذ الخاصة
sadim-vpn-rule-container-pick =
    .label = الحاوية
sadim-vpn-rule-container =
    .label = الاتصال لهذه الحاوية
sadim-vpn-rule-inherit =
    .label = مثل كل التبويبات
sadim-vpn-rule-off =
    .label = معطّل

sadim-vpn-protection-group =
    .label = الحماية
sadim-vpn-kill-switch =
    .label = إذا انقطع الاتصال، تتوقّف الصفحات التي تستخدمه عن التحميل حتى يعود، ولا تُحمَّل عبر شبكتك أنت بدلًا منه أبدًا.
sadim-vpn-exit-check =
    .label = اعرض بلد المخرج بعد الاتصال
    .description = يحمّل صفحة التتبّع من Cloudflare عبر الاتصال ليقرأ بلد المخرج. اتصالات WireGuard تحمّلها في كل الأحوال للتأكّد من أن النفق يعمل.

## نافذة الاتصال

sadim-vpn-dialog-add-wireguard =
    .title = أضف اتصال WireGuard
sadim-vpn-dialog-add-proxy =
    .title = أضف خادومًا وسيطًا
sadim-vpn-dialog-edit =
    .title = حرّر الاتصال
sadim-vpn-dialog-buttons =
    .buttonlabelaccept = احفظ
    .buttonaccesskeyaccept = ح
sadim-vpn-dialog-name =
    .label = الاسم
sadim-vpn-dialog-file-label = ملف WireGuard
sadim-vpn-dialog-file-button =
    .label = اختر ملفًا…
sadim-vpn-dialog-file-picker-title = اختر ملف WireGuard
sadim-vpn-dialog-file-filter = ملفات WireGuard
sadim-vpn-dialog-file-none = لم تختر ملفًا. يعطيك مزوّد VPN أو خادومك ملفًا بامتداد ‎.conf.
sadim-vpn-dialog-file-kept = يبقى الملف المحفوظ حتى تختار غيره.
sadim-vpn-dialog-file-summary = الخادوم { $server }. العنوان { $address }. خادوم DNS ‏{ $dns }.
sadim-vpn-dialog-kind =
    .label = النوع
sadim-vpn-dialog-kind-socks5 =
    .label = SOCKS5
sadim-vpn-dialog-kind-http =
    .label = HTTP
sadim-vpn-dialog-kind-https =
    .label = HTTPS
sadim-vpn-dialog-host =
    .label = الخادوم
    .placeholder = proxy.example.com
sadim-vpn-dialog-port =
    .label = المنفذ
sadim-vpn-dialog-username =
    .label = اسم المستخدم (اختياري)
sadim-vpn-dialog-password =
    .label = كلمة السر (اختيارية)
sadim-vpn-dialog-password-kept =
    .label = كلمة السر (اختيارية)
    .placeholder = محفوظة. اكتب لاستبدالها.
sadim-vpn-dialog-http-note = يستطيع خادوم HTTP الوسيط قراءة الصفحات التي لا تستخدم HTTPS. أما خادوم HTTPS الوسيط فيعمّي الطريق إليه.

## مشكلات ملف WireGuard: sadim-vpn-wg-error-<code>

sadim-vpn-wg-error-unreadable = لا يمكن قراءة هذا الملف كملف WireGuard.
sadim-vpn-wg-error-no-interface = لا يحتوي الملف على قسم [Interface].
sadim-vpn-wg-error-two-interfaces = يحتوي الملف على أكثر من قسم [Interface].
sadim-vpn-wg-error-private-key = المفتاح PrivateKey مفقود أو ليس مفتاح WireGuard.
sadim-vpn-wg-error-address = العنوان Address مفقود أو ليس عنوان IP مع بادئة، مثل 10.0.0.2/32.
sadim-vpn-wg-error-no-dns = لا يحدّد الملف خادوم DNS، ومن دونه يُبحث عن أسماء المواقع خارج النفق، لذا لا يستخدمه { -brand-short-name }. أضف سطرًا مثل DNS = 10.0.0.1 تحت [Interface].
sadim-vpn-wg-error-mtu = يجب أن تكون قيمة MTU عددًا من 576 إلى 9000.
sadim-vpn-wg-error-no-peer = لا يحتوي الملف على قسم [Peer].
sadim-vpn-wg-error-public-key = المفتاح PublicKey لأحد النظراء مفقود أو ليس مفتاح WireGuard.
sadim-vpn-wg-error-preshared-key = المفتاح PresharedKey لأحد النظراء ليس مفتاح WireGuard.
sadim-vpn-wg-error-endpoint = قيمة Endpoint لأحد النظراء مفقودة أو ليست خادومًا ومنفذًا.
sadim-vpn-wg-error-allowed-ips = في AllowedIPs لأحد النظراء مُدخل ليس عنوان IP مع بادئة.
sadim-vpn-wg-error-keepalive = يجب أن تكون قيمة PersistentKeepalive عددًا من 0 إلى 65535.
sadim-vpn-wg-warning-partial-routes = يمرّر هذا الملف بعض العناوين فقط عبر النفق. أثناء استخدامه لا تُحمَّل المواقع الواقعة خارجها.

## مشكلات الخادوم الوسيط أو الاسم: sadim-vpn-proxy-error-<code>

sadim-vpn-proxy-error-name = اكتب اسمًا.
sadim-vpn-proxy-error-kind = اختر نوعًا.
sadim-vpn-proxy-error-host = اكتب اسم الخادوم أو عنوان IP.
sadim-vpn-proxy-error-port = اكتب منفذًا من 1 إلى 65535.
sadim-vpn-proxy-error-username = اكتب اسم المستخدم لكلمة السر هذه.
sadim-vpn-proxy-error-credentials = يمكن أن يصل طول كلٍّ من اسم المستخدم وكلمة السر إلى 255 حرفًا.
sadim-vpn-proxy-error-http-credentials = اختر HTTPS أو SOCKS5 للخادوم الوسيط الذي يتطلّب اسم مستخدم وكلمة سر.
sadim-vpn-save-error = تعذّر حفظ الاتصال. ربما خزنة المفاتيح في نظامك مقفلة.
