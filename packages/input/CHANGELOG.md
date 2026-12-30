# @bamboo-math/input

## 0.2.0

### Minor Changes

- ded97de: Every styling name now starts with `bamboo` instead of `math`. The input's element is `data-bamboo="input"` (was `data-math-input`): drawing rules match `[data-bamboo]`, and only the text field's look matches `[data-bamboo="input"]`. `data-math-font` is `data-bamboo-font`, semantic styles are `data-bamboo-<name>`, custom properties are `--bamboo-*` (the `--math-input-*` ones lose `input`, as `--bamboo-caret-color`), and classes are `bamboo-*`, as `.bamboo-mark` and `.bamboo-help`. To update a stylesheet, replace `math` with `bamboo` in these names, and `[data-math-input]` with `[data-bamboo]`. Saved user preferences keep their `math-input:` keys.
- 64ca0ea: Parses say which brackets go together, in `pairs`, even around something that doesn't parse, as in `(1+)`. Make your own brackets with strands' new `definePairParselet`, such as `⌊x⌋`, and inputs grow them and match them at the caret like the built-in ones. For anything more unusual, a parselet can call the reader's new `givePair` and `skipTo`. The `bracketDepth` and `caretMatches` plugins use the pairs too, so brackets around unfinished math are marked, and `bracketDepth` now counts those of `|x|`, `sin(x)` and `[0,1)`.
- 89c5210: You can choose the formats an input copies and pastes with the new `clipboard` option, a map from MIME type to format. The default is plain text as `text/plain` and LaTeX as `application/x-latex`, as before. `clipboard: { "text/plain": latex() }` copies LaTeX as the plain text. Beads are always copied as well, so math moves between inputs without loss.

  A plugin can say how its beads are written and read in each format with `formatPieces`, a list of pieces made with `defineLatexPiece`, `definePlainTextPiece` and the like. A plugin's beads now paste back from plain text and LaTeX, where before they were only written. If a clipboard format can't write one of an input's bead types, the input logs a warning to the console that says which piece to add.

- 6ae85ba: Every input can now be edited as drawn math, plain text, LaTeX, Nemeth braille or UEB braille. The user switches with Alt+Shift+F (Option+Shift+F on a Mac) or on the help screen, and the choice is remembered for the site. To offer only drawn math, as before, give an input `modes: [richMode("math")]`. A bead type of your own needs a writer for each format to be shown in it, and a console warning lists the ones it's missing. This adds 11 KB gzipped.

  An input's author chooses its modes: `modes: [...defaultModes, richMode("physics", { label: "Physics", plugins: [circuits()] })]`. They share the contents, and each can add plugins whose shortcuts work only in it. The mode is a new user preference, `editingMode`, so `preferenceOptions.editingMode.store` lets the page read and change it.

  `Preferences` has a new entry, `editingMode`, so code that lists every preference must handle it. A key handler's `help` can name the `preference` it changes, and then isn't listed where only one value is allowed.

- f46225e: Bead types no longer say how they're written as text. `serialize` is gone from `defineBeadType`, `defineBead` and overrides, and `serializeLatex`, `serializePlainText` and `BeadSerializers` are gone from `@bamboo-math/strands`. Format pieces take their place, and can also read the bead back.

  Before:

  ```ts
  const overline = defineBead({
    name: "overline",
    layout: row(slot("body")),
    serialize: {
      plainText: (_, write) => ({
        text: `bar(${write({ slot: "body" }).text})`,
        closed: true,
      }),
      latex: (_, write) => `\\overline{${write({ slot: "body" })}}`,
    },
    // ...
  });
  const overlines = definePlugin("overlines", () => ({ beads: [overline] }));

  serializeLatex(strand, beadTypes);
  ```

  After:

  ```ts
  const overline = defineBead({
    name: "overline",
    layout: row(slot("body")),
    // ...
  });
  const overlineLatex = defineLatexPiece("overline", () => ({
    writers: { overline: (_, write) => ["\\overline{", write("body"), "}"] },
  }));
  const overlinePlainText = definePlainTextPiece("overline", () => ({
    writers: {
      overline: (_, write) => ({
        text: `bar(${write("body").text})`,
        closed: true,
      }),
    },
  }));
  const overlines = definePlugin("overlines", () => ({
    beads: [overline],
    formatPieces: [overlineLatex(), overlinePlainText()],
  }));

  latex([defaultLatex(), overlineLatex()]).write(strand).result;
  ```

  An input without a piece for a bead type still works: the bead is copied as its contents, and a warning says what's missing.

- f0fcb59: Matching brackets grow to fit what's between them, as in `(½)`, `|½|` and `sin(½)`, in inputs and static math. They're the text font's own brackets, stretched, or a math font's. They're still typed one at a time, and grow once both are there, even around something unfinished. A grown pair is drawn in a `.bamboo-brackets` element, so a strand's beads aren't always its element's direct children: a stylesheet that relied on `>` there needs a descendant selector.
- 3b03980: A format can have more than one spelling. `respell` in `defineFormat` gives text the spelling the format writes, and a text mode does that as the user types, so typed Braille ASCII shows as Unicode braille. `otherSpelling` is one users can copy the text in: a text mode whose format has it has the key Alt+Shift+O, "Copy as Braille ASCII" in Nemeth. A key handler of your own can do it with `tx.copyOtherSpelling()`.
- 9a17e80: Piecewise functions are read: a brace before a list of cases parses as a `Piecewise`, a new kind of node built with `piecewise([[value, condition], …], otherwise)`. The `otherwise` is optional. Where several cases hold, the first one counts. Code that handles every kind of node needs a case for `piecewise`. The new grammar piece is `piecewiseGrammar`, and `validate` reports a `piecewise` with no cases.

  The last case can be "otherwise": `\text{otherwise}`, `\text{else}` or `\text{elsewhere}` in a LaTeX `cases`, and `otherwise` or `else` in plain text. The `piecewise` bead has a new optional slot for its value, which the input draws and reads aloud. In LaTeX, a comma that ends a case's value is no longer part of it.

  `compute` evaluates piecewise functions: `evaluateExact`, `evaluateFloat` and `compileFloat` give the value of the first case that holds, and none where no case does. A condition with an undefined side, as `1/x > 0` has at `0`, doesn't hold. `holds` can now tell a comparison with infinity, as in `x < ∞`.

  `differentiate`, `findLimit`, `integrate` between bounds, `domain`, `specialPoints`, `compileCurve` and `compileKeyPoints` work on piecewise functions too, by finding where one case gives way to another. So `|x|` written as cases has no derivative at `0`, and the curve of a step is in two pieces, with a dot and a hole at the jump. Where those places can't be solved for, as for `√x > 1`, limits and integrals are `unknown`. An integral without bounds gives no antiderivative.

- 5246d65: Pasting plain text reads it as math: `(x+1)/2` pastes as a fraction, `x^2` with a superscript, `sqrt(x)` as a root and `pi` as π, where it used to paste as separate characters. `1/2x` is ½ times x. Text that doesn't read as math still pastes as characters. The new package `@bamboo-math/plain-text` does the reading, with `plainText().read(text)`, and writes beads as plain text with `plainText().write(strand)`.

  Plain text can be extended: `definePlainTextPiece` makes a piece that reads and writes a bead type of your own, with any word it reads, such as `bar`.

- 4da1d7d: Products over an index are read, as sums are: `∏_{k=1}^n k` parses as a `Product`, a new kind of node built with `product`. Type `prod` in an input, `\prod` in LaTeX, or `prod` or `∏` in plain text. Code that handles every kind of node needs a case for `product`. The new grammar piece is `productsGrammar` and the new input plugin is `products`; an input with its own list of plugins or stylesheets needs `products.css` too.

  `compute` evaluates sums and products over an index: `evaluateExact`, `evaluateFloat` and `compileFloat` work them out term by term when their bounds are whole numbers with up to 10,000 terms between them. `restrictions`, `findLimit`, `integrate` and derivatives in an expression being evaluated read the terms of one with up to 100.

  A geometric sum to infinity has its exact value: `∑_{n=0}^∞ 1/2ⁿ` is 2, and `∑_{n=0}^∞ xⁿ` has one where −1 < x < 1, which `restrictions` and `domain` give. One whose ratio is too big is reported as `diverges`, a new kind of `EvaluationProblem`, so code that handles every kind needs a case for it. Other sums to infinity have no value yet.

  `differentiate` takes the derivative of a sum over an index term by term.

- 5f5e742: A format can read text that has problems and still give beads, for an editor of the text itself: `latex().read("\\frac{x+\\foo}{2}", { recover: true })`. What's around a problem keeps its structure, something missing becomes an empty slot, and text that can't be read becomes an `unread` bead, a new built-in bead type that every input draws and reads aloud. The problems are still reported in `issues`. Reading without `recover`, and pasting, work as before.

  `defineFormat` needs a new function, `unread(text)`, which writes an unread bead's text back. A parselet can tell that its format is recovering from `reader.context.recovering`.

  The color of unread text in an input is `--bamboo-unread-color`.

- 52d6da1: Sums in sigma notation are read: `∑_{n=1}^5 n²` parses as a `Summation`, a new kind of node built with `summation`, where a sum bead used to be `unsupported`. The summand ends before a `+` or `−`, so `∑ n² + n` is `(∑ n²) + n`. The index is bound, so inputs match and color it below the sign and in the summand. Code that handles every kind of node needs a case for `summation`. The new grammar piece is `sumsGrammar`; leave it out with `defaultGrammar({ sums: false })`.

  The variable of a sum or an integral is now a symbol inside it, whatever its letter means outside. In `∑_{i=1}^n i²`, `i` is the index, not the imaginary unit, and `∫ e de` is the integral of the symbol `e`, where the integrand used to be Euler's number.

  `writeStrand` also brackets a limit with a factor after it, as in `(lim x)·y`, which used to read back as the limit of the product.

- 7348d0f: An editing mode can be the text of any format, such as LaTeX: `modes: [richMode("math"), textMode("latex", { label: "LaTeX", format: latex() })]`. The user edits the text in a real text field, and the contents follow as beads. The drawn math shows below it, for anyone who reads the math and not the text, with what's selected in the text highlighted in gray. The mode's name shows in small type at the top of the input. Themes can set the highlight with `--bamboo-preview-range-color` and `--bamboo-preview-range-outline`. Text that can't be read is kept in `unread` beads, and `input.issues` says what's wrong. Switching never changes the contents, switching back restores the exact text, and one undo history covers every mode.

  A key handler works in text modes only if it's defined with `inTextModes: true`. Undo, help, the review commands and the key for the next mode are.

  Themes can restyle the field (`[data-bamboo-text]`), the mode's name (`[data-bamboo-mode-name]`) and the preview (`[data-bamboo-preview]`).

### Patch Changes

- fbcff32: Math fonts' square brackets around short contents are as narrow as the font draws them, where some fonts, such as Latin Modern, left a gap inside. Regenerate your own fonts' stylesheets with `math-font` to get this, and for paired brackets around a line of text to be the font's text.
- 33429e8: A new package: `@bamboo-math/context-menu` gives an input an accessible right-click menu with undo and redo, the clipboard, the editing modes and help. Add `contextMenu()` to the input's plugins and import `@bamboo-math/context-menu/context-menu.css`. Its `groups` option adds, changes or removes items, an item needs only a label and the keys it stands for, and any CSS of yours overrides its look. `openContextMenu(input, { beside: button })` opens it from a button.

  Plugins can now have a `mount(input)` function, for listening to the input's element or adding to it, and inputs have what such a plugin or a toolbar needs: `input.press(keyPress)`, `input.copy()`, `input.cut()`, `input.paste()`, `input.caretBox` and `input.focus({ quiet: true })`. An input keeps showing its caret and selection while something in it, such as a plugin's menu, has focus, and has `data-bamboo-focused` on its element for your own CSS: use it in place of `:focus-within`.

- 08953e3: Inputs can be disabled, like a `<textarea disabled>`: `createInput(el, { disabled: true })` or `input.disabled = true`, and the `disabled` prop in React and Svelte. A disabled input can't be focused, leaves the tab order, ignores the pointer and keyboard, and is dimmed by the default stylesheet; code can still change it. The element gets `data-disabled`, and overlays see `disabled` in their view, with `readOnly` true too, so `matrixResizing` and `scrubbableDecimals` hide.
- de41f64: `scrubbableDecimals` lets each number in a fraction of integers such as ½ be dragged, and each part of a mixed number such as 3½, whose fraction used to be lost when it was dragged. The parse of an integer over 0 now gives the beads of both integers.
- eba84df: Math fonts draw italic letters with their own italics instead of slanting their upright ones, so the `f` in `f(x)` has its curly descender. Euler Math has no separate italics and stays slanted, as does every font in browsers without `text-transform: math-auto`, such as Safari. Regenerate your own fonts' stylesheets with `math-font` to get this.
- 39ae2d1: Mixed numbers can be turned off in the grammar: with `defaultGrammar({ numbers: { mixedNumbers: false } })`, 3½ is 3 times ½. Inputs with that grammar read it aloud as a number and a fraction, without "and", and `writeStrand` writes a mixed number as an improper fraction, 7/2.
- 0bf53f2: A letter in a name's subscript, such as the `x` in `v_max`, is no longer colored as the parameter `x`, or marked as a match when the caret is at another `x`. Names with different subscripts, such as `v_1` and `v_2`, no longer match each other at the caret either. For a name the structs context lists in `indexed`, the subscript is still an index: a variable in it counts, and `a_1` matches `a_2`.
- 2198ef2: Without a math font, sums and integrals have signs of the input's own instead of the text font's, so their limits sit well in any font. Both are drawn in one stroke, about as thick as the text's. A sum's limits are clear of its sign (`--bamboo-sum-gap`), a root's index stands above the hook of its sign, and rises past the bar only when it's too tall to fit, and a fraction's bar is a little closer to its numerator and denominator.

  A root's sign now meets its bar exactly, with or without a math font. In Firefox, a math font's sign no longer lies over what's under a tall root. If you generate your own stylesheet with `math-font`, generate it again to get this.

- 08bfd17: `/` takes a better numerator. It no longer takes a `∑`, `∫` or `lim` before it, it takes `[0,1]`, `{1,2}` and `|a+b|` whole, and it stops at an open `[`, `{` or `|` and at `∈`, `∪` and other operators. Your own operators and brackets work too, from the grammar piece that reads them. A bead type for a sign that applies to what's after it, such as `∏`, should say so with `defineBead`'s new `role: "operator"`. A `numeratorRule` is now given where the numerator starts by default as its third argument, so it can change one case and keep the rest.
- fc0a7f6: Pasting `x²` or `x₁` makes a real superscript or subscript, as `x^2` and `x_1` do. Likewise `½` pastes as a fraction, `√(x+1)` and `∛x` as roots, `∑` and `∫` as sums and integrals with their limits, `f″` with two primes, and italic letters such as `𝑥` as plain ones. They used to paste as plain characters.
- 5f827db: Inputs can be read-only, like a `<textarea readonly>`: `createInput(el, { readOnly: true })` or `input.readOnly = true`, the `readOnly` prop in React and `readonly` in Svelte. The user can still focus, select and copy, but can't change the contents; code still can, through `value`, `state`, `act` and `hold`. Its caret shows but doesn't blink, as in a read-only field in Chrome. Its help screen lists only the commands that work there. The element gets `data-readonly` for styling, and overlays see `readOnly` in their view, so `matrixResizing` and `scrubbableDecimals` hide on a read-only input.
- a0b114f: `readStrand(strand, options)` reads a strand aloud as an input made with the same plugins, grammar and structs context reads its contents, with no input and no DOM. Use it to give math shown some other way an `aria-label` that screen reader users hear as they would in an input.
- b1f9be3: Add static math, for math that's only shown: `renderStatic(strand)` draws it as an input draws it, as an HTML string, with no DOM, so it renders on the server and needs no JavaScript on the page. `<MathStatic value={strand} />` does the same in React and Svelte. It takes an input's `plugins`, `grammar`, `overrides`, `structsContext` and `font`, uses the same stylesheets, takes the size and color of the text around it, reads to screen readers as an input does, and copies as plain text.
- Updated dependencies [64ca0ea]
- Updated dependencies [de41f64]
- Updated dependencies [2c665e5]
- Updated dependencies [f46225e]
- Updated dependencies [5d45891]
- Updated dependencies [1c0c6b3]
- Updated dependencies [39ae2d1]
- Updated dependencies [3b03980]
- Updated dependencies [3b03980]
- Updated dependencies [fc0a7f6]
- Updated dependencies [9a17e80]
- Updated dependencies [5246d65]
- Updated dependencies [5246d65]
- Updated dependencies [4da1d7d]
- Updated dependencies [5f5e742]
- Updated dependencies [52d6da1]
- Updated dependencies [d1be2fa]
- Updated dependencies [c54f941]
- Updated dependencies [6e97002]
  - @bamboo-math/parse@0.2.0
  - @bamboo-math/strands@0.2.0
  - @bamboo-math/latex@0.2.0
  - @bamboo-math/nemeth@0.2.0
  - @bamboo-math/plain-text@0.2.0
  - @bamboo-math/structs@0.2.0
  - @bamboo-math/ueb@0.2.0

## 0.1.0

### Minor Changes

- First release, for testing. Expect breaking changes in every release.

### Patch Changes

- Updated dependencies
  - @bamboo-math/parse@0.1.0
  - @bamboo-math/parse-latex@0.1.0
  - @bamboo-math/strands@0.1.0
  - @bamboo-math/structs@0.1.0
