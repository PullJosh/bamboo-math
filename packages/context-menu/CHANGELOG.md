# @bamboo-math/context-menu

## 0.2.0

### Minor Changes

- 33429e8: A new package: `@bamboo-math/context-menu` gives an input an accessible right-click menu with undo and redo, the clipboard, the editing modes and help. Add `contextMenu()` to the input's plugins and import `@bamboo-math/context-menu/context-menu.css`. Its `groups` option adds, changes or removes items, an item needs only a label and the keys it stands for, and any CSS of yours overrides its look. `openContextMenu(input, { beside: button })` opens it from a button.

  Plugins can now have a `mount(input)` function, for listening to the input's element or adding to it, and inputs have what such a plugin or a toolbar needs: `input.press(keyPress)`, `input.copy()`, `input.cut()`, `input.paste()`, `input.caretBox` and `input.focus({ quiet: true })`. An input keeps showing its caret and selection while something in it, such as a plugin's menu, has focus, and has `data-bamboo-focused` on its element for your own CSS: use it in place of `:focus-within`.

### Patch Changes

- Updated dependencies [ded97de]
- Updated dependencies [64ca0ea]
- Updated dependencies [89c5210]
- Updated dependencies [fbcff32]
- Updated dependencies [33429e8]
- Updated dependencies [08953e3]
- Updated dependencies [de41f64]
- Updated dependencies [6ae85ba]
- Updated dependencies [f46225e]
- Updated dependencies [f0fcb59]
- Updated dependencies [eba84df]
- Updated dependencies [39ae2d1]
- Updated dependencies [0bf53f2]
- Updated dependencies [2198ef2]
- Updated dependencies [08bfd17]
- Updated dependencies [3b03980]
- Updated dependencies [fc0a7f6]
- Updated dependencies [9a17e80]
- Updated dependencies [5246d65]
- Updated dependencies [4da1d7d]
- Updated dependencies [5f827db]
- Updated dependencies [a0b114f]
- Updated dependencies [5f5e742]
- Updated dependencies [52d6da1]
- Updated dependencies [b1f9be3]
- Updated dependencies [7348d0f]
  - @bamboo-math/input@0.2.0
