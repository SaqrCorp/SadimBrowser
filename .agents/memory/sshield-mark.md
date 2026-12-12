# SShield's mark in Sadim

Decision: owner, 2026-12-12 (PR #39, "make it use the branding of sshield").

- The address bar's SShield button and the site panel's SShield heading show SShield's own gold mark,
  `components/sadimshield/content/sshield-icon.svg`, a byte for byte copy of SaqrCorp/SShield-Extended
  `brand/sshield-icon.svg` at `5ece7f2`. Its hash is checked in `tests/identity/test_identity.py`.
- It is an exception to "no Saqr Tech colour, Sadim's colours only" (`no-saqr-colours`), like the Wasl mark: another
  Saqr Tech product keeps its own look. The gold `#E5B943` lives only in that file; the identity test fails if it
  appears anywhere else.
- Never redraw, recolour, strike or grey it: SShield's `TRADEMARK.md` says the logo files are used as they are. So the
  Off state is the word "Off" beside the unchanged mark.
- The gold is 1.31 to 1.85:1 on Sadim's light surfaces, under 3:1. In light it sits on an ink disc (`--sadim-text`,
  9.85:1). Do not remove the disc without another way to reach 3:1.
- To update the mark: copy the file again from a newer SShield commit, then change the hash, `docs/ICON-LICENSES.md`
  and this note together.
