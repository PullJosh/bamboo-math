# Bamboo inventory

Everything in Bamboo, as of commit 9693085 (2026-12-22): concepts, functionality, and the details that are easy to forget or were never surfaced. It was written by an agent as study material for the human-written overview docs. It isn't docs copy.

**How far to trust it.** Agents read the packages' non-test source in full. The apps' code was mostly read, and their styles were largely skipped. Items marked ✓ were run against the built packages while this was written. Everything else comes from reading the code. File names are relative to the section's package `src/` unless a fuller path is given.

**Contents**

1. [The big picture](#1-the-big-picture)
2. [Strands](#2-strands)
3. [The parser core](#3-the-parser-core)
4. [Grammars: strands ↔ structs](#4-grammars-strands--structs)
5. [Structs](#5-structs)
6. [LaTeX and plain text](#6-latex-and-plain-text)
7. [The input: plugins and configuration](#7-the-input-plugins-and-configuration)
8. [The input: editing](#8-the-input-editing)
9. [The input: drawing](#9-the-input-drawing)
10. [The input: mouse, overlays and drags](#10-the-input-mouse-overlays-and-drags)
11. [The input: accessibility](#11-the-input-accessibility)
12. [Static math, React and Svelte](#12-static-math-react-and-svelte)
13. [Math fonts](#13-math-fonts)
14. [Compute](#14-compute)
15. [Docs site, example apps and playground](#15-docs-site-example-apps-and-playground)
16. [Tooling and packaging](#16-tooling-and-packaging)
17. [Where the current overview docs and the code disagree](#17-where-the-current-overview-docs-and-the-code-disagree)
18. [Likely bugs and gaps found along the way](#18-likely-bugs-and-gaps-found-along-the-way)

---

## 1. The big picture

### Concepts

- **Two representations.** A strand is what was typed; a struct is what it means. Everything else converts between them, draws one, or computes with the other.
- **Text always goes through strands.** LaTeX and plain text parse to beads, never straight to structs. So what math means is decided in one place (root ADR 0001).
- **The four conversions into and out of math:**

  | From → to       | Function                             | Works on unfinished math?              |
  | --------------- | ------------------------------------ | -------------------------------------- |
  | text → strand   | `latex().read`, `plainText().read`   | partly: returns fragments              |
  | strand → text   | `latex().write`, `plainText().write` | yes: writes the beads as typed         |
  | strand → struct | `parseStructs`                       | partly: returns issues and fragments   |
  | struct → strand | `writeStrand`                        | partly: leaves out what it can't write |

- **Two kinds of writing.** A format writes beads as text and never looks at meaning. `writeStrand` writes a struct as beads, the reverse of parsing. To get LaTeX from a computed result, you do both: `writeStrand`, then `latex().write`.
- **Everything is plain data.** Beads, structs, selections, undo history, bead drawings, speech and key presses are all JSON-like values. That leaves room for collaborative editing (CRDTs) and ports to other languages, and lets most tests run without a browser.
- **No back doors.** Built-ins use the same extension API a third party gets. The "copy test" checks it: could you paste a built-in's source into your app and make it work? A test greps the built-in plugins' imports to enforce it (root ADR 0004, `built-ins.test.ts`).
- **Later wins.** A later plugin or grammar piece takes priority over an earlier one, everywhere. Within one plugin, the first item listed wins. Catch-alls are marked `fallback`.

### The packages

| Package                       | Job                                       |
| ----------------------------- | ----------------------------------------- |
| `parse`                       | generic parser core, no knowledge of math |
| `strands`                     | beads, layouts, grammars, format core     |
| `structs`                     | math meaning as data                      |
| `latex`                       | LaTeX → strand, strand → LaTeX            |
| `plain-text`                  | plain text → strand, strand → plain text  |
| `nemeth`                      | Nemeth braille → strand, strand → Nemeth  |
| `ueb`                         | UEB math → strand, strand → UEB           |
| `braille`                     | braille cells, shared by braille formats  |
| `input`                       | the editor, static math, speech, fonts    |
| `input-react`, `input-svelte` | thin wrappers                             |
| `compute`                     | the CAS; depends only on structs          |

`AGENTS.md` and `docs/agents/math-packages.md` also describe a `check` package for answer checking. It doesn't exist and has no history.

---

## 2. Strands

### Concepts

- **Strand, bead, slot.** A strand is a list of beads. A bead has a type name, properties and slots. Each slot holds one strand.
- **Beads name their type**; they don't reference it. That keeps them JSON, but means every lookup needs a list of bead types.
- **Layout.** A bead type arranges its slots into rows, columns and grids. This drives keyboard navigation and reading order. It does **not** say how the bead looks.
- **Reading order.** Each group can say where reading starts. Sums, integrals and scripts read from the bottom, so the lower limit is spoken and written before the upper one.
- **Slot arrays.** Repeating slots, such as matrix cells or cases. Their size comes from the data, never a `rows` property, so the two can't disagree.
- **Absent or empty.** An absent optional slot is `null`. A present, empty one is `[]`.
- **Position.** A path down through beads and slots, plus a gap between beads.

### Built-in bead types

| Type        | Slots                      | Read by the default grammar?                                    |
| ----------- | -------------------------- | --------------------------------------------------------------- |
| `char`      | none (`value` property)    | yes                                                             |
| `fraction`  | numerator, denominator     | yes                                                             |
| `subsup`    | sup?, sub?                 | yes                                                             |
| `radical`   | index?, radicand           | yes                                                             |
| `matrix`    | grid of cells              | yes                                                             |
| `system`    | list of equations          | yes                                                             |
| `integral`  | upper?, lower?             | yes                                                             |
| `sum`       | upper?, lower?             | **no** ✓                                                        |
| `limit`     | upper?, lower?             | **no**, though structs has limits and the grammar writes them ✓ |
| `piecewise` | list of (value, condition) | **no** ✓                                                        |

### Surprising details

- **Moving slots around never migrates data.** Changing a layout from a row to a column leaves stored beads valid (strands ADR 0002).
- **`bead()` doesn't validate** its properties or array sizes.
- **Bead type schemas use Standard Schema**, so any validation library works. The built-in ones are written by hand to avoid a dependency.
- **Plain text brackets by whether text is "closed"**, not by precedence. A slot that something could split gets parentheses: `(x+1)/2`, `1/(2x)`. This reads the same whichever way a calculator treats `1/2x`.
- **Plain text adds spaces to avoid false operators.** `x+−2` becomes `x+ -2`, because `+-` means ±.
- **Plain text is lossy.** `×`, `⋅` and `∗` all become `*`.

---

## 3. The parser core

### Concepts

- **A Pratt parser that knows nothing about math.** It ships no parselets. The same core reads beads and text.
- **Five kinds of parselet:** leaf, prefix, infix, postfix and juxtaposition (two things side by side, like `2x`). They have no names. One declines by returning `undefined`, and the next is tried.
- **Binding power** belongs to a way of writing, not to an operation. Division binds differently as `÷` than as a fraction bar.
- **Issues and fragments, never error nodes.** You get a complete result, or issues plus the pieces that did parse. A broken node never reaches structs, so compute never has to handle one.
- **Scopes flow down only.** Parselets can't leave notes for each other beside their results (parse ADR 0002).
- **Source map.** The core records where every part of the result came from.

### Surprising details

- **List order picks the parselet; binding power only filters.** Among the parselets allowed to bind, the first in the list wins. This is why implicit multiplication has to be a fallback.
- **It reports the most deeply nested issue**, and drops issues inside a range already reported.
- **Recovery is smart about names.** When `sin` can't be read, the parser skips the whole name rather than leaving `in` as a fragment.
- **`parseRight({ end })` pretends the source stops early.** Integrals use it to read up to `dx`.
- **Source maps are keyed by path, not object identity**, so shared constants like `constants.pi` can appear twice with different ranges (parse ADR 0003).

---

## 4. Grammars: strands ↔ structs

### Concepts

- **Grammar.** One value holding the parselets (reading), the writers (writing), the declared names, and the bead types it claims. A server can parse with exactly the grammar the input uses.
- **Grammar piece.** A named, removable bundle: `defaultGrammar({ integrals: false })`.
- **Claiming.** A piece lists the bead types it reads. Any other bead is reported as `unsupported`, where it is.
- **Writers mirror parselets.** A writer says only how tightly its output binds. The core adds every bracket, so writers can't drift out of step with precedence (root ADR 0005).
- **Located nodes.** Each struct from a parse knows its path, its range of beads, its own beads and its brackets. `boundBy()` says what binds a variable. Highlighting is built on this.

### The pieces of `defaultGrammar`

`numbers`, `names`, `operators`, `brackets`, `fractions`, `scripts`, `radicals`, `matrices`, `systems`, `integrals`, `limits`, `derivatives`.

- Only two take options: `names({ symbols })` declares multi-letter symbols, and `brackets({ roundPair })` picks whether `(a, b)` is a point (`"tuple"`, the default) or an `"interval"`.
- **`limits` and `derivatives` only write.** Nothing reads them back.
- Also written but never read: percents, scientific notation, set operators, ∧ ∨ ¬, `x ↦ …`, set-builders and primes.

### Binding powers, loosest first

comma 10, relation 20, sum 30, product 40, **implicit product 45**, unary minus 50, mixed number 55, script and `!` 60.

### How ambiguous math is read

| Typed         | Read as                                                                      |
| ------------- | ---------------------------------------------------------------------------- |
| `f(x)`        | f times x, unless the structs `Context` declares `f` as a function           |
| `sinx`        | sin(x). Function names are found anywhere in a run of letters, longest first |
| `cost`        | cos(t), unless `cost` is a declared symbol                                   |
| `sinxy`       | sin(xy)                                                                      |
| `sinxcosx`    | sin(x)·cos(x): an argument stops at the next function name                   |
| `sin(x)y`     | sin(x)·y: parentheses end the argument                                       |
| `sin²x`       | (sin x)², remembering how it was written ✓                                   |
| `sin⁻¹x`      | (sin x)⁻¹, **not** arcsin ✓                                                  |
| `log₂x`       | log with base 2. No other function takes a subscript                         |
| `6÷2x`        | 6÷(2x): implicit multiplication binds tighter than ÷ ✓                       |
| 2 then ½      | the mixed number 2½ ✓. `(2)½` and `1.5½` are products                        |
| `−2²`         | −(2²)                                                                        |
| `dy/dx`       | an ordinary quotient, (d·y)/(d·x). Derivatives aren't parsed ✓               |
| `\|a\|b\|c\|` | \|a\|·b·\|c\|                                                                |
| `\|2\|x\|\|`  | \|2·\|x\|\| ✓                                                                |
| `[a, b)`      | an interval                                                                  |
| `1 < x > 0`   | one chain, even though the direction changes                                 |
| `x!!`         | (x!)!, not a double factorial                                                |
| `e`, `i`      | constants, unless the context declares them as variables                     |
| `π₁`, `e₁`    | `unsupported`: only symbols take subscripts ✓                                |

### Surprising details

- **Absolute value bars look ahead only at other bars.** The parser simulates whether the remaining bars can still pair up, and opens a bar instead of closing it if closing would strand them. So typing a later bar can change what an earlier one means.
- **An integral finds its `dx` before parsing its body.** The rightmost `d`-letter in the product wins, so `∫ d dt` integrates the variable d. Nested integrals each reserve one.
- **`∫ dx/x` works.** The differential can sit at the end of a fraction's numerator, or come first, as in `∫ dx eˣ`.
- **Subtraction is addition of a negative**, and `a + −b` remembers its spelling in style.
- **Two parselets exist only to report stray closing brackets.**
- **There's no whitespace handling.** A space bead is an error. The input never creates one.
- **Function names live in the structs `Context`, not the grammar**, because they belong to a question rather than an app (root ADR 0002). Multi-letter symbols still live in the grammar. ADR 0002 leaves moving them open.

---

## 5. Structs

### Concepts

- **Canonical shape, spelling in style.** How something was typed never changes the tree. `a − b` and `a + (−b)` have the same shape and are `equals`. Only their style differs.
- **Canonical isn't simplified.** `x + 0` and `2/4`-as-a-division stay put. Simplifying is compute's job.
- **Style never repeats the value.** `0.50` is ½ with `places: 2`; `2/4` is ½ with `scale: "2"`. Style can't contradict the number.
- **Leaving style out means textbook spelling.** No field names the default.
- **Builders never throw on strange math.** `fraction(1, 0)` builds the division 1/0. `validate(node)` reports problems separately. Only malformed literals, such as `decimal("1.2.3")`, throw.
- **`Context`.** Which names are variables, functions or constants. It's passed beside a tree and never stored in it.
- **Binders.** Lambdas, limits, set-builders, definite integrals and definitions like `f(x) = x²` bind variables. Derivatives and indefinite integrals don't.

### The 19 kinds of node

`rational`, `approximate`, `symbol`, `constant`, `apply`, `relation`, `system`, `finiteSet`, `interval`, `setBuilder`, `call`, `lambda`, `derivative`, `functionDerivative`, `limit`, `integral`, `vector`, `matrix`, `tuple`.

- `apply` covers operators: add, multiply, divide, negate, power, root, abs, sign, factorial, plusMinus, set operations and logic.
- `sin`, `log` and `exp` are constants you `call`, not operators.

### Functionality

- `equals` (ignores style) and `identical` (doesn't); `keyOf` for memoizing.
- Traversal by path: `visit`, `nodeAt`, `replaceAt`, `mapNodes`.
- `substitute`, which avoids capturing variables; `freeSymbols`, `bindingAt`.
- `validate`, with 13 kinds of problem.
- `toDebugString`, for developers only. There's no user-facing text printer.

### Surprising details

- **Integers are strings**, so any size survives JSON.
- **`toNode(0.1)` is exactly 1/10**, read from the decimal you typed. So `toNode(1/3)` is a 16-digit decimal, not ⅓ ✓.
- **Brackets do affect one thing.** A bracketed sum stays nested inside a sum, so `a + (b + c)` and `a + b + c` aren't `equals`.
- **`3 + −2` can't be kept as typed.** The minus folds into the number, and it prints as `3 − 2`. `a + −b` does survive.
- **`f(x) = 3` binds `x`**, because any `=` with a call on the left looks like a definition.
- **You can't substitute into `d/dx x²`.** It throws and tells you to differentiate first, because `d/dx 9` would be wrong.
- **`call("sin", "x")` calls a symbol named sin**, not sine. Use `constants.sin`.
- **Giving a `Context` its own `functions` replaces the defaults.** Spread `defaultFunctions` or lose `sin`.
- **`substitute` can leave a tree that isn't canonical.** `mapNodes` documents this; `substitute` doesn't.

---

## 6. LaTeX and plain text

### LaTeX (`latex`)

- **Understands:** `\frac` (and `\dfrac`, `\tfrac`, `\cfrac`), `\sqrt[n]`, scripts, `\sum`, `\int`, `\lim`, `matrix`/`pmatrix`/`bmatrix`, `cases`, Greek, common operators, relations and arrows, and `\name` for every known function.
- **Ignores:** spacing, `\left`/`\right`, `\big…`, `\displaystyle`, comments.
- **Doesn't know:** `\text`, `\mathbb`, `\binom`, `\prod`, `\iint`, `\langle`, `align`, `array`, `vmatrix`, `\degree`, and others. One unknown command makes the whole result undefined, though you still get fragments.
- **It's made of pieces**, as grammars are. `defineLatexPiece` adds one that reads and writes a construct, and the symbols piece's options add or override a single token.

Surprising:

- **`\frac12` and `x^23` read as TeX reads them**: an argument without braces is one token.
- **`$x$` fails.** Dollar signs are errors.
- **`pmatrix` and `bmatrix` give the same bead**; the bracket shape is lost.
- **One-column `cases` is a system; two-column is piecewise.** `\text{if}` is the one `\text` it accepts.

### Plain text (`plain-text`)

- **Reads AsciiMath-like text:** `(x+1)/2`, `x^2`, `sqrt(x)`, `root(3)(x)`, `[[a,b],[c,d]]`, `pi`, `oo`, `<=`, `+-`.
- **Lenient.** Only a `/`, `^` or `_` with nothing beside it fails. Everything else becomes characters.
- **It's made of pieces** too. `definePlainTextPiece` adds one, with the words it reads.

Surprising:

- **`1/2x` is ½·x, but `2x/3` is one fraction** and `1/sin(x)` keeps the call below the bar ✓.
- **`2 1/3` is a mixed number only because of the space** ✓. Other spaces vanish: `2 3` becomes `23` ✓.
- **`dy/dx` is special-cased** into one fraction ✓.
- **`xi` is ξ and `nu` is ν**, never a product ✓.
- **Brackets are paired by the tokenizer**, before parsing. Bars are paired by a guess about whether an operand just ended.
- **The two parsers disagree on Greek.** Following TeX, `\epsilon` gives ϵ and `\phi` gives ϕ. Plain text gives ε and φ.

### Nemeth braille (`nemeth`)

- **Reads Unicode braille or Braille ASCII** and writes Unicode braille: `⠹⠂⠌⠆⠼` is ½.
- **Every bead type has a form**, also where the code book gives none on one line, such as grids: `@,(#1 #2@,) @,(#3 #4@,)`.
- **It's made of pieces** too. `defineNemethPiece` adds one, whose writers give parts instead of text.

Surprising:

- **`x1` is x₁**, and x times 1 is `x"1`.
- **Spaces around `.k`, `.1` and `"k` decide what they mean.** Without them, `.k` is κ. Every other space can be left out.
- **An empty slot is `=`** (⠿), but nothing at all also reads as one.

### UEB braille (`ueb`)

- **Works as Nemeth does**: either spelling in, Unicode braille out, every bead type, and pieces made with `defineUebPiece`.
- **All grade 1.** There are no contractions, and no indicators to say so.

Surprising:

- **A letter from a to j after a number needs `;`**: `#b;a` is 2a, and `#ba` is 21.
- **A superscript takes one item**, so `x9n"6#a` is xⁿ + 1.

---

## 7. The input: plugins and configuration

### Concepts

- **The input is made entirely of plugins.** A plugin bundles bead types (with drawing and reading aloud), format pieces, shorthands, key handlers, run readers, stylers and overlays.
- **Plugins never define meaning.** That's the grammar's job, given beside the plugins (input ADR 0031).
- **Preset.** A plugin made of plugins: `defaults({ greek: false, fractions: { slashKey: false } })`.
- **Overrides.** Replace how one bead type is drawn or read without touching the rest of it.
- **A list you pass is the whole list.** `plugins: [star()]` gives an input that can only make stars.
- **Bead renderers return plain data** and see only the bead: not its slots' contents, the selection or its neighbours.
- **Semantic styles.** "Syntax highlighting" here means plugins tag beads with `data-bamboo-*` attributes based on the parse, and CSS decides the look. Tags never carry colors.

### Every built-in plugin

| Plugin                          | In `defaults()`?   | What it brings                                                              |
| ------------------------------- | ------------------ | --------------------------------------------------------------------------- |
| `typing`                        | yes                | characters. Option: `keyMap` (`*`→⋅, `-`→−)                                 |
| `editing`                       | yes                | arrows, undo, clipboard, delete, chunk keys, adding rows and columns        |
| `screenReader`                  | yes                | review commands, help, reading numbers and names. Option: `spokenFunctions` |
| `fractions`                     | yes                | `/`. Options: `slashKey`, `numeratorRule`                                   |
| `scripts`                       | yes                | `^` and `_`                                                                 |
| `radicals`                      | yes                | `sqrt`, `cbrt`, `root`                                                      |
| `sums`, `integrals`, `limits`   | yes                | `sum`, `int`, `lim`                                                         |
| `matrices`                      | yes                | `matrix`, `[]`                                                              |
| `systems`, `piecewiseFunctions` | yes                | bead types only; **no way to type one**                                     |
| `greek`, `symbols`              | yes                | shorthands                                                                  |
| `uprightNames`                  | yes                | `sin` upright, `x` italic. Option: `uprightLetterConstants`                 |
| `spacing`                       | yes                | tells a sign from an operator, and spaces function arguments                |
| `names`                         | yes                | tags each name; draws nothing itself                                        |
| `parameters`                    | yes                | tags a function's parameters. Colors need `parameter-colors.css` as well    |
| `caretMatches`                  | yes                | highlights the matching bracket, or other uses of the variable at the caret |
| `bracketDepth`                  | listed but **off** | rainbow brackets. Turn on with `defaults({ bracketDepth: true })`           |
| `matrixResizing`                | **no**             | drag a matrix's corner to resize it. Options: `handle`, `sizeLabel`         |
| `scrubbableDecimals`            | **no**             | drag a number to change it, as in Blender                                   |

### Reconfiguring a live input

`plugins`, `overrides`, `grammar`, `structsContext`, `font`, `readOnly`, `disabled`, `label` and others can all be set on a mounted input, keeping contents and undo history.

- **Read-only** (ADR 0037): the user can focus, select and copy. Code can still edit.
- **Disabled** (ADR 0038): the user can't reach it at all. Code can still edit.
- **One gate enforces both.** Key handlers run normally, and the whole result is thrown away if it changed the contents. Third-party plugins are blocked without knowing about it.
- **Code edits with `input.act(tx => …)`**, or `input.hold()` for something outside that drags, such as a slider.
- **`input.on("input" | "selectionchange", …)`** hears the user's edits, `act` and `hold`, but never `value` or `state` being set.

### Surprising details

- **CSS is never part of a plugin object**, and nothing warns about a missing plugin stylesheet. Only a missing font stylesheet warns.
- **Falsy entries are fine** in a plugin list: `[defaults(), scrub && scrubbableDecimals()]`.
- **Misspelled plugin and bead names get "did you mean" suggestions.**
- **Setting `value` to the strand last reported does nothing**, by object identity. That's how controlled React inputs keep their undo history.
- **Parses are cached by the context's content**, so rebuilding an equal `Context` on every render costs nothing.

---

## 8. The input: editing

### Concepts

- **Selection and range.** A selection is an anchor and a head. What it covers, the range, is always worked out from them.
- **Slot ranges.** With both ends in different slots of one bead, you select a block of slots, such as a rectangle of matrix cells. Selecting every slot is different from selecting the bead.
- **Transaction.** One key press, gesture or `act` call is one transaction and one undo step, and it applies fully or not at all.
- **Taking no action means ignoring the key.** Key handlers have no return value.
- **Shorthand.** Typed text that turns into something as you finish it, such as `sqrt`.
- **Chunk.** What a screen reader reads as one thing (`120`, `sin`, a fraction). Word-movement keys move by chunk.
- **User preferences** belong to the user, not the app. By default they're saved in localStorage and shared across every input on the site.

### Editing modes

- **Every input can be edited five ways**: drawn math, plain text, LaTeX, Nemeth and UEB. Alt+Shift+F goes to the next one, and the choice is shared across the site's inputs.
- **Authors choose the modes**: `modes: [...defaultModes, textMode("typst", { format })]` adds one, and `[richMode("math")]` leaves only drawn math.
- **A text mode is a real text field**, with the mode's name in small type at the top of the input, the drawn math shown below and the selected part highlighted in gray.
- **The value is always beads**, so a page needn't know which mode is on. Text that can't be read becomes an `unread` bead.

### Shorthands

| Type                          | Get                                                    |
| ----------------------------- | ------------------------------------------------------ |
| `sqrt`, `cbrt`, `root`        | √; ∛ with an editable 3; a root with an empty index    |
| `sum`                         | ∑ with both limits                                     |
| `int`                         | ∫ with **no** limits; `^` or `_` right after adds them |
| `lim`                         | lim with a slot below                                  |
| `matrix`, `[]`                | 2×2 matrix, 1×1 matrix                                 |
| Greek names                   | all 24 lowercase, 11 capitals that don't look Latin    |
| `inf`, `<=`, `>=`, `!=`, `->` | ∞ ≤ ≥ ≠ →                                              |

### Keyboard

| Keys (Mac in brackets)                       | Does                                               |
| -------------------------------------------- | -------------------------------------------------- |
| Arrows, Home, End; Shift extends             | move, select                                       |
| Ctrl+←/→ (Option)                            | move by chunk; Shift selects                       |
| Ctrl+Backspace/Delete (Option)               | delete a chunk                                     |
| Mod+Z, Mod+Shift+Z, Ctrl+Y, Mod+A, Mod+C/X/V | as usual                                           |
| `/`, `^`, `_`                                | fraction, superscript, subscript                   |
| Enter or `;`                                 | new row in a matrix, system or piecewise           |
| `,`                                          | new column in a matrix                             |
| Alt+Shift+R / W / C / E (Option+Shift)       | read all / where am I / read slot / read selection |
| Alt+Shift+V (Option+Shift)                   | cycle verbosity                                    |
| Alt+Shift+H (Option+Shift), or Ctrl+/        | help                                               |

### Preferences

| Name                 | Values                         |
| -------------------- | ------------------------------ |
| `verbosity`          | **verbose**, brief, superbrief |
| `arrowMovementStyle` | **layout**, reading-order      |
| `backspaceAndDelete` | **delete**, move               |
| `upDownToEdges`      | **false**, true                |

### Surprising details

**Moving**

- **Up and Down never measure the page.** Positions are estimated from layouts (each character 1 wide, narrower parts centered), so navigation is testable and doesn't depend on the renderer (ADR 0004).
- **→ from a numerator leaves the fraction.** It doesn't visit the denominator unless `arrowMovementStyle` is `reading-order`.
- **Every Shift press must change what's selected** (ADR 0006), and Shift never steps inside a bead the selection didn't start in (ADR 0005).

**Shorthands**

- **They fire on the last keystroke or never** (ADR 0008), with no word boundary. `epsix` stays letters because `epsi` might have become `epsilon` ✓. `point` becomes `po∫` and `assume` gets a ∑ in the middle ✓.
- **Undo gives back the letters** (`sqrt`), and they don't fire again ✓.
- **"Was this just typed?" is answered by counting object identity**, so moving the caret or deleting never triggers one.
- **A shorthand that's the start of another throws at setup**, since it could never fire.

**Deleting**

- **Backspace at the start of a slot unwraps the whole bead.** In a matrix cell, the entire matrix spills into the line ✓.
- **Backspace on ≤ gives <** ✓, and similarly for ≥, ≠, ∉ and others.
- **Empty rows and columns are removed** by Backspace, rows first.

**Fractions**

- **`/` takes what's before it back to an operator**, including `sinx` or `2(a+b)` whole ✓.

**Undo**

- **History has no limit.**
- **Any action ends a run of typing**, even changing verbosity ✓.

**Clipboard**

- **Copy writes three formats:** beads, LaTeX without `$`, and plain text.
- **Paste tries them in that order**, then plain characters. Each must read completely, into bead types the input has.
- **Plain text over 1000 characters is pasted as characters**, since it could nest deeper than a page can draw.
- **Copy and paste are ordinary key handlers**, and also work from the Edit menu.

**Edit by meaning**

- **`tx.replaceNode` guesses and checks.** To swap a number, it tries folding the sign into the operator, then the plain beads, then brackets, and keeps the first that parses to the intended struct. So dragging the 3 in `2−3` down to −1 gives `2+1`, and `2ˣ` becomes `(−3)ˣ`.

---

## 9. The input: drawing

### Concepts

- **A strand is a line of inline text.** Every slot is an ordinary block of inline boxes, never flex or grid, so baselines work at any depth.
- **Four layout helpers:** `stack`, `beside`, `cells` and `mark`. They return plain data, like everything a renderer makes.
- **Mark.** A stretchy sign named by its character. The input draws the first it finds: the font's drawing, a built-in shape, your fallback shape, or plain text.
- **Math axis.** Always half an x-height above the baseline, and not configurable.

### How the baseline API works

The author says where the baseline goes, and the helper picks CSS that puts it there. Nothing is measured. It relies on these facts:

- An `inline-block` takes its baseline from its **last** line of text.
- An `inline-grid` takes its baseline from its **first** item.
- A box with `contain: layout` reports no baseline, so its bottom edge is used instead.
- `vertical-align: middle` centers a box exactly on the math axis.

| You ask for                       | What the helper does                                                                                |
| --------------------------------- | --------------------------------------------------------------------------------------------------- |
| a part's own baseline             | inline-block; every **other** part gets `contain: layout`, leaving one line to be the baseline      |
| the top or bottom edge of a part  | inline-grid whose first item is a contained box ending exactly at that edge, sometimes an empty one |
| `"centered"`                      | `vertical-align: middle`                                                                            |
| `raise`                           | `vertical-align: <length>`                                                                          |
| `raise` and `"centered"` together | a margin of **twice** the distance on one side, since `middle` centers the margin box               |
| a raised helper inside another    | a zero-height "line holder" around it, because `vertical-align` does nothing to grid items          |

One rule for authors: space a stack's parts with padding, never margin or gap, or an edge baseline is off.

### Surprising details

- **Lines keep their thickness when stretched**, through `non-scaling-stroke`.
- **Only 11 of the 28 known mark characters have a built-in shape.** ⌈ and ⌊ are plain text unless you use a math font.
- **The caret has no width or height as far as layout knows**, so moving it never shifts the math.
- **Empty slots hold a zero-width space**, so they're the same height with or without the caret.
- **The highlight is measured rectangles, not backgrounds** (ADR 0026). It briefly inserts a caret at each end to find the edges.
- **Spacing sits inside an operator's own box**, so it's there before you type the next thing and nothing already typed moves (ADR 0036). Only signs, and the start of a bare function argument, depend on the parse.
- **`--bamboo-size` is a registered CSS property** so nested scripts stop shrinking at a floor.
- **Default field styles have no specificity**, so any rule of yours wins.
- **Beads are redrawn only when they change**, by object identity.
- **Renderers are checked.** Placing a slot twice, or forgetting one, throws.

---

## 10. The input: mouse, overlays and drags

### Concepts

- **Overlay.** Something a plugin draws over the math, such as a resize handle. Bead renderers can't take input; overlays can.
- **Drags re-run from the start.** Every move throws away the last result and calls `move` again on the original contents. Shrink a matrix and grow it again in one drag, and its cells come back.
- **Held transaction.** The same thing for code outside the input: `input.hold()`.

### Surprising details

- **A click goes to the nearest gap by drawn position.** Each gap is a vertical line as tall as its strand. This is the only part of moving the caret that measures the page (ADR 0024).
- **Ties have layered rules**, after bugs such as clicks right of a piecewise function landing in its last cell.
- **Every mouse move measures every gap.** Nothing is cached.
- **Double-click selects a chunk, triple-click a strand.** Dragging afterwards grows by chunks.
- **Losing pointer lock cancels a drag**, because the browser takes the lock on Escape before the page hears the key.
- **A click that does nothing falls through** to the math beneath, so you can still place the caret in a scrubbable number.
- **Shift while scrubbing is ten times finer** and adds a digit.
- **Touch only places the caret.** Dragging a finger doesn't select.
- **The pointer is never the only way to do something**, since overlays are hidden from screen readers.

---

## 11. The input: accessibility

### Concepts

- **A hidden textarea has the focus**, and the drawn math is hidden from screen readers. Safari's clipboard, phone keyboards and IMEs all need a real text field (ADR 0013).
- **Announcement and reading.** An announcement says what just changed. A reading says the contents.
- **Default announcements come from comparing before and after**, so plugin authors get them for free.
- **Bead readers and run readers.** One reads a single bead; the other reads several as one, such as digits as a number.
- **No structural mode.** There's no separate "explore" mode; chunk keys and review commands do that job (ADR 0017).

### Functionality

- MathSpeak-style speech at three levels of verbosity.
- A generated help dialog listing shortcuts and shorthands, with controls for preferences. Replace it with `showHelp`.
- `readStrand(strand)` gives the spoken words with no input and no DOM.
- Your own announcer, through `announce`.
- High contrast and forced colors.
- Tests that drive real NVDA (blocks pull requests) and VoiceOver (reports only).

### Surprising details

- **The textarea holds four zero-width spaces with the caret in the middle.** Screen readers read nothing. A VoiceOver swipe on iOS moves that caret, which the input turns into an arrow key.
- **It checks that caret every 100 ms while focused**, because Safari on iOS fires no event for it.
- **It covers the whole input, invisibly, with its caret lined up on the drawn one**, so focus outlines and screen magnifiers follow (ADR 0020).
- **Every other announcement ends in a no-break space.** Without it, VoiceOver with Chrome stops saying repeats.
- **Typed characters aren't announced on Windows**, since screen readers there already say them.
- **The live region is inside the input**, or a modal dialog would silence it (ADR 0021).
- **The help key is found by experiment.** The input runs every key handler on an empty input to see which one opens help.
- **Turning off the `screenReader` plugin also changes Ctrl+arrow**, since chunks come from its readers.
- **Undo is announced by describing the original edit**: "undo typing x".
- **Several accessibility ADRs are provisional** until tested with blind users: 0015, 0017, 0021 and 0022.
- **Braille was researched and left out** of the first version.

---

## 12. Static math, React and Svelte

- **`renderStatic(strand)` returns HTML with no DOM**, so it renders on a server and needs no JavaScript on the page. It shares the input's drawing code and stylesheets (ADR 0040).
- **Copying static math gives plain text**, from a hidden copy beside a drawing that can't be selected.
- **`<MathStatic>` renders on the server; `<MathInput>` renders an empty element** there and mounts in the browser.
- **The wrappers are thin.** They only connect props and refs to `createInput`.

| Topic               | React                                      | Svelte                                       |
| ------------------- | ------------------------------------------ | -------------------------------------------- |
| Value               | `value` with `onChange`, or `defaultValue` | `bind:value`, or `value` as a starting point |
| Rejecting an edit   | keep the old `value`, and it reverts       | doesn't revert                               |
| Read-only prop      | `readOnly`                                 | `readonly`                                   |
| Getting the input   | `ref`                                      | `bind:input`                                 |
| Inline plugin lists | warns in development                       | no warning                                   |

---

## 13. Math fonts

### Concepts

- **A font is only a stylesheet.** `createInput({ font: "stix-two" })` sets one attribute, and the CSS does the rest. JavaScript knows only the font's name (ADR 0033).
- **`math-font` writes that stylesheet.** The command reads the font's OpenType `MATH` table: several drawn sizes of each bracket, plus pieces to build bigger ones.
- **Seven fonts ship:** STIX Two, Latin Modern, TeX Gyre Termes, TeX Gyre Pagella, Libertinus, IBM Math and Euler.

### Surprising details

- **Each bracket is a colored box seen through a mask** of the font's outline, as an SVG data URI. That way it takes the text's color.
- **Container queries choose the size.** Each bracket measures itself and picks the smallest drawing that covers 90% of its height, as TeX does. Beyond the largest, it's assembled from pieces.
- **Width follows height in pure CSS**, through `aspect-ratio`.
- **Firefox and WebKit need separate workarounds**, for stretched heights and for masks that spill out of their box.
- **Radicals follow their own rule:** scaled down to fit, never overflowing, or they'd cross fraction bars.
- **Big operators' real characters are still there**, made transparent, so they can be copied.
- **The files are large:** 200 to 530 KB before compression.
- **A test checks them against the generator byte for byte**, so editing one by hand fails.
- **Fonts are never converted**, for licensing. `input` is licensed `MIT AND OFL-1.1 AND LPPL-1.3c` because it ships them.

---

## 14. Compute

### Concepts

- **Plain functions on structs**, returning the same object when there was nothing to do. Compute has no extension points.
- **Mostly no exceptions.** Functions that can't answer return a `problem` saying why. `differentiate` is the main exception: it throws.
- **Exact number.** Rationals and sums of q·πⁿ·√r are kept exact, so `sin(π/3)` is √3/2. Anything else is approximate and marked so.
- **Restrictions.** Domain conditions read from the expression as written: `x²/x` keeps `x ≠ 0`.
- **Conditional result.** `{ node, where }`, so cancelling or solving doesn't silently lose a condition.
- **`holds` has three answers:** true, false or unknown.
- **Special points and key points.** Special points are holes, poles, jumps and ends. Key points are zeros, the start, and max and min.
- **Dense branches.** `(−2)ˣ` has real values only at some x, and its points crowd along `2ˣ` and `−2ˣ` without filling either.

### Functionality

| Area       | Functions                                                                                        |
| ---------- | ------------------------------------------------------------------------------------------------ |
| Rewriting  | `simplifyArithmetic`, `combineLikeTerms`, `expand`, `collect`, `factor`, `cancel`, `cancelWhere` |
| Evaluating | `evaluateExact`, `evaluateFloat`, `compileFloat`, `evaluationProblems`                           |
| Solving    | `solveFor`, `solveSet`, `elementsBetween`                                                        |
| Truth      | `holds`, `compileHolds`, `relationsOf`, `conditionOf`                                            |
| Domain     | `restrictions`, `domain`, `specialPoints`                                                        |
| Calculus   | `differentiate`, `findLimit`, `integrate`                                                        |
| Graphing   | `compileCurve`, `compileKeyPoints`, `denseBranches`, `compileDenseShare`                         |
| Workers    | `computeClient` (`/client`), `serveCompute` (`/worker`)                                          |

- **There's no general `simplify`.** You choose the specific operation.
- **Solves** equations that are linear or quadratic, or factor into those; simple trig equations, as infinite families; and inequalities. **Doesn't solve** `|x| = 2` ✓, `√x = 2`, `eˣ = 1` or `x³ = 9`.
- **Factors in textbook order:** common factor, difference of squares, cubes, perfect squares, trinomials, grouping.

### Surprising details

- **`0.1 + 0.2 = 0.3` holds** ✓, because numbers are read as the decimals you typed.
- **`0⁰` evaluates to 1, but `simplifyArithmetic` leaves it alone** ✓.
- **`x · 0` simplifies to 0 and drops any condition** on x.
- **Solutions can be non-real.** `x² + 1 = 0` gives ±√(−1) ✓.
- **`y = x + 2` differentiates to `dy/dx = 1`** ✓. In an equation, every other symbol depends on x by default. In a plain expression, they're constants. This default is new and unreleased.
- **Integrals are checked by differentiating the answer** at up to 17 sample points. Methods are table, partial fractions, trig powers, parts and substitution.
- **Limits use algebra, then L'Hôpital, then estimate numerically.** Estimates come back marked approximate.
- **Graphs draw an asymptote only where it's proven**, never where it's only sampled.
- **Curve samples stay at fixed multiples of the step**, so they don't wobble while you pan.
- **Whether a point is a max depends on zoom**, when it's found by sampling.
- **A graphed `∫₀ˣ` has a total budget of 500 ms**, after which uncached parts have no value. Slower machines can draw less.
- **Workers stop slow math by being killed.** The client replaces the worker and quietly remakes its compiled functions. The defaults are 2 workers and 3 seconds.
- **The client never loads compute's code on the page**, only its types.

---

## 15. Docs site, example apps and playground

### Docs site

- **The reference is generated** from doc comments and `examples.md` files. The examples are run at build time, so a broken one fails the build.
- **Its math is drawn by Bamboo**, with KaTeX as the fallback.
- **`/editor` runs TypeScript in the browser**, with completion. A separate worker runs your code and is killed after 3 seconds.
- **The bamboo is simulated.** Scrolling changes its weight, like standing in a lift. A breeze crosses the page left to right. It runs three seconds before the first frame so it starts settled.

### Example apps

`basic`, `basic-react`, `basic-svelte`, `input-modes`, `editing-modes`, `static-math`, `create-strands`, `fonts`, `plugin-star` (a complete custom plugin), `pointer-plugins`, `matrix-resize-handles`, `parse`, `latex`, `explorer` (like WolframAlpha), `canvas` (wire functions together), `pipeline` (LaTeX → strand → struct) and `preview-designs`. The graphing calculator is an app of its own, `apps/graphing-calculator`.

Tricks worth knowing about:

- **Printed code is guessed and checked.** It tries the nicest builder calls first, runs them, and keeps the first that rebuilds the exact value.
- **Dense graphs are twinkling specks**, so they're never mistaken for solid lines.
- **The calculator reuses the last picture while panning**, like map tiles, until the workers finish the next.
- **Explorer results arrive section by section**, so one failure loses only itself.

### Playground

A private lab: a page for reviewing every editing scenario by hand, a screen reader lab, and comparisons with KaTeX and MathQuill. **Its "Baseline basics" page explains the layout approach as three CSS rules** and could be raw material for an overview page.

---

## 16. Tooling and packaging

- **All nine packages share one version.** `minor` means breaking, `patch` means anything else.
- **`declaration-check` is a pretend third-party package.** It fails to typecheck if a package forgets to export a type its users' declarations need.
- **`input` has separate entries:** `.` never touches the DOM, and `./dom` does. Stylesheets and fonts are their own imports.
- **`zod` is an optional peer dependency of `input`.** Any Standard Schema library works for bead properties.
- **Browser tests run in Chromium, Firefox and WebKit.** Firefox runs in a visible window in CI, because headless Firefox drops custom clipboard types.
- **Tangled is the project's home.** GitHub is a read-only mirror for CI.

---

## 17. Where the current overview docs and the code disagree

These are for you to decide on. No overview pages were edited.

- **`index.md`: "error detection".** Parsing reports issues with exact ranges, but no built-in plugin draws them in the input. An app has to.
- **`index.md`: "respects prefers-reduced-motion".** In `input`, only the matrix resize handle's stylesheet checks it. The caret still blinks.
- **`structs.md`: "everything you need to represent any K-12 math".** Structs has no node for Σ or Π, piecewise functions, sequences, units, degrees, repeating decimals, or ≈ and ∈. `docs/k12-coverage-todo.md` tracks these.
- **`representations/overview.md`** lists strands → structs and LaTeX → strands, but not plain text → strands.
- **LaTeX → structs has holes**: sums, limits and piecewise functions parse to strands but not to structs. A reader could easily assume otherwise.
- **Typos in `index.md`:** "achitecture", "Evalaute".
- **Mostly empty pages:** plain text, LaTeX, graph, graph data, answer checking, compute. Answer checking has no package behind it yet.

---

## 18. Likely bugs and gaps found along the way

### Confirmed by running or directly in the source

Filed as Tangled issues #258–#267, except `caretMatches`, which uncommitted work was already fixing.

- ✓ **A definite integral can miss a divergence.** `∫₀² 3x² sec²(x³) dx` returns `tan 8`, which is negative, though the integrand never is and the integral diverges (`compute/src/integrate/index.ts`).
- ✓ **`solveSet(sin(x² + 100) < 0)` returns all of ℝ**, which is false (`compute/src/solveSet.ts`).
- ✓ **`evaluateExact` of log base 1 of 1 gives −64** (`compute/src/exact.ts`).
- ✓ **Nested implicit products parse in exponential time.** `2(2(2(…)))` takes 0.2 s at 12 levels and 0.8 s at 14. Unclosed `{` does the same. Someone typing into an input could hit this.
- ✓ **`1/abs(x)` in plain text reads as `(1/a)·bs(x)`**, because `abs` isn't a known function.
- **`replace(…)` and `rename(…)` aren't exported from `input`**, though error messages tell authors to use them.
- **`barShape` and `underOver` aren't exported either**, though doc examples import them. #221 made them private on purpose, so the examples are what's out of date.
- **`caretMatches` treats x₁ and x₂ as the same variable**; it compares only the name.
- **Setting `input.structsContext` doesn't redraw**, so highlighting can be out of date until the next edit.
- **Neither `<MathInput>` has a `structsContext` prop**, so declaring `f` as a function means going through the ref.
- **`onPreferenceChange` misses changes made in the help dialog** to preferences you didn't pass in, though its docs say otherwise.
- **The Pipeline example shows `parse(tokenizeLatex(latex), …)`**, which isn't a real call. That breaks the rule that playgrounds are faithful.

### From reading only

- **Pasting a copied block of slots outside its bead type can do nothing**, instead of falling back to the LaTeX on the same clipboard.
- **A removed upper limit on ∑ can't be added back from the keyboard.**
- **Going back to an earlier controlled `value` can be ignored** if it's the same object the input last reported.
- **`aria-describedby` on `<MathInput>` goes on the outer element**, not the focused textarea, so linked error text probably isn't read.
- **"Negative" isn't said after a bar or function name**: `|−3|` reads "minus 3".
- **Very deep nesting can overflow the stack** in both text parsers, at around a thousand levels.
- **The canvas and pipeline run your code with no time limit** on the main thread.
- **The docs reference's Turborepo outputs omit `reference-links.gen.json`**, so a cache hit on a fresh checkout may be missing it.
- **No `"use client"` in `input-react`**, which may matter in the Next.js App Router.
- **`docs/k12-coverage-todo.md` is out of date** about integrals, exact logs and inequalities, which now exist.
