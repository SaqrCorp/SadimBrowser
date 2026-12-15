# Research: desktop browsers on 15 December 2026, and what Sadim builds next

Written 2026-12-15. It looks at the browsers people compare Sadim with: their current versions, what they charge
for, what their users praise and complain about, and the gaps they leave. It ends with Sadim's ranked list: what
this round built, what comes next, and what would need money. Every claim about Sadim names the file or pull request
that ships it; anything not built is labelled planned.

## 1. How this was done

- Two research passes on 2026-12-15 read vendors' release notes, help and pricing pages, store listings, and users'
  own words on Reddit, vendor forums and Mozilla Connect. A complaint counts here when several people make it.
- Several versions, dates and prices were read from search results rather than from the page itself. Treat each row
  as a lead: open the vendor's page before quoting a number in public.
- Sadim's side was read in this repository and in Firefox ESR 153.9.0's source.
- What counts as a fit: it costs $0 to build and run, needs no licence or terms Sadim cannot meet, and breaks none
  of the owner's rules (no AI nobody asked for, no crypto, nothing sponsored or pre-ticked by default, regional
  features off by default) or the owner's earlier "no for now" picks (full-text history search, page watch, a focus
  timer).

## 2. The browsers

| Browser | Version, date | Free, and what costs money | Praised | Complained about |
| --- | --- | --- | --- | --- |
| Chrome | 159, 8 Dec 2026 | Free | Speed, sync, extensions | Memory use; Manifest V2 add-ons removed from the Chrome Web Store on 31 Aug 2026, so uBlock Origin's full version is gone |
| Edge | 159.0.4402.55, 10 Dec 2026 | Free | Vertical tabs, sleeping tabs | Copilot prompts; Edge Drop (send files to your phone) removed in Edge 152 |
| Brave | 1.101.63, 9 Dec 2026 | Free. VPN $9.99 a month, Leo Premium $14.99 a month, Search Premium $3 a month; Brave Origin $59.99 (free on Linux) | Built-in blocking | Wallet, Rewards, VPN and AI buttons people did not ask for |
| Opera | 142.0.6098.32, 10 Dec 2026 | Free, with a free browser VPN. VPN Pro $39.99 a year | The free VPN | The Aria AI everywhere; questions about its owner, Kunlun |
| Vivaldi | 8.3, 9 Dec 2026 | Free | Everything can be changed | Too many settings; no Arabic interface (Vivaldi forum topic 116474) |
| Arc | Closes on 22 Dec 2026 | Free | The sidebar, spaces, the command bar | It is closing; its users are looking for a new home |
| Dia | 1.61.0 Mac, 1.10.0 Windows, 10 Dec 2026 | Free. Dia Pro $20 a month | Arc's team, AI in every tab | AI at the centre; a paid plan for the features people want |
| Comet (Perplexity) | Not checked | Free. Plus $5 a month, Max $200 a month | An assistant that acts on pages | No Linux; prompt injection from page text ([Brave's write-up](https://brave.com/blog/comet-prompt-injection/)) |
| ChatGPT Atlas | Retired 9 Aug 2026 | | | |
| Firefox | 162.0.1, 15 Dec 2026; ESR 153.9.0, 8 Dec 2026 | Free, with a free browser VPN | An AI kill switch (Firefox 148); offline translations; QR codes for a page (Firefox 153) | Startup hangs in 162; the Nova redesign cannot be turned off in 162; 3,706 strings untranslated in Arabic (Pontoon); Pocket closed on 8 Jul 2025 and the desktop has no reading list since (Mozilla Connect requests); Send Tab needs a Mozilla account |
| Zen | 1.26b | Free | Arc's layout on Firefox | Tabs lost on update; Arabic text bugs |
| LibreWolf | 162 | Free | Privacy settings out of the box | No automatic updates on Windows |
| Floorp | 12.21.5 | Free | Many layout options | New features paused |
| Waterfox | 6.7.10 | Free | A long-lived Firefox fork | Questions about its finances |
| Mullvad Browser, Tor Browser | 16.0.4 | Free. Mullvad VPN €5 a month | Fingerprinting resistance | CAPTCHAs everywhere |
| DuckDuckGo | Not checked | Free. Plus $9.99 a month, Pro $19.99 a month | Simple, private by default | Few extensions; no Linux |
| Safari | 27.3, 14 Dec 2026 | Free, Apple devices only | Battery life, Reading List | Apple only |

## 3. What the market leaves open

- **A reading list on the desktop.** Pocket is gone and Firefox has nothing in its place; Safari's Reading List is
  Apple only. People ask for one on Mozilla Connect.
- **Data and memory.** Chrome's memory use is the most repeated complaint; people on metered connections have no
  switch in Firefox's settings for using less data.
- **Arabic that works.** Firefox's Arabic is incomplete (3,706 untranslated strings), Vivaldi has no Arabic
  interface, and Zen users report Arabic text bugs.
- **Linux.** Comet and DuckDuckGo have none.
- **Updates that do not break things.** Firefox 162's startup hangs and forced redesign, Zen's lost tabs, LibreWolf's
  manual updates on Windows.
- **AI only when asked.** The loudest complaints about Edge, Opera, Brave and Dia are AI and add-on buttons people did
  not ask for.
- **Arc's users,** whose browser closes on 22 Dec 2026.

## 4. What Sadim already has

Not to be built again: SShield (content blocking), a Tor window, bring-your-own VPN, memory and energy savers, two tab
layouts, spaces, import from Arc, split view, the actions list (F2 or ">"), copy a clean link (Alt+Shift+L), close
tabs unused for a week, Retype in Arabic and English, Hijri dates, Arabic digits, the Arabic dictionary
(`patches/0135`), the Arabic reader view, the Wasl panel, Saqr ID, Nour search, rejecting cookie banners, HTTPS-only,
Global Privacy Control, seven themes, and from Firefox 153 itself a page's QR code (Share, Generate QR Code) and
offline translation.

## 5. The ranked list

### Built in this round

1. **Read later, saved on the device** (pull request #86). Save a page from its context menu or the actions list;
   its article is kept in the profile and opens in reader view, with or without a connection. The list is a "Read
   later" bookmarks folder, so it needs no account and moves with a bookmark backup. Answers Pocket's closing.
2. **Use less data** (pull request #88). One switch in Settings, Performance: no autoplay and no video download
   before play, animated pictures play once, no prefetching or connections opened ahead of a click. On a test page,
   8,920,391 bytes became 113,841 (`docs/PERFORMANCE.md`, section 5). Off by default; the owner had a low-data mode
   down as "later" on 2026-12-11.

### Next, planned

3. **Peek.** Open a link over the current page and close it again without losing your place, as Zen's Glance and
   Arc's peek do. Firefox 153 has a link preview card (`#context-previewlink`) whose key points come from a local AI
   model; Peek would show the page itself, with no AI. Planned, not built.

### Later, planned

- **Focus mode:** hide everything but the page (Orion has one). Not the focus timer the owner said no to.
- **SShield weekly summary:** what was blocked this week, on the device. Waits until the SShield and new tab work now
  under review merges.
- **Network receipt:** a list of every connection Sadim itself made today. An idea on the owner's list.

### Needs money

- **Sync** through Saqr ID: a server to hold encrypted data.
- **A Saqr-run VPN:** servers and bandwidth. Sadim already lets people bring their own.
- **Send to your phone,** as Edge Drop did: a relay server, and Sadim has no mobile app.

### Not doing

Unasked AI, crypto wallets or rewards, anything sponsored or pre-ticked by default, and the owner's "no for now"
picks: full-text history search, page watch and a focus timer.

## 6. Sources

Vendor release notes, help and pricing pages for each browser named above, as of 15 Dec 2026; Mozilla Connect and
Pontoon (Firefox's Arabic); the Vivaldi forum, topic 116474; Brave's write-up on Comet, linked above; Reddit and vendor
forum threads for praise and complaints. The owner's earlier picks are in the internal roadmap of 2026-12-11.
