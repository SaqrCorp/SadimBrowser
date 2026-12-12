# This Source Code Form is subject to the terms of the Mozilla Public
# License, v. 2.0. If a copy of the MPL was not distributed with this
# file, You can obtain one at http://mozilla.org/MPL/2.0/.

## Settings, Languages: the Regional group (international/ in SadimBrowser).
## Every switch in it is off by default, for everyone.

sadim-intl-regional-header =
    .label = Regional
    .description = Features for one region, calendar or script. Each stays off until you turn it on.

# Variables:
#   $today (String) - today's date in the Hijri calendar, for example "20 Jumada II 1448 AH"
sadim-intl-regional-hijri =
    .label = Hijri dates
    .description = Show dates in history, downloads and page details in the Hijri calendar (Umm al-Qura). Today is { $today }.

sadim-intl-regional-digits =
    .label = Arabic-Indic digits (١٢٣)
    .description = Show digits after Arabic text on web pages as ١٢٣. With the Arabic interface, dates and numbers use them too after a restart.

sadim-intl-regional-franco-arabic =
    .label = Franco-Arabic in the address bar
    .description = When you type Arabic in Latin letters, such as 3arabi, { -brand-short-name } offers a search in Arabic script. The text is converted on this device.

sadim-intl-regional-prayer-times =
    .label = Prayer times on the new tab

sadim-intl-regional-ramadan =
    .label = Ramadan mode

sadim-intl-regional-news =
    .label = Arabic news on the new tab

sadim-intl-regional-sponsored =
    .label = Regional sponsored shortcuts
    .description = Sponsored shortcuts from advertisers in your region on the new tab.

sadim-intl-regional-new-tab =
    .label = Customize the new tab
    .description = Prayer times, Ramadan and Arabic news are cards on the new tab.

## Address bar: the Franco-Arabic row.

# Variables:
#   $query (String) - the typed text converted to Arabic script
sadim-arabizi-search = Search in Arabic: { $query }

## A bar on the first window when the system language is not built in and
## Mozilla publishes a language pack for it.

# Variables:
#   $language (String) - the system language, named in that language, for example "français"
sadim-intl-language-offer = { -brand-short-name } can show its menus and settings in { $language }. The language pack comes from Mozilla's add-ons site.
# Variables:
#   $language (String) - the system language, named in that language
sadim-intl-language-offer-accept = Use { $language }
sadim-intl-language-offer-decline = Not now
# Variables:
#   $language (String) - the system language, named in that language
sadim-intl-language-offer-restart = Restart { -brand-short-name } to finish switching to { $language }.
sadim-intl-language-offer-restart-button = Restart
# Variables:
#   $language (String) - the system language, named in that language
sadim-intl-language-offer-failed = The { $language } language pack could not be downloaded. Try again in Settings, Languages.
