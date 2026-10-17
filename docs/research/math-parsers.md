# How math parsers are built and extended

Research for [#90](https://github.com/PullJosh/math-libraries/issues/90), on the map [Wayfinder: flat formats for the input](https://github.com/PullJosh/math-libraries/issues/89). Feeds [Decide: where flat formats live and how the parser core is shaped](https://github.com/PullJosh/math-libraries/issues/94).

For each parser: how a new command or construct is added, how precedence and implicit grouping are expressed, how it recovers from text that doesn't parse, and whether it tracks source positions.

Sources are read at these commits (links below are permalinks):

| Project                                               | Commit       |
| ----------------------------------------------------- | ------------ |
| [KaTeX](https://github.com/KaTeX/KaTeX)               | `cac2561970` |
| [Temml](https://github.com/ronkok/Temml)              | `4ffdf0e565` |
| [MathLive](https://github.com/arnog/mathlive)         | `8d148b4227` |
| [MathQuill](https://github.com/mathquill/mathquill)   | `1cbc1c4128` |
| [AsciiMath](https://github.com/asciimath/asciimathml) | `69560fe8c4` |
| [Typst](https://github.com/typst/typst)               | `bd5ebec285` |

## Summary

| Parser    | Shape                                                                | Adding a construct                                                                              | Precedence / implicit grouping                                                                    | Bad input                                                                                    | Source positions                                     |
| --------- | -------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------- | ---------------------------------------------------- |
| Pratt     | Token-driven: each token has a `nud` (prefix) and/or `led` (infix)   | Register a parselet for a token; the parser core doesn't change                                 | One number (binding power) per infix token; associativity by passing `bp` or `bp - 1` / a pair    | Not addressed beyond "missing code calls an error routine"                                   | Not addressed                                        |
| KaTeX     | Hand-written recursive descent over TeX tokens, with macro expansion | `defineFunction({names, numArgs, argTypes, handler, …})` into one global registry (internal)    | None: TeX has explicit groups. One generic `infix` flag rewrites `a \over b` per group            | Throws `ParseError`; `throwOnError: false` renders the whole source red, or unknown commands | `loc: {start, end}` offsets on tokens and many nodes |
| Temml     | KaTeX fork, same parser                                              | Same as KaTeX, but only symbols and macros are exposed                                          | Same as KaTeX                                                                                     | Same as KaTeX                                                                                | Same as KaTeX                                        |
| MathLive  | Hand-written recursive descent, LaTeX only                           | `defineFunction(names, "[opt]{req}", {createAtom, serialize, render, parse})` (internal)        | None for LaTeX; sup/sub attach to the previous atom; one infix per implicit group                 | Never throws: collects errors, inserts an `ErrorAtom`, keeps going                           | No offsets; atoms keep their `verbatimLatex` text    |
| MathQuill | Parser combinators; each command class supplies its own `parser()`   | Add a class to the `LatexCmds` table; it parses its own arguments (internal)                    | None for LaTeX; `^`/`_` are their own nodes after the base; `\over` parses as prefix              | All or nothing: invalid LaTeX yields nothing                                                 | None                                                 |
| AsciiMath | Fixed three-level grammar, symbol table drives tokens                | `newsymbol({input, tag, output, ttype})` pushes into the symbol table                           | Fixed in the grammar: `_ ^` bind tighter than `/`; outer brackets removed around operands         | Never fails: missing operands become `□`, unmatched brackets tolerated                       | None                                                 |
| Typst     | Pratt-style precedence climbing into a lossless concrete syntax tree | Syntax is closed; new constructs are functions called with `name(args)`, resolved at eval       | `/` precedence 1 (left), `^ _ '` precedence 2 (right, chained), calls 2, `!` 3; unparen rule      | Error nodes in the tree; parsing always completes                                            | Every node has a span; incremental reparse by range  |
| caret-js  | Pratt over bead-like tokens into a semantic tree (owner prototype)   | Per-parser list of parselet objects of five kinds (leaf, prefix, infix, postfix, juxtaposition) | Binding power by list order, `Set`s for ties, infix associativity; juxtaposition for `2x`, `f(x)` | Never fails: `MissingNode` for empty, `UnparseableNode(parsed, rest)` for leftovers          | Each node tagged with its own tokens (`TokensTag`)   |

## Pratt parsing

Pratt's paper, [Top Down Operator Precedence (1973)](https://tdop.github.io/), attaches semantics to tokens instead of grammar rules: "it is more natural to associate semantics with tokens than with classes of phrases," and "the modularity of the approach also makes it ideal for implementing extensible languages." A token's code is its **nud** (null denotation, used when no expression precedes it) or **led** (left denotation, used with the expression before it as `left`). The only property outside the code is the token's **left binding power**; each recursive parse carries a **right binding power**, and the loop keeps consuming leds while `rbp < lbp`. On errors the paper says only that when a token lacks the needed code, "non-existent semantic code is invoked, which can be arranged to result in the calling of an error routine."

Bob Nystrom's [Pratt Parsers: Expression Parsing Made Easy](https://journal.stuffwithstuff.com/2011/03/19/pratt-parsers-expression-parsing-made-easy/) is where the word **parselet** comes from. It defines two interfaces:

```java
interface PrefixParselet {
  Expression parse(Parser parser, Token token);
}
interface InfixParselet {
  Expression parse(Parser parser, Expression left, Token token);
  int getPrecedence();
}
```

The parser keeps two maps, token type → prefix parselet and token type → infix parselet, filled by `register(...)`. `parseExpression(precedence)` runs the prefix parselet for the first token, then loops `while (precedence < getPrecedence())`, where `getPrecedence()` is the infix parselet's precedence for the next token, or 0 if none. An infix parselet that passes its own precedence to the recursive call is left-associative; passing one less makes it right-associative. Nystrom: "we can extend the grammar just by registering new parselets. We don't have to change the Parser class itself," and his language Magpie "uses this to let you extend its own syntax at runtime."

Alex Kladov's [Simple but Powerful Pratt Parsing](https://matklad.github.io/2020/04/13/simple-but-powerful-pratt-parsing.html) replaces the single precedence with a **pair** of binding powers per operator, which states associativity directly: `+` is `(5, 6)` (left-associative, the right side holds tighter), `=` is `(2, 1)` (right-associative). Prefix operators have only a right power `((), 9)`, postfix only a left power `(l, ())`, and postfix is checked before infix in the loop. The loop stops "as soon as it sees something weaker than `min_bp`." The article doesn't cover error recovery; its code panics on bad tokens.

Neither Pratt nor these write-ups tracks source positions; that's left to the token type.

## KaTeX

**Adding a command.** Every command is registered with [`defineFunction`](https://github.com/KaTeX/KaTeX/blob/cac256197001e7c84a4d60d0986c09056cc011fb/src/defineFunction.ts#L169-L189), which writes the spec into one global `_functions` map keyed by command name, and its HTML and MathML builders into maps keyed by node `type`. A spec gives `names`, `numArgs`, `numOptionalArgs`, `argTypes` (per-argument types such as `math`, `text`, `color`, `size`), mode flags (`allowedInText`, `allowedInMath`, `allowedInArgument`), `infix`, and a `handler(context, args, optArgs)` returning a parse node. The parser reads the spec, parses the arguments itself according to `argTypes`, and calls the handler with the parsed arguments: the per-command code never touches the token stream. Symbols (`defineSymbol`) and macros (`defineMacro`, plus the public `macros` option) are separate registries. `defineFunction` is exposed only as [`__defineFunction`](https://github.com/KaTeX/KaTeX/blob/cac256197001e7c84a4d60d0986c09056cc011fb/katex.ts#L228-L245), marked "not currently recommended for public use"; the supported way for users to add commands is macros.

**Precedence and grouping.** TeX groups explicitly with braces, so there's no operator precedence. Superscripts and subscripts are parsed in `parseAtom` after the base. The one infix construct is generic: commands with `infix: true` (`\over`, `\choose`, `\atop`, `\above`, …) produce an `infix` node, and [`handleInfixNodes`](https://github.com/KaTeX/KaTeX/blob/cac256197001e7c84a4d60d0986c09056cc011fb/src/Parser.ts#L227-L282) rewrites the whole group around it into a call to the node's `replaceWith` command (such as `\frac`), with everything before as the numerator and everything after as the denominator. "There can only be one infix operator per group"; a second throws.

**Bad input.** The parser throws `ParseError` (with the offending token). With `throwOnError: false`, two things happen: an undefined control sequence [becomes an "unsupported command" text node](https://github.com/KaTeX/KaTeX/blob/cac256197001e7c84a4d60d0986c09056cc011fb/src/Parser.ts#L844-L854) and parsing continues; any other error [renders the entire source string as one red span](https://github.com/KaTeX/KaTeX/blob/cac256197001e7c84a4d60d0986c09056cc011fb/katex.ts#L90-L108) with the message as its title. There's no partial recovery.

**Positions.** Tokens carry a [`SourceLocation`](https://github.com/KaTeX/KaTeX/blob/cac256197001e7c84a4d60d0986c09056cc011fb/src/SourceLocation.ts) (`start` inclusive, `end` exclusive, zero-based offsets into the input), and `SourceLocation.range(first, last)` merges them; groups and many nodes get a `loc`. It's documented as "positional information for error reporting," not a caret mapping, and not every node has one.

## Temml

Temml is a [fork of KaTeX](https://github.com/ronkok/Temml/blob/4ffdf0e56577c426375d0b2818f8895edb5e5030/README.md) that kept "the parser, the macro expander, and the MathML parts," so parsing, infix handling, `throwOnError` and `SourceLocation` are the same. Its public surface exposes `__defineSymbol` and `__defineMacro` and adds `definePreamble` (document-wide macros), but [not `defineFunction`](https://github.com/ronkok/Temml/blob/4ffdf0e56577c426375d0b2818f8895edb5e5030/temml.js#L133-L193).

## MathLive

**Adding a command.** [`defineFunction(names, parameters, options)`](https://github.com/arnog/mathlive/blob/8d148b4227ca057fa1aefe89c2149cdcf0591443/src/latex-commands/definitions-utils.ts#L739-L779) writes into the global `LATEX_COMMANDS` table. `parameters` is a template string like `'[string]{auto}'` (optional then required argument types). `options` bundles everything about the command in one place: `createAtom` (build the atom from parsed args), `serialize` (atom → LaTeX), `render` (atom → box), `applyStyle`/`applyMode` (for style and mode switches), `infix`, and an optional custom `parse(parser)` that takes over argument parsing (used by environments). `defineFunction` isn't public; users add **macros** (`mf.macros`) and **inline shortcuts** (`mf.inlineShortcuts`).

**Precedence and grouping.** As in KaTeX, none for LaTeX. [`parseSupSub`](https://github.com/arnog/mathlive/blob/8d148b4227ca057fa1aefe89c2149cdcf0591443/src/core/parser.ts#L1175-L1220) attaches `^`, `_` and `'` as children of the previous atom (an empty atom if there is none). Infix commands are handled in [`scan`](https://github.com/arnog/mathlive/blob/8d148b4227ca057fa1aefe89c2149cdcf0591443/src/core/parser.ts#L964-L1010) like KaTeX: one per implicit group, everything before it becomes the first argument.

**Bad input.** The parser never throws. [`onError`](https://github.com/arnog/mathlive/blob/8d148b4227ca057fa1aefe89c2149cdcf0591443/src/core/parser.ts#L202-L210) pushes an error with a code (`unknown-command`, `unbalanced-braces`, `missing-argument`, …) and the surrounding text onto a list, and parsing continues; an unknown or misplaced command becomes an [`ErrorAtom`](https://github.com/arnog/mathlive/blob/8d148b4227ca057fa1aefe89c2149cdcf0591443/src/core/parser.ts#L1335-L1358) holding the command's text, which stays editable in the mathfield.

**Positions.** No offsets. Atoms keep `verbatimLatex`, the exact source text that produced them, so serializing an unedited atom gives back its original spelling.

**Other formats.** MathLive has only one real parser, for LaTeX. ASCIIMath (and a subset of UnicodeMath) is read by [`parseMathString`](https://github.com/arnog/mathlive/blob/8d148b4227ca057fa1aefe89c2149cdcf0591443/src/formats/parse-math-string.ts#L8-L66), a regex-driven converter that turns the text into a **LaTeX string**, which the LaTeX parser then reads; it's used for paste and the public `convertAsciiMathToLatex`. Output formats are separate one-way serializers (`atom-to-ascii-math.ts`, `atom-to-typst.ts`, `atom-to-math-ml.ts`, …). So the formats aren't symmetric: LaTeX is the hub, and other formats are a pre-pass into it or a walk out of the atom tree.

## MathQuill

**Adding a command.** The LaTeX parser is built from [parser combinators](https://github.com/mathquill/mathquill/blob/1cbc1c4128ec87db3733bc99965522f7d62cde75/src/services/parser.util.ts) (`or`, `then`, `many`, `times`, `regex`, …). When it reads `\name`, it [looks the name up in the `LatexCmds` table](https://github.com/mathquill/mathquill/blob/1cbc1c4128ec87db3733bc99965522f7d62cde75/src/services/latex.ts#L46-L68), instantiates the class, and calls **that node's own `parser()`**: the command parses its own arguments. The default [`MathCommand.parser()`](https://github.com/mathquill/mathquill/blob/1cbc1c4128ec87db3733bc99965522f7d62cde75/src/commands/math.ts#L131-L143) reads `numBlocks()` blocks into the node's child blocks; symbols' `parser()` succeeds immediately. So each node class carries its parselet alongside its editing behavior (`createLeftOf`, `deleteTowards`, …) and its `latex()` serializer. Typed characters go through a parallel table, `CharCmds`. `LatexCmds` isn't public; the only public extension point is [`MQ.registerEmbed`](https://github.com/mathquill/mathquill/blob/1cbc1c4128ec87db3733bc99965522f7d62cde75/src/publicapi.ts#L519-L527), a fixed `\embed{name}[data]` command whose content the registrant supplies.

**Precedence and grouping.** None in the parser. Superscript and subscript are their own `SupSub` node placed after the base, not children of it (the same shape as this repo's `subsup` bead). Typing and parsing differ: [`LiveFraction`](https://github.com/mathquill/mathquill/blob/1cbc1c4128ec87db3733bc99965522f7d62cde75/src/commands/math/commands.ts#L888-L905) (bound to both `\over` and typed `/`) walks leftward when typed to grab a numerator until an operator, but when parsed from LaTeX it inherits `Fraction`'s two-block prefix parser. That walk-left rule is the only "precedence" MathQuill has, and it lives in the editing code.

**Bad input.** [`renderLatexMathFromScratch`](https://github.com/mathquill/mathquill/blob/1cbc1c4128ec87db3733bc99965522f7d62cde75/src/services/latex.ts#L300-L320) parses with `latexMathParser.skip(eof).or(all.result(false))`: if the whole string doesn't parse, the result is `false` and the field is left empty. There's no partial recovery.

**Positions.** None: combinators consume by slicing the string, and nodes keep no offsets.

## AsciiMath

**Adding a construct.** Everything is driven by the [`AMsymbols` table](https://github.com/asciimath/asciimathml/blob/69560fe8c4e20faa67e136da005606962d99fd24/ASCIIMathML.js#L245-L260): each entry is `{input, tag, output, tex, ttype}`, where `ttype` is one of a fixed set of token kinds (`CONST`, `UNARY`, `BINARY`, `INFIX`, `LEFTBRACKET`, `RIGHTBRACKET`, `UNDEROVER`, `DEFINITION`, `LEFTRIGHT`, `TEXT`, `MATRIX`, …). [`newsymbol(obj)` and `newcommand(old, new)`](https://github.com/asciimath/asciimathml/blob/69560fe8c4e20faa67e136da005606962d99fd24/ASCIIMathML.js#L200-L208) push an entry and re-sort the table. The tokenizer takes the **longest** symbol that matches. So a new symbol can only behave like one of the existing kinds; a new kind of construct means changing the parser.

**Precedence and grouping.** The [grammar](https://github.com/asciimath/asciimathml/blob/69560fe8c4e20faa67e136da005606962d99fd24/ASCIIMathML.js#L694-L702) has precedence built into its levels:

```
S ::= v | lEr | uS | bSS             Simple expression
I ::= S_S | S^S | S_S^S | S          Intermediate expression
E ::= IE | I/I                       Expression
```

So `_` and `^` bind tighter than `/`, and both take a _simple_ expression as each operand: `a^b+c` is `(a^b)+c`, and `1/2x` is `(1/2)x`. Grouping uses brackets, and **outer brackets around an operand are removed** (`(a+b)/c` gives a fraction with numerator `a+b`, no parentheses). `(:` `:)` and `{:` `:}` are invisible brackets. Function names like `sin` grab the following expression.

**Bad input.** Parsing never fails. [A missing operand renders as `□`](https://github.com/asciimath/asciimathml/blob/69560fe8c4e20faa67e136da005606962d99fd24/ASCIIMathML.js#L979-L985), unmatched brackets are tolerated, and unknown text becomes identifiers.

**Positions.** None: parse functions take and return the remaining string.

## Typst math mode

**Adding a construct.** The math syntax is **closed**: the parser in [`typst-syntax/src/parser.rs`](https://github.com/typst/typst/blob/bd5ebec285505889e8ff1d4f68804ab147a699f3/crates/typst-syntax/src/parser.rs#L239-L405) hard-codes a few operators (`/`, `^`, `_`, primes, `!`), delimiters, `√`, and the shorthands the lexer recognizes (`->`, `<=`, …). Everything else is a **function call**: an identifier followed directly by `(` parses as a generic `MathCall` with arguments split by `,` and `;`. `frac(a, b)`, `sqrt(x)`, `mat(…)` are all calls, and the name is resolved against the scope at evaluation time, so users add constructs by defining functions (`#let`), never by touching the parser. The syntax nodes for operators are evaluated into the same elements the functions make (for example [`MathFrac` evaluates to a fraction element](https://github.com/typst/typst/blob/bd5ebec285505889e8ff1d4f68804ab147a699f3/crates/typst-eval/src/math.rs#L143-L162)).

**Precedence and grouping.** `math_expr_prec(p, min_prec, stop_set)` is a Pratt / precedence-climbing loop. [`math_op`](https://github.com/typst/typst/blob/bd5ebec285505889e8ff1d4f68804ab147a699f3/crates/typst-syntax/src/parser.rs#L406-L419) is the operator table:

| Token | Wraps as     | Associativity | Precedence |
| ----- | ------------ | ------------- | ---------- |
| `/`   | `MathFrac`   | left          | 1          |
| `_`   | `MathAttach` | right         | 2          |
| `^`   | `MathAttach` | right         | 2          |
| `'`   | `MathAttach` | postfix       | 2          |
| `!`   | `Math`       | postfix       | 3          |

Function calls and roots are precedence 2. Associativity is applied Nystrom-style (left: recurse with `prec + 1`; right: with `prec`). Three implicit-grouping rules sit on top:

- **Chaining:** `^` and `_` after an attachment join the same `MathAttach` instead of nesting (`x_1^2` is one attachment with bottom and top).
- **Unparen:** [`math_unparen`](https://github.com/typst/typst/blob/bd5ebec285505889e8ff1d4f68804ab147a699f3/crates/typst-syntax/src/parser.rs#L461-L480) strips one pair of round parentheses from the operands of `/`, `^`, `_` and `√` (`(a+b)/c`), keeping the parens in the tree as non-expression tokens; evaluation can see they were there (`was_deparenthesized`).
- **Whitespace and adjacency matter:** a call needs `(` directly after the name; primes and `!` are postfix only with no space before them; a "continuable" token (a letter, a prime) directly followed by brackets groups with them as one operand, so `a(b)/c` is `(a(b))/c`.

**Bad input.** Parsing always completes. The parser inserts **error nodes** into the tree ([`expected`, `unexpected`, `wrap_error`](https://github.com/typst/typst/blob/bd5ebec285505889e8ff1d4f68804ab147a699f3/crates/typst-syntax/src/parser.rs#L2013-L2060)) and continues; an unclosed delimiter just becomes a plain sequence. Errors can carry hints.

**Positions.** The tree is a [lossless concrete syntax tree](https://github.com/typst/typst/blob/bd5ebec285505889e8ff1d4f68804ab147a699f3/crates/typst-syntax/src/parser.rs#L1479-L1490): every character of the source, including whitespace, is in some node, and every node has a [`Span`](https://github.com/typst/typst/blob/bd5ebec285505889e8ff1d4f68804ab147a699f3/crates/typst-syntax/src/span.rs) that maps back to a byte range. [`reparse`](https://github.com/typst/typst/blob/bd5ebec285505889e8ff1d4f68804ab147a699f3/crates/typst-syntax/src/reparser.rs) refreshes only the part of the tree a text edit touched. This is the only parser here built for mapping between text positions and the result in both directions.

## caret-js (the owner's earlier prototype)

Added after the first pass, at the owner's request. caret-js is the owner's earlier hand-built math input (`~/Developer/caret-js`, commit `522baf1`). Its parser turns a strand of **tokens** (its beads) into a semantic tree of `TreeNode`s, so it's the beads → structs direction, not text → beads. Its core still answers most of the questions above, and its own spec (`packages/core/src/spec.md`, sections "Syntax Tree" and "Parser") explains the design. Sources: `packages/core/src/parser.ts`, `parselet.ts`, `node.ts`, `nodes/missing.ts`, `nodes/unparseable.ts`; `packages/math/src/defaultParselets.ts`, `parselets/*`, `parsing.test.ts`, `toText.ts`.

**Five kinds of parselet, built into the core** (`parselet.ts`), and every actual parselet is supplied by the caller:

| Kind              | Gets                                           | Example                                                   |
| ----------------- | ---------------------------------------------- | --------------------------------------------------------- |
| **Leaf**          | `consume`, `peek`, `parseChild`                | `DecimalParselet`, `VariableParselet`, `FractionParselet` |
| **Prefix**        | the above, plus `parseRight`                   | unary minus and plus                                      |
| **Infix**         | the above plus `left`, and an `associativity`  | `+`, `-`, `*`, `=`, `,`                                   |
| **Postfix**       | `consume`, `peek`, `parseChild`, plus `left`   | `SubSupParselet` (the subsup token after its base)        |
| **Juxtaposition** | two already-parsed nodes, `canParse` + `parse` | implicit multiplication (`2x`), function calls (`f(x)`)   |

Juxtaposition is the kind the other parsers lack. It handles adjacency rules without a separate token: after a left node, the parser parses the next node at the parselet's binding power, then asks `canParse(left, right)`. `AdjacentMultiplicationParselet` decides from **tags** on the two nodes (`MathExpressionTag`, `IsErrorNodeTag`, and `CanBeAdjacentMult{Left,Right}SideTag` with a boolean or a predicate), so a custom node type can opt in or out without touching the parselet. `FunctionCallParselet` takes the function names as a constructor option (`f`, `g`, `h` by default) and needs the right node to carry `ParenthesesChildTag`.

**Precedence is list order, not numbers.** `new CaretParser(parselets)` takes an array whose order sets binding power, with earlier entries binding tighter. A `Set` in the array groups parselets of equal binding power, and ties go to the infix parselet's `associativity`. `defaultParselets()` returns that list, ordered as leaves, subsup, function call, multiplication, unary signs, add and subtract, comma list, equation. A caller builds their own list, picking from or adding to the defaults. **The registry belongs to each parser instance, not to the library**, unlike every library surveyed above. The cost is that a third-party parselet has to be placed in the whole list: there are no named levels to insert between.

**Parselets pull their own input, and fail by throwing.** A parselet calls `consume(type | "char" | true)` and `peek()`, and `this.assert(…)` throws `CannotParseError`. For each slot of the next node, the parser tries the parselets of the right kinds in order, puts `pos` back after a `CannotParseError`, and tries the next one. This is ordered choice with backtracking, and the first match wins. A token with slots is parsed as a **leaf** that calls `parseChild` on each slot (`FractionParselet` → `DivideNode` of numerator and denominator), so the bead tree supplies grouping for free and precedence only matters within one strand. There is no lexer: leaf parselets consume char tokens one by one (`DecimalParselet` reads digits and one `.`), which would work the same if the input were the characters of a flat text.

**It never fails; errors are nodes.** An empty strand parses to `MissingNode`. When no leaf or prefix parselet matches, or tokens are left over at the top level, the result is `UnparseableNode(parsedSoFar, unparsedTokens)`. For example, `1.2.3` gives `Unparseable(Decimal 1.2, [., 3])`, and `x+y1` gives `Unparseable(Add(x, y), [1])`. Both carry `IsErrorNodeTag`, and juxtaposition accepts error nodes on either side "so that as much of the expression as possible can be parsed and errors can be contained" (`1()` → `Multiply(1, Missing)`).

**Every node points back to its tokens.** Nodes carry **tags**, typed metadata defined by classes with `allowMultiple`, `equals` and an optional `combine`. The one tag in the core is `TokensTag`, a node's _own_ tokens (the `+`, not the addends). Each parselet is responsible for adding it, which makes the tree concrete. The (now commented-out) syntax highlighters walk the tree and color tokens through it. Tags also carry facts between parselets (`ParenthesesChildTag`) and **style** (`MultiplicationStyleTag("implicit" | "dot" | "cross")`). That matches this map's note: structs keep style from their source beads; beads keep none from text.

**Nodes simplify on creation.** Every node has a `static from()` that may return a different node, e.g. an `EquationNode.from` whose left side is `f(x)` may return a `FunctionDefinitionNode`.

**Writing is not modular yet.** `toText.ts` writes the tree as English speech, one `instanceof` branch per node type. Its TODO says it should become modular so that developers can add languages and override built-ins. Each result carries a `bindingPower` and a `hasAmbiguousEnd` flag, used to decide where to add pauses or brackets around children. A writer for flat formats needs the same information to parenthesize only where required.

**Rough edges the code itself notes or shows:**

- Backtracking by exception means a failed parselet's work is thrown away.
- Juxtaposition parses the right side before `canParse` and discards it if refused.
- A parselet's binding power exists only by position in one list.
- `parsePart` has to guess whether `[]` is a strand or a path.
- The spec's TODOs ask whether juxtaposition needs associativity, and for a parser-debugging tool.

## What this means for the input

These are observations for [#94](https://github.com/PullJosh/math-libraries/issues/94), not decisions.

- **Two models of "adding a command".** KaTeX, MathLive and AsciiMath use a **declarative spec** read by a generic parser (name, argument count and types, a handler that builds the result); the command never sees the token stream. MathQuill and Pratt/Nystrom give each command a **parselet** that pulls its own arguments. KaTeX and MathLive have both: a declarative default, plus an escape hatch (`parse(parser)` in MathLive, special cases in KaTeX's parser) for environments. A parselet API with declarative helpers on top ("a prefix command with two required groups") covers both.
- **Only Pratt-style parsers have real precedence.** The LaTeX parsers lean on braces, with one hard-coded infix rule per group (`\over`); AsciiMath freezes precedence into grammar levels; Typst uses a small Pratt operator table. For plain text (`x^2`, `1/2`) and braille, the Typst table and its implicit-grouping rules (chaining `^`/`_`, removing one pair of parens from fraction and script operands, adjacency) are the closest model. A registry of infix parselets with binding powers (Kladov's pairs, or Nystrom's single precedence plus associativity) makes those rules replaceable, which no surveyed math parser allows.
- **Registries are global in every surveyed library**, and none lets the embedding page add real syntax: KaTeX, Temml, MathLive and MathQuill keep their command tables internal and expose macros or embeds instead; AsciiMath's `newsymbol` can only reuse existing token kinds; Typst's syntax is closed. Per-format, per-input registries that a bead type author can add to would be new.
- **Recovery ranges from all-or-nothing (MathQuill) to never-fail (MathLive, AsciiMath, Typst).** The never-fail parsers do it in different ways: an error atom holding the raw text (MathLive), a placeholder `□` for a missing operand (AsciiMath), error nodes in a lossless tree (Typst). For the input, an empty slot is the natural stand-in for a missing operand, and a run of plain characters for text that doesn't parse.
- **Source positions:** only Typst keeps a full, lossless mapping (spans on every node, incremental reparse). KaTeX's `loc` offsets are partial and meant for error messages; MathLive keeps the source spelling per atom (`verbatimLatex`) but no offsets; MathQuill and AsciiMath keep nothing. Mapping a caret between flat text and beads needs Typst-like ranges on every bead the parser produces, and the writer has to report the range each bead was written to.
- **Superscripts:** MathLive and KaTeX attach scripts to the base atom; MathQuill, like this repo's `subsup` bead, keeps them as their own node after the base. Parsing `x^2` into beads is therefore closer to MathQuill: the `^` parselet produces a `subsup` bead and leaves `x` where it is, rather than wrapping a left operand the way Typst's `MathAttach` does.
- **Formats in other libraries are asymmetric.** MathLive has one real parser (LaTeX); ASCIIMath import is a regex pre-pass into a LaTeX string, and every output format is a separate serializer. Nothing surveyed defines a format as a parser and a writer side by side.

### Addendum: what caret-js adds

- **It already has the shape the map's Notes describe:** a Pratt core with built-in parselet kinds, and all actual parselets supplied per parser instance, which answers "registries are global everywhere". Its **juxtaposition** kind and tag-driven `canParse` cover adjacency rules (`2x`, `f(x)`, and probably the `1/2x` slot boundary in plain text) more cleanly than Typst's hard-coded rules.
- **For text → beads,** the same core could run over a strand of characters: leaf parselets already lex chars themselves. A text parselet would build beads, not `TreeNode`s. Grouping that beads give for free (`parseChild` on a slot) has to come from brackets and precedence instead. That's the real difference between the two directions, and the place to decide how much code is shared.
- **Error recovery** gives the model for "while the flat text doesn't parse": `MissingNode` for an empty slot and `UnparseableNode(parsed, rest)` for leftovers map naturally onto an empty slot and a run of plain char beads.
- **Source ranges** come from each parselet tagging what it consumed (`TokensTag`). For text → beads, each parselet would record the character range behind each bead it builds, the Typst-like mapping noted above.
- **What to reconsider:** precedence by list position (third-party parselets need named levels or relative placement); backtracking by exceptions; parselets as classes rather than plain data (this repo's ADRs prefer plain data, e.g. ADR 0001 and 0012); and `toText`'s unmodular writing, which caret-js itself marked as a TODO.
