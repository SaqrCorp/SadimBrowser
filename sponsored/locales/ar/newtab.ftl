
## Sadim: the sponsored shortcut (sponsored/, internal monetization notes).
## scripts/apply.sh appends this file to browser/newtab/newtab.ftl.

sadim-sponsored-menu-why = لماذا أرى هذا الإعلان؟
sadim-sponsored-menu-hide = أخفِ إعلانات هذا المعلن
sadim-sponsored-menu-fewer = اعرض إعلانات أقل من هذا النوع
sadim-sponsored-menu-off = أوقف الاختصارات الإعلانية

sadim-sponsored-why-title = لماذا أرى هذا الإعلان؟
# $scope (String) - what the ad was matched on: both, country, language or none
# $country (String) - the reader's country, for example Saudi Arabia
# $language (String) - the browser's language, for example Arabic
sadim-sponsored-why-match =
    { $scope ->
        [both] اختار { -brand-short-name } هذا الإعلان على جهازك لأنه موجّه إلى بلدك ({ $country }) وبلغتك ({ $language }).
        [country] اختار { -brand-short-name } هذا الإعلان على جهازك لأنه موجّه إلى بلدك ({ $country }).
        [language] اختار { -brand-short-name } هذا الإعلان على جهازك لأنه بلغتك ({ $language }).
       *[none] اختار { -brand-short-name } هذا الإعلان على جهازك، وهو يظهر في كل البلدان وبكل اللغات.
    }
sadim-sponsored-why-regional = هذا إعلان إقليمي، ويظهر لك فقط لأنك فعّلت الاختصارات الإعلانية الإقليمية في الإعدادات.
sadim-sponsored-why-private = تُنزّل كل نسخ { -brand-short-name } قائمة الإعلانات نفسها. لا يُستخدم سجلّك ولا عمليات بحثك ولا الصفحات التي تزورها، ولا يصل إلى المعلن أي شيء عنك. وإذا فتحت الإعلان، يرى موقعه زيارتك كأي زيارة أخرى.
sadim-sponsored-why-control = يمكنك إخفاء إعلانات هذا المعلن، أو عرض إعلانات أقل من هذا النوع، أو إيقاف الاختصارات الإعلانية من الإعدادات في قسم الصفحة الرئيسية.
sadim-sponsored-why-test = هذا إعلان تجريبي لاختبار { -brand-short-name }، ولم يدفع أحد مقابله.

sadim-sponsored-settings =
    .label = الاختصارات الإعلانية
    .description = إعلان واحد على الأكثر بين اختصاراتك، يُختار على جهازك حسب البلد واللغة، ويساعد في تمويل { -brand-short-name }.
