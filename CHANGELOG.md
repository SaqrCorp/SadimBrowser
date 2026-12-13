# Changelog

Changes to Sadim Browser that people using it can see. The newest release is at the top.

## Unreleased

### Form controls and DevTools

- Checkboxes, radio buttons, buttons, text fields, selects, range sliders, progress bars and meters that a page has
  not styled are drawn in Sadim's colours and shapes, in light and dark: violet when on, a steel focus ring, round
  buttons and 8 px corners on fields. Sizes stay Firefox's, so no page moves. A page's own styles and its
  `accent-color` still win, and high contrast and forced colours keep the system's colours.
- The chosen row of a list box or tree without focus is Sadim's light violet tint, where Firefox draws grey, or black
  in dark mode.
- Page scrollbars take Sadim's colours, with the thumb at 3:1 or more on its track. A page's `scrollbar-color` still
  wins.
- The date and time picker uses Sadim's surfaces, violet for the chosen day, a light tint for today, muted text for weekends where Firefox uses red, and a round
  Clear button. In Arabic, its weekday names no longer run into each other.
- DevTools uses Sadim's surfaces and violet for what is chosen, a steel focus ring, 12 px text (Firefox: 11 px), and
  Sadim's pill buttons in its notification bar, in both its light and dark themes. Its tabs open in the order Inspector,
  Console, Network, Debugger.
- Clearer DevTools text in English and Arabic: the Network panel's empty list, the Flexbox prompt in the Layout panel
  and the console's multi-line editor notice. In Arabic, the Layout panel's "Overlay Grid", the Network panel's
  Initiator column and the Debugger's "Pause on debugger statement" are no longer in English.
- In Arabic, menus and dialogs no longer underline one letter of a word for its access key; the key still works.
