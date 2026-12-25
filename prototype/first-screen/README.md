# Prototype: three first screens (throwaway)

**Question:** what should the home page's first screen look like?

**Verdict:** the composition shipped as the `A · Cinema` variant — the window cut by the fold, headline at 124 px on the gutter. `B · Editorial` (cream, two columns) and `C · Window` (a drawn browser chrome around the page) were rejected; C contradicts the owner's no-decoration rule, B throws away the night ground the brand sits on.

**How it was made:** `generate.py` reads a built site (`node site/build.mjs /tmp/proto`) and writes three copies of `/en/index.html` with an override stylesheet and a floating switcher, then serves the build directory. The three HTML files here are those copies, kept as the primary source. They are not part of the site.

**Spec:** #224.
