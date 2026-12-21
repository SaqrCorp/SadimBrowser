# Arc and Brave: the techniques Sadim takes, and where each one landed

**A record, not instructions.** Written 2026-12-21 against Sadim at `dff7d02`, brave-core
`741ace1248709a88b9424c4afad3f57f3fae4434` (read that day) and Firefox ESR 140's `TopSitesFeed.sys.mjs` (the file the
pinned ESR 153.9.0 still ships at `browser/extensions/newtab/lib/TopSitesFeed.sys.mjs`, which `patches/0047` patches).
It answers row ص2: the owner's words, 2026-12-21, 8:54 and 9:13, "روح شوف arc ونزلها اذا امكن… وراجع السورس كود بتاعه
اعجنه واستفيد منه" and "هنعمل زيهم بالظبط متخترعش حاجة من دماغ ابوك" and "متقلدش شكلهم انت هتمشي بنفس الاستايل بتاعنا…
استخدم تركات بتاعتهم و ال patterns". Their techniques and their patterns, in our style, with nothing invented where
they already solved it.

## What could be read, and what could not

- **Brave: read.** brave-core is open, so every claim below carries a file and a line at the commit above.
- **Arc: not read as source.** Arc is closed and ships for macOS and Windows only; this work ran on Linux, where Arc
  does not install. The attempt to pull its archive on 2026-12-21 (the "capture Arc before it closes" task) took 429s
  from the archive host and stopped at 1,103 of 1,955 files, so there is no local copy to read. What Arc does below is
  therefore taken from its shipped behaviour and its own export format, both recorded in
  `docs/research/browser-ui-2026-12.md` and `docs/research/2026-12-20-source-audit.md`, and marked as such. A check on
  a Mac or a Windows machine is the only way to go further, and it is named at the end.
- **Firefox: read**, because most of what Brave and Arc do in a browser is a change to a mechanism Firefox already
  has, and the mechanism is what decides whether a pattern can be adopted at all.

## The patterns, and the decision for each

| Pattern | Their source | What Sadim does | Decision |
| --- | --- | --- | --- |
| Default shortcuts come from a list keyed by the user's region, with a fallback list for every region without an entry, and the user's own sites take the slots as they browse | brave-core `ios/brave-ios/Sources/Brave/Frontend/Browser/TopSites/Favorites/FavoritesPreloadedData.swift:29` (the fallback: YouTube, Wikipedia, Facebook, Brave's own "What's new") and `:48` (`top_sites_by_region.json`, `region_id` per entry) | `features/SadimDefaultSites.mjs`: the same four sites with Sadim's update log in place of Brave's "What's new" tile, the Wikipedia tile on the country's own edition, and `SadimRegion` writes both prefs on the default branch at each start | **Adopted** (row ص5). The per-country lists are the owner's to fill; one entry gives a country its own list |
| Most-visited sites outrank defaults, and a default that duplicates a visited site is dropped, so defaults fade out on their own | Firefox `TopSitesFeed.sys.mjs:1457` ("Remove any duplicates from frecent and default sites"), `dedupedUnpinned = [...dedupedFrecent, ...dedupedDefaults]` | The same, by using `default.sites` rather than pinned tiles: a pin would be ours in the person's list for good, a default is replaced by their own site | **Adopted** (row ص5). It is why the list is a default and not a pin |
| The number of shortcut tiles follows the grid: 15 on a 4×4 grid with one slot for the plus button | brave-core `components/history/core/browser/brave_top_sites_constants_unittest.cc:16` (`kTopSitesNumber` 15 on Android, 12 elsewhere) | Firefox's own `topSitesRows` switch (1 to 4 rows, `homepage/lib/SadimHomeRules.mjs`) | **Not adopted**: no Android build to fit, and our rows already follow the person's choice |
| Copy the page's address on a key, and say so in a line under the address bar | Arc, from its shipped behaviour (`docs/research/browser-ui-2026-12.md`, section 6) | `features/SadimQuickActions.sys.mjs`, Alt+Shift+L, with the confirmation line in `theme/browser/themes/shared/sadim/notifications.css` | **Already shipped**, 2026-12-20. Firefox 161 added the command with no key assigned; Arc's key is what its users miss |
| Close the tabs nobody opened for a week, when asked | Chrome's declutter and Safari's weekly close, against Arc's timer-driven archive (`docs/research/browser-ui-2026-12.md`, section 4) | `features/SadimQuickActions.sys.mjs`: one batch, shown only when there are such tabs, and the person picks it | **Already shipped**, 2026-12-20 |
| Archive tabs on a timer without being asked | Arc | Nothing | **Rejected.** It is the complaint Arc's own users make most; `docs/DESIGN.md`, "Motion" and section 4 of the browser-UI note |

## What this leaves

Two patterns are ours to take and are not taken yet. Both need the owner's word on content rather than engineering:

1. **The per-country lists.** The structure is in `features/SadimDefaultSites.mjs` and one entry gives a country its
   own sites; which local sites each country should see is his call, and inventing 25 editorial lists would be exactly
   what he told us not to do.
2. **Arc's Spaces rules (Air Traffic Control)**: a site opened from anywhere lands in the space the person assigned to
   it. Sadim has the spaces (`tabs/`, on containers) and the assignment is the missing piece; it changes what happens
   to a click, so it is a row of its own and not a line in this one.

## The one check this note cannot make

Arc's own behaviour, as opposed to what its users and reviewers report: install Arc on macOS or Windows, export its
data, and walk the sidebar, the command bar and the archive timer against section 6 of
`docs/research/browser-ui-2026-12.md`. Nothing in Sadim depends on it today, because every pattern above is either
already shipped or comes from Brave's source.
