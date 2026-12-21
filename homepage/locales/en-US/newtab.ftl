
## Sadim: the home page's blocks and customise panel (homepage/, internal home-page notes).
## scripts/apply.sh appends this file to browser/newtab/newtab.ftl.

# The name beside the mark at the start of the new tab's sheet
sadim-home-name = { -brand-short-name }
sadim-home-customise = Customize new tab
# The interface language, picked on the page (dev2.5 row خ1)
# Which of Sadim's three drawings, when the Sadim background is picked (row ج7)
sadim-home-picture = Picture
sadim-home-picture-turn = A different one each day
sadim-home-picture-1 = Windows
sadim-home-picture-2 = Orbits
sadim-home-picture-3 = Network
sadim-home-language = Language
sadim-home-language-en = English
sadim-home-language-ar = العربية
sadim-home-language-note = The new language shows the next time Sadim starts.
sadim-home-cards-label = Your cards
# The search box on the new tab (owner, 2026-12-20: "a real search box on the new tab")
sadim-home-search-placeholder = Search with { $engine }
sadim-home-search-placeholder-brand = Search with { -brand-short-name }
sadim-home-search-label = Search the web
sadim-home-search-go = Search
sadim-home-today-title = Today
# The bar's slot labels (shape 1): the block's name above its one line
sadim-home-slot-ramadan = Ramadan
sadim-home-slot-prayer = Prayer
sadim-home-slot-shield = SShield
sadim-home-slot-resume = Where you left off
# $author (String) - the photographer or artist, as Wikimedia Commons names them
sadim-home-credit-by = by { $author }
sadim-home-credit-separator = {", "}
sadim-home-credit-unknown = an unnamed author
sadim-home-credit-source = Wikimedia Commons
# $time (String) - a time of day, for example 5:42 PM
sadim-home-iftar = Iftar { $time }
sadim-home-suhoor = Suhoor ends { $time }
sadim-home-ramadan-city = Choose a city for iftar and suhoor times
sadim-home-shield-title = SShield
sadim-home-shield-blocked = ads and trackers blocked this week
sadim-home-shield-blocked-total = ads and trackers blocked in total
sadim-home-shield-harmful = Dangerous pages stopped: { $figure }
sadim-home-shield-open = SShield settings
sadim-home-resume-title = Where you left off
sadim-home-resume-later = Read later
sadim-home-weather-title = Weather
sadim-home-weather-clear = Clear
sadim-home-weather-partly = Partly cloudy
sadim-home-weather-cloudy = Cloudy
sadim-home-weather-fog = Fog
sadim-home-weather-rain = Rain
sadim-home-weather-snow = Snow
sadim-home-weather-thunder = Thunderstorms
# $temp (String) - the temperature, for example 17°C; $condition (String) - the sky, for example Partly cloudy; $place (String) - a city
sadim-home-weather-line = { $temp } { $condition }, { $place }
sadim-home-weather-line-noplace = { $temp } { $condition }
sadim-home-choose-city = Choose a city
sadim-home-prayer-title = Prayer times
sadim-home-prayer-fajr = Fajr
sadim-home-prayer-sunrise = Sunrise
sadim-home-prayer-dhuhr = Dhuhr
sadim-home-prayer-asr = Asr
sadim-home-prayer-maghrib = Maghrib
sadim-home-prayer-isha = Isha
# $degrees (String) - a bearing from true north
sadim-home-qibla = Qibla { $degrees }° from north
sadim-home-news-title = Headlines from Nour
# One short line under the title while the headlines are off: what Sadim sends Nour
sadim-home-news-offer = Today’s news in your language.
sadim-home-news-show = Show headlines
sadim-home-news-hide = Hide this card
# The card with nothing in it (owner, 2026-12-21): one line, and a retry that asks Nour again now. Never a spinner and
# never an empty card.
sadim-home-news-empty = Nothing to show right now.
sadim-home-news-retry = Try again
sadim-home-city-label = City
sadim-home-city-placeholder = Search for a city
sadim-home-city-results = Cities
# $city (String) - the chosen city
sadim-home-city-current = { $city }
sadim-home-city-clear = Remove
sadim-home-city-none = No city chosen. Weather is for where you connect from, as Nour sees it.
sadim-home-city-source = City list from GeoNames, kept in Sadim; searching sends nothing.
sadim-home-panel-title = Customize new tab
sadim-home-panel-close = Close
sadim-home-layout = Layout
sadim-home-layout-focused = Search only
sadim-home-layout-focused-description = Search on a plain page
sadim-home-layout-inspirational = Picture
sadim-home-layout-inspirational-description = The picture of the day, search, the clock, the weather and SShield
sadim-home-layout-informational = More
sadim-home-layout-informational-description = Adds news
sadim-home-layout-custom = Custom: your own mix of the switches below.
sadim-home-background = Background
sadim-home-background-daily = Picture of the day
sadim-home-background-daily-description = From Wikimedia Commons, fetched once a day
sadim-home-background-plain = Plain
sadim-home-background-sadim = Sadim
sadim-home-blocks = On this page
sadim-home-mark = Sadim mark
sadim-home-shortcuts = Shortcuts
sadim-home-shortcuts-rows = Rows of shortcuts
sadim-home-sponsored = Sponsored shortcut
sadim-home-clock = Clock and date
sadim-home-shield = SShield
sadim-home-shield-description = What SShield blocked, counted on this device only
sadim-home-shield-period = Count
sadim-home-shield-period-week = This week
sadim-home-shield-period-all = All time
sadim-home-weather = Weather
sadim-home-weather-description = The new tab asks Nour for the weather. Nour sees your connection’s address, as any site does, and keeps nothing. Never in private windows.
sadim-home-units = Temperature
sadim-home-units-c = Celsius
sadim-home-units-f = Fahrenheit
sadim-home-resume = Where you left off
sadim-home-resume-description = Pages saved for Read later, tabs you closed and pages you visited in the last 7 days, read on this device only
sadim-home-news = News
sadim-home-news-description = Today’s stories from Nour, in the interface language
sadim-home-regional = Regional
sadim-home-hijri = Hijri date
sadim-home-prayer = Prayer times and qibla
sadim-home-prayer-description = Worked out on this device for the city you choose
sadim-home-method = Calculation method
sadim-home-method-auto = The city’s official method
sadim-home-method-UmmAlQura = Umm al-Qura, Makkah
sadim-home-method-Egyptian = Egyptian General Authority of Survey
sadim-home-method-MuslimWorldLeague = Muslim World League
sadim-home-method-NorthAmerica = ISNA, North America
sadim-home-method-Karachi = University of Islamic Sciences, Karachi
sadim-home-method-Dubai = Dubai (UAE)
sadim-home-method-Qatar = Qatar
sadim-home-method-Kuwait = Kuwait
sadim-home-method-MoonsightingCommittee = Moonsighting Committee
sadim-home-method-Singapore = Singapore, Malaysia, Indonesia
sadim-home-method-Turkey = Diyanet, Türkiye
sadim-home-method-Tehran = University of Tehran
sadim-home-madhab = Asr time
sadim-home-madhab-shafi = Standard (Shafi, Maliki, Hanbali)
sadim-home-madhab-hanafi = Hanafi
sadim-home-ramadan = Ramadan times
sadim-home-ramadan-description = Iftar and suhoor beside the clock during Ramadan
sadim-home-digits = Arabic-Indic digits
sadim-home-digits-description = ١٢٣ in place of 123 on this page
sadim-home-more-settings = More new tab settings

## Settings, Home: the same switches as the customise panel.

home-prefs-sadim-background =
    .label = Background
home-prefs-sadim-background-daily =
    .label = Picture of the day
home-prefs-sadim-background-plain =
    .label = Plain
home-prefs-sadim-background-sadim =
    .label = Sadim
home-prefs-sadim-clock =
    .label = Clock and date
home-prefs-sadim-shield =
    .label = SShield
    .description = What SShield blocked, counted on this device only
home-prefs-sadim-shield-period =
    .label = SShield count
home-prefs-sadim-shield-period-week =
    .label = This week
home-prefs-sadim-shield-period-all =
    .label = All time
home-prefs-sadim-weather =
    .label = Weather
    .description = The new tab asks Nour for the weather. Nour sees your connection’s address, as any site does, and keeps nothing.
home-prefs-sadim-news =
    .label = News from Nour
home-prefs-sadim-hijri =
    .label = Hijri date
home-prefs-sadim-prayer =
    .label = Prayer times and qibla
    .description = Worked out on this device for a city you choose on the new tab
home-prefs-sadim-ramadan =
    .label = Ramadan times
home-prefs-sadim-digits =
    .label = Arabic-Indic digits on the new tab
