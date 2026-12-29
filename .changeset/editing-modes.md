---
"@bamboo-math/input": minor
"@bamboo-math/input-react": minor
"@bamboo-math/input-svelte": minor
---

An input can have several editing modes: `modes: [richMode("math"), richMode("physics", { label: "Physics", plugins: [circuits()] })]`. They share the contents, and each can add plugins whose shortcuts work only in it. Alt+Shift+F (Option+Shift+F on a Mac) goes to the next one, and the help screen offers them all. The mode is a new user preference, `editingMode`, so `preferenceOptions.editingMode.store` lets the page read and change it.

`Preferences` has a new entry, `editingMode`, so code that lists every preference must handle it. A key handler's `help` can name the `preference` it changes, and then isn't listed where only one value is allowed.
