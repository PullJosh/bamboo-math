---
"@bamboo-math/context-menu": minor
"@bamboo-math/input": patch
---

A new package: `@bamboo-math/context-menu` gives an input an accessible right-click menu with undo and redo, the clipboard, the editing modes and help. Add `contextMenu()` to the input's plugins and import `@bamboo-math/context-menu/context-menu.css`. Its `groups` option adds, changes or removes items, an item needs only a label and the keys it stands for, and any CSS of yours overrides its look. `openContextMenu(input, { beside: button })` opens it from a button.

Plugins can now have a `mount(input)` function, for listening to the input's element or adding to it, and inputs have what such a plugin or a toolbar needs: `input.press(keyPress)`, `input.copy()`, `input.cut()`, `input.paste()`, `input.caretBox` and `input.focus({ quiet: true })`. An input keeps showing its caret and selection while something in it, such as a plugin's menu, has focus, and has `data-bamboo-focused` on its element for your own CSS: use it in place of `:focus-within`.
