
## Sadim: the sponsored shortcut (sponsored/, internal monetization notes).
## scripts/apply.sh appends this file to browser/newtab/newtab.ftl.

sadim-sponsored-menu-why = Why am I seeing this ad?
sadim-sponsored-menu-hide = Hide this sponsor
sadim-sponsored-menu-fewer = Show fewer ads like this
sadim-sponsored-menu-off = Turn off sponsored shortcuts

sadim-sponsored-why-title = Why am I seeing this ad?
# $scope (String) - what the ad was matched on: both, country, language or none
# $country (String) - the reader's country, for example Saudi Arabia
# $language (String) - the browser's language, for example Arabic
sadim-sponsored-why-match =
    { $scope ->
        [both] { -brand-short-name } picked this ad on your device because it is for your country ({ $country }) and your language ({ $language }).
        [country] { -brand-short-name } picked this ad on your device because it is for your country ({ $country }).
        [language] { -brand-short-name } picked this ad on your device because it is in your language ({ $language }).
       *[none] { -brand-short-name } picked this ad on your device. It is shown in every country and language.
    }
sadim-sponsored-why-regional = It is a regional ad, shown only because you turned on regional sponsored shortcuts in Settings.
sadim-sponsored-why-private = Every copy of { -brand-short-name } downloads the same list of ads. Your history, your searches and the pages you visit are not used, and nothing about you is sent to the advertiser. If you open the ad, its site sees your visit like any other visit.
sadim-sponsored-why-control = You can hide this sponsor, see fewer ads like this, or turn sponsored shortcuts off in Settings, under Home.
sadim-sponsored-why-test = This is a test ad for checking { -brand-short-name }. Nobody paid for it.

sadim-sponsored-settings =
    .label = Sponsored shortcuts
    .description = At most one ad among your shortcuts, picked on this device by country and language. It helps pay for { -brand-short-name }.
