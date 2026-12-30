# @bamboo-math/input-svelte

## 0.2.0

### Minor Changes

- ded97de: Every styling name now starts with `bamboo` instead of `math`. The input's element is `data-bamboo="input"` (was `data-math-input`): drawing rules match `[data-bamboo]`, and only the text field's look matches `[data-bamboo="input"]`. `data-math-font` is `data-bamboo-font`, semantic styles are `data-bamboo-<name>`, custom properties are `--bamboo-*` (the `--math-input-*` ones lose `input`, as `--bamboo-caret-color`), and classes are `bamboo-*`, as `.bamboo-mark` and `.bamboo-help`. To update a stylesheet, replace `math` with `bamboo` in these names, and `[data-math-input]` with `[data-bamboo]`. Saved user preferences keep their `math-input:` keys.
- 89c5210: You can choose the formats an input copies and pastes with the new `clipboard` option, a map from MIME type to format. The default is plain text as `text/plain` and LaTeX as `application/x-latex`, as before. `clipboard: { "text/plain": latex() }` copies LaTeX as the plain text. Beads are always copied as well, so math moves between inputs without loss.

  A plugin can say how its beads are written and read in each format with `formatPieces`, a list of pieces made with `defineLatexPiece`, `definePlainTextPiece` and the like. A plugin's beads now paste back from plain text and LaTeX, where before they were only written. If a clipboard format can't write one of an input's bead types, the input logs a warning to the console that says which piece to add.

- 6ae85ba: Every input can now be edited as drawn math, plain text, LaTeX, Nemeth braille or UEB braille. The user switches with Alt+Shift+F (Option+Shift+F on a Mac) or on the help screen, and the choice is remembered for the site. To offer only drawn math, as before, give an input `modes: [richMode("math")]`. A bead type of your own needs a writer for each format to be shown in it, and a console warning lists the ones it's missing. This adds 11 KB gzipped.

  An input's author chooses its modes: `modes: [...defaultModes, richMode("physics", { label: "Physics", plugins: [circuits()] })]`. They share the contents, and each can add plugins whose shortcuts work only in it. The mode is a new user preference, `editingMode`, so `preferenceOptions.editingMode.store` lets the page read and change it.

  `Preferences` has a new entry, `editingMode`, so code that lists every preference must handle it. A key handler's `help` can name the `preference` it changes, and then isn't listed where only one value is allowed.

- f0fcb59: Matching brackets grow to fit what's between them, as in `(½)`, `|½|` and `sin(½)`, in inputs and static math. They're the text font's own brackets, stretched, or a math font's. They're still typed one at a time, and grow once both are there, even around something unfinished. A grown pair is drawn in a `.bamboo-brackets` element, so a strand's beads aren't always its element's direct children: a stylesheet that relied on `>` there needs a descendant selector.
- 3b03980: A format can have more than one spelling. `respell` in `defineFormat` gives text the spelling the format writes, and a text mode does that as the user types, so typed Braille ASCII shows as Unicode braille. `otherSpelling` is one users can copy the text in: a text mode whose format has it has the key Alt+Shift+O, "Copy as Braille ASCII" in Nemeth. A key handler of your own can do it with `tx.copyOtherSpelling()`.
- 5246d65: Pasting plain text reads it as math: `(x+1)/2` pastes as a fraction, `x^2` with a superscript, `sqrt(x)` as a root and `pi` as π, where it used to paste as separate characters. `1/2x` is ½ times x. Text that doesn't read as math still pastes as characters. The new package `@bamboo-math/plain-text` does the reading, with `plainText().read(text)`, and writes beads as plain text with `plainText().write(strand)`.

  Plain text can be extended: `definePlainTextPiece` makes a piece that reads and writes a bead type of your own, with any word it reads, such as `bar`.

- 7348d0f: An editing mode can be the text of any format, such as LaTeX: `modes: [richMode("math"), textMode("latex", { label: "LaTeX", format: latex() })]`. The user edits the text in a real text field, and the contents follow as beads. The drawn math shows below it, for anyone who reads the math and not the text, with what's selected in the text highlighted in gray. The mode's name shows in small type at the top of the input. Themes can set the highlight with `--bamboo-preview-range-color` and `--bamboo-preview-range-outline`. Text that can't be read is kept in `unread` beads, and `input.issues` says what's wrong. Switching never changes the contents, switching back restores the exact text, and one undo history covers every mode.

  A key handler works in text modes only if it's defined with `inTextModes: true`. Undo, help, the review commands and the key for the next mode are.

  Themes can restyle the field (`[data-bamboo-text]`), the mode's name (`[data-bamboo-mode-name]`) and the preview (`[data-bamboo-preview]`).

### Patch Changes

- 08953e3: Inputs can be disabled, like a `<textarea disabled>`: `createInput(el, { disabled: true })` or `input.disabled = true`, and the `disabled` prop in React and Svelte. A disabled input can't be focused, leaves the tab order, ignores the pointer and keyboard, and is dimmed by the default stylesheet; code can still change it. The element gets `data-disabled`, and overlays see `disabled` in their view, with `readOnly` true too, so `matrixResizing` and `scrubbableDecimals` hide.
- 2198ef2: Without a math font, sums and integrals have signs of the input's own instead of the text font's, so their limits sit well in any font. Both are drawn in one stroke, about as thick as the text's. A sum's limits are clear of its sign (`--bamboo-sum-gap`), a root's index stands above the hook of its sign, and rises past the bar only when it's too tall to fit, and a fraction's bar is a little closer to its numerator and denominator.

  A root's sign now meets its bar exactly, with or without a math font. In Firefox, a math font's sign no longer lies over what's under a tall root. If you generate your own stylesheet with `math-font`, generate it again to get this.

- 08bfd17: `/` takes a better numerator. It no longer takes a `∑`, `∫` or `lim` before it, it takes `[0,1]`, `{1,2}` and `|a+b|` whole, and it stops at an open `[`, `{` or `|` and at `∈`, `∪` and other operators. Your own operators and brackets work too, from the grammar piece that reads them. A bead type for a sign that applies to what's after it, such as `∏`, should say so with `defineBead`'s new `role: "operator"`. A `numeratorRule` is now given where the numerator starts by default as its third argument, so it can change one case and keep the rest.
- 5f827db: Inputs can be read-only, like a `<textarea readonly>`: `createInput(el, { readOnly: true })` or `input.readOnly = true`, the `readOnly` prop in React and `readonly` in Svelte. The user can still focus, select and copy, but can't change the contents; code still can, through `value`, `state`, `act` and `hold`. Its caret shows but doesn't blink, as in a read-only field in Chrome. Its help screen lists only the commands that work there. The element gets `data-readonly` for styling, and overlays see `readOnly` in their view, so `matrixResizing` and `scrubbableDecimals` hide on a read-only input.
- b1f9be3: Add static math, for math that's only shown: `renderStatic(strand)` draws it as an input draws it, as an HTML string, with no DOM, so it renders on the server and needs no JavaScript on the page. `<MathStatic value={strand} />` does the same in React and Svelte. It takes an input's `plugins`, `grammar`, `overrides`, `structsContext` and `font`, uses the same stylesheets, takes the size and color of the text around it, reads to screen readers as an input does, and copies as plain text.
- Updated dependencies [ded97de]
- Updated dependencies [64ca0ea]
- Updated dependencies [89c5210]
- Updated dependencies [fbcff32]
- Updated dependencies [33429e8]
- Updated dependencies [08953e3]
- Updated dependencies [de41f64]
- Updated dependencies [6ae85ba]
- Updated dependencies [2c665e5]
- Updated dependencies [f46225e]
- Updated dependencies [f0fcb59]
- Updated dependencies [5d45891]
- Updated dependencies [eba84df]
- Updated dependencies [39ae2d1]
- Updated dependencies [0bf53f2]
- Updated dependencies [2198ef2]
- Updated dependencies [08bfd17]
- Updated dependencies [3b03980]
- Updated dependencies [fc0a7f6]
- Updated dependencies [9a17e80]
- Updated dependencies [5246d65]
- Updated dependencies [5246d65]
- Updated dependencies [4da1d7d]
- Updated dependencies [5f827db]
- Updated dependencies [a0b114f]
- Updated dependencies [5f5e742]
- Updated dependencies [52d6da1]
- Updated dependencies [b1f9be3]
- Updated dependencies [7348d0f]
- Updated dependencies [6e97002]
  - @bamboo-math/input@0.2.0
  - @bamboo-math/strands@0.2.0

## 0.1.0

### Minor Changes

- First release, for testing. Expect breaking changes in every release.

### Patch Changes

- Updated dependencies
  - @bamboo-math/input@0.1.0
  - @bamboo-math/strands@0.1.0
