# Working on Sadim Browser

Sadim is Firefox ESR (`upstream.txt`) with Sadim's own files and a small set of patches. Nothing here is a copy of
Firefox's tree: `scripts/apply.sh` copies Sadim's files into a Firefox checkout and applies `patches/` in name order.
Read `docs/ARCHITECTURE.md` before changing how that works.

## Where things live

| What | Where |
| --- | --- |
| Design rules, words, the checklist for a screen | `docs/DESIGN.md`; each round of the redesign in `docs/design/REDESIGN.md`; colour values in `docs/design/IDENTITY.md` |
| Tokens (colours, type, buttons, menus) | `theme/toolkit/themes/shared/sadim/tokens.css` |
| The browser's frame | `theme/browser/themes/shared/sadim/browser.css` |
| Notification bars, prompts, the find bar, dialogs, Page Info, the Library, picture-in-picture | `theme/toolkit/themes/shared/sadim/surfaces.css`, `dialog.css` |
| Firefox's pages and the new tab | `theme/toolkit/themes/shared/sadim/content.css` |
| Icons (Saqr Icons at a pinned commit) | `scripts/sync-icons.mjs` writes them under `theme/`; never edit the SVGs by hand |
| Strings | `l10n/en-US/` and `l10n/ar/`, overlays merged by message id (`scripts/apply-l10n.py`) |
| Changes to Firefox's source | `patches/`, each with its reason in `patches/README.md` |
| Preferences | `settings/prefs.js` |

## Rules

- Sadim's colours come from its mark: violet `#6c4f98` and steel `#3a5a7a`. Never a Saqr Tech colour (gold, Saqr ink).
- Wasl's shapes (owner, 2026-12-12): surfaces told apart by tone, not lines; pill buttons, the primary in ink; radii 8,
  12, 24 and 28 px; no gradients, glows or coloured side stripes. Guard colour rules with
  `@media not ((forced-colors) or (prefers-contrast))` and `:root:not([lwtheme])`, as `tokens.css` does.
- Logical properties only (`margin-inline-start`, never `margin-left`).
- Icons are Saqr Icons only. No emoji or pictograph character as an icon (`tests/identity/test_emoji.py`).
- English and Arabic are equal. Write Arabic natively, not as a translation; a tab is «تبويب». Wrapped Arabic text is
  never tighter than 1.6.
- Text contrast 4.5:1, control edges and focus lines 3:1, in light and dark.
- No em or en dashes in anything written. No hype words.
- Prefer a preference, then a policy, then a built-in add-on, and a patch last (`patches/README.md`).

## Checks

```sh
python3 -m unittest discover -s tests/identity -v
python3 -m unittest discover -s tests/security -v
python3 scripts/check-patches.py
scripts/check-names.sh
python3 scripts/check-prefs.py
scripts/rebase.sh "$(cat upstream.txt)"   # applies everything to a Firefox checkout and reports
```

Checks that need a built browser (selenium and geckodriver, `tests/bench/requirements.txt`) say so at the top, for
example `tests/identity/arabic_layout.py --binary /path/to/sadim`.

Record changes people can see in `CHANGELOG.md`.
