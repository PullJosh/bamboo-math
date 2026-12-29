---
"@bamboo-math/input": minor
"@bamboo-math/input-react": minor
"@bamboo-math/input-svelte": minor
---

Every input can now be edited as drawn math, plain text, LaTeX, Nemeth braille or UEB braille. The user switches with Alt+Shift+F (Option+Shift+F on a Mac) or on the help screen, and the choice is remembered for the site. To offer only drawn math, as before, give an input `modes: [richMode("math")]`. A bead type of your own needs a writer for each format to be shown in it, and a console warning lists the ones it's missing. This adds 11 KB gzipped.

An input's author chooses its modes: `modes: [...defaultModes, richMode("physics", { label: "Physics", plugins: [circuits()] })]`. They share the contents, and each can add plugins whose shortcuts work only in it. The mode is a new user preference, `editingMode`, so `preferenceOptions.editingMode.store` lets the page read and change it.

`Preferences` has a new entry, `editingMode`, so code that lists every preference must handle it. A key handler's `help` can name the `preference` it changes, and then isn't listed where only one value is allowed.
