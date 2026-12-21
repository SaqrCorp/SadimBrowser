# The owner's three backgrounds are the browser's, not the site's

He sent three SVGs on 2026-12-20 23:21: a stack of window outlines, orbit rings round a lit core, and a network of
window cards. They arrived as `sadim-bg-1-windows-<hash>.svg`, `sadim-bg-2-orbits-<hash>.svg` and
`sadim-bg-3-network-<hash>.svg`, 1920x1080 each, dark grounds with the accent as fixed hex.

## What they are

They are the browser's new-tab backgrounds, and ل5 is about the browser, in his own words: «لو سديم معرفش يجيب صورة
للخلفية… هعملها وهبعتها خدها وتبقي هي ال default» and «هتخليه svg و dynamic مع ال theme». A default background, an SVG,
following the theme, is a new-tab setting. The site has no default background to set.

They are also already in the browser tree and in use there: the new-tab page is showing drawing 1
(`sadim-bg-1-windows.svg`) as its background, and the day rotation picks between the three drawings.

What the three files contain, checked in the files themselves: three SVGs, one file per drawing, 1920x1080, each on a
dark ground - radial gradients from #1E1832 to #0B0C10 in drawing 1, #241B3A to #0C0D12 in drawing 2, #1D1730 to
#0C0D11 in drawing 3 - with the accent #7C6BF0 as fixed hex, no currentColor, no prefers-color-scheme and no
light-dark() anywhere in any of them. So there are no light and dark variants: there are three drawings, one file
each, and they are dark.

How the light scheme gets a drawing is an open question, put to the agent that works in that tree. This doc records it
as open rather than answering it: nothing here says a light variant exists, and nothing says it does not.

## What this leaves in the site lane

The three drawn scenes in the home page's moves band (`site/scenes/sshield.svg`, `tabs.svg`, `tor.svg`) are not his
drawings and are not backgrounds: they are mine, and under his rule that his three stay drawings and every other
graphic becomes a real photograph, they are three of the graphics that become photographs. That happens in the
recapture pass, off one build from head, with the rest of the figures.
