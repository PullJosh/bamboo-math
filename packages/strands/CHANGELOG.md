# @bamboo-math/strands

## 0.2.0

### Minor Changes

- 64ca0ea: Parses say which brackets go together, in `pairs`, even around something that doesn't parse, as in `(1+)`. Make your own brackets with strands' new `definePairParselet`, such as `⌊x⌋`, and inputs grow them and match them at the caret like the built-in ones. For anything more unusual, a parselet can call the reader's new `givePair` and `skipTo`. The `bracketDepth` and `caretMatches` plugins use the pairs too, so brackets around unfinished math are marked, and `bracketDepth` now counts those of `|x|`, `sin(x)` and `[0,1)`.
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

- 3b03980: A format can have more than one spelling. `respell` in `defineFormat` gives text the spelling the format writes, and a text mode does that as the user types, so typed Braille ASCII shows as Unicode braille. `otherSpelling` is one users can copy the text in: a text mode whose format has it has the key Alt+Shift+O, "Copy as Braille ASCII" in Nemeth. A key handler of your own can do it with `tx.copyOtherSpelling()`.
- 9a17e80: Piecewise functions are read: a brace before a list of cases parses as a `Piecewise`, a new kind of node built with `piecewise([[value, condition], …], otherwise)`. The `otherwise` is optional. Where several cases hold, the first one counts. Code that handles every kind of node needs a case for `piecewise`. The new grammar piece is `piecewiseGrammar`, and `validate` reports a `piecewise` with no cases.

  The last case can be "otherwise": `\text{otherwise}`, `\text{else}` or `\text{elsewhere}` in a LaTeX `cases`, and `otherwise` or `else` in plain text. The `piecewise` bead has a new optional slot for its value, which the input draws and reads aloud. In LaTeX, a comma that ends a case's value is no longer part of it.

  `compute` evaluates piecewise functions: `evaluateExact`, `evaluateFloat` and `compileFloat` give the value of the first case that holds, and none where no case does. A condition with an undefined side, as `1/x > 0` has at `0`, doesn't hold. `holds` can now tell a comparison with infinity, as in `x < ∞`.

  `differentiate`, `findLimit`, `integrate` between bounds, `domain`, `specialPoints`, `compileCurve` and `compileKeyPoints` work on piecewise functions too, by finding where one case gives way to another. So `|x|` written as cases has no derivative at `0`, and the curve of a step is in two pieces, with a dot and a hole at the jump. Where those places can't be solved for, as for `√x > 1`, limits and integrals are `unknown`. An integral without bounds gives no antiderivative.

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

### Patch Changes

- de41f64: `scrubbableDecimals` lets each number in a fraction of integers such as ½ be dragged, and each part of a mixed number such as 3½, whose fraction used to be lost when it was dragged. The parse of an integer over 0 now gives the beads of both integers.
- 2c665e5: `defineFormat` defines a way of writing math as one line of text, such as Typst. A format is made of pieces that both read text into beads and write beads as text, so you can add your own bead types to a format or replace how it writes a built-in one.
- 5d45891: `@bamboo-math/parse-latex` is now `@bamboo-math/latex`, which writes LaTeX as well as reading it. Replace `parseLatex(text)` with `latex().read(text)`, and `parseLatex(text, { symbols })` with `latex([defaultLatex({ symbols })]).read(text)`. What comes back is the same, except that an issue about a misplaced `\text{if}` or an unfinished `\begin{…}` can cover a different part of the text. `latex().write(strand, { names }).result` writes beads as LaTeX.

  LaTeX can be extended: `defineLatexPiece` makes a piece that reads and writes a bead type of your own, and `defaultLatex({ fractions: false })` leaves out a built-in one.

- 39ae2d1: Mixed numbers can be turned off in the grammar: with `defaultGrammar({ numbers: { mixedNumbers: false } })`, 3½ is 3 times ½. Inputs with that grammar read it aloud as a number and a fraction, without "and", and `writeStrand` writes a mixed number as an improper fraction, 7/2.
- 5246d65: Plain text has a space between operators that would read as one: a minus right after a plus is written `+ -`, since `+-` is how `±` is written.
- 6e97002: `writeStrand` writes intervals, matrices, vectors, `and`, `or`, `not` and the sign function, so every kind of node and every built-in operator can be shown as math. A vector is written as a matrix with one row or column.
- Updated dependencies [64ca0ea]
- Updated dependencies [9a17e80]
- Updated dependencies [4da1d7d]
- Updated dependencies [52d6da1]
- Updated dependencies [d1be2fa]
  - @bamboo-math/parse@0.2.0
  - @bamboo-math/structs@0.2.0

## 0.1.0

### Minor Changes

- First release, for testing. Expect breaking changes in every release.

### Patch Changes

- Updated dependencies
  - @bamboo-math/parse@0.1.0
  - @bamboo-math/structs@0.1.0
