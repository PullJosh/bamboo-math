# Strands

The contents of an input, as plain data: nested strands of typed beads, and the bead types that define them. Also what beads mean as math: grammars, made of parselets that turn beads into structs. Like the plaintext and latex packages, it owns the conversions to and from its own way of writing math. Editing beads is the input package's job.

## Language

**Strand**:
An ordered list of beads.
_Avoid_: Row, sequence, list, expression

**Root strand**:
The one strand that is not inside any slot; it holds the entire contents.
_Avoid_: Document, top level, root node

**Bead**:
An item in a strand. Every bead has a bead type and may contain slots.
_Avoid_: Node, atom, element, token

**Bead type**:
The definition of a kind of bead: the properties its beads carry and the slots they contain, arranged in a layout.
_Avoid_: Node type, kind, component

**Bead serializer**:
How the beads of one bead type are written out in one way of writing, plain text or LaTeX, given only the bead and its slots as already written. Every bead type has one for each. It writes the bead as typed, whether or not the contents parse. Not the opposite of a bead reader, which reads a bead aloud; reading LaTeX into beads is parsing. To be replaced by the writers of format pieces (root ADR 0006).
_Avoid_: Bead writer, printer, formatter, exporter

**Flat format**:
A way of writing a strand as one line of text, such as LaTeX, defined with `defineFormat`. It reads text into beads and writes beads as text, and never says what they mean. It's made of format pieces, each with the parselets and writers for one construct; a writer describes only its own bead, and the format's `join` does everything that depends on a bead's neighbors (root ADR 0006). The input's glossary has the words around it.
_Avoid_: Serializer, codec, notation

**Closed**:
Said of plain text that nothing written beside it can split: one number (`12.5`), one letter or constant (`x`, `pi`), anything in its own brackets (`(x+1)`), or a keyword with bracketed arguments (`sqrt(x+1)`). `2x`, `xy`, `1/2` and `x+1` are not closed. A slot that isn't closed is written in parentheses, and so is a bead that isn't closed when what's beside it would stick to it, as in `(1/2)x`.
_Avoid_: Token, atom, atomic

**Slot**:
A space within a bead that contains exactly one nested strand. A bead has every required slot its bead type declares; an optional slot may be present or absent, and a present slot may hold an empty strand.
_Avoid_: Child, field, argument, hole

**Slot array**:
A named, repeating group of slots within a bead, such as the cells of a matrix or the cases of a piecewise function. How many slots it holds is part of the bead's contents, not its properties.
_Avoid_: Slot list, repeated slot

**Layout**:
The logical arrangement of a bead type's slots and slot arrays into rows, columns, and grids, and the order they are read in. Editing behavior such as keyboard navigation is derived from it; it does not describe how the bead is drawn.
_Avoid_: Template, structure

**Position**:
A gap before, between, or after the beads of one strand, anywhere in the contents.
_Avoid_: Caret position, point, offset

**Grammar**:
What beads mean, as one value: the parselets beads are parsed with, in the order they're tried, the writers structs are written back out with, in the same order, the names they find in runs of letters, and the bead types they claim. It's combined from grammar pieces, and an input is given one beside its plugins; a server parses with the same grammar without an input.
_Avoid_: Parser config, parselet list, language

**Grammar piece**:
A named bundle of parselets for one way of writing something, such as numbers or brackets, with the writers that write back out what they read, configured by at most one options object, which may claim the bead types its parselets read. A grammar preset, such as `defaultGrammar`, is a grammar piece made of other pieces. A bead of a type no piece claims is `unsupported`, and the issue's `beadType` names its type.
_Avoid_: Grammar plugin, rule set, module

**Writer**:
The mirror of a parselet: it writes one kind of struct as beads, or declines a struct it doesn't write, so `writeStrand` tries the next. It says how tightly what it writes binds, on the scale of `bindingPowers`, and writes each child inline at a minimum binding power or as a slot's whole contents; the core adds the brackets, from a node's recorded `grouped` and from binding powers, and never the writer (root ADR 0005). A writer lives beside the parselet that reads what it writes, in `src/syntax/<construct>/`.
_Avoid_: Printer, serializer (a bead serializer writes beads as text), unparser

**Function name**:
Letters that name a function, such as `sin` in `sinx` or `f` in `f(x)`, found anywhere in a run of letters, the longest first. Every function name is declared once, in the structs `Context`'s `functions` (by default the `knownFunctions`), where the name parselet, the input's run readers and its chunk keys all read it, so a name is read aloud and moved past only as the function it's parsed as. A function whose parentheses are optional takes its argument with or without them (`sin x`); one whose parentheses are required is called only with them (`f(x)`), and is a symbol otherwise. One of the `knownFunctions`, such as `sin` or `sinh`, parses to its constant; any other, such as `lcm`, to a call on a symbol of that name. A multi-letter symbol declared in the name parselet's `symbols`, such as `cost`, wins over a function name in both, unless that function's parentheses are required and it's followed by them.
_Avoid_: Keyword, operator name

**Located node**:
A node from a parse, with where it's from: the root it's in (the complete result, or a fragment's), its structs path there, the beads it was parsed from (its range, and the range inside any brackets around it), and the located node it's in. Only a node with beads of its own is located, so a square root's implied 2 isn't. `parsed.nodes()` lists them, and `parsed.locatedAt(path, root)` finds one by its path.
_Avoid_: Node with range, source node, positioned node

**Bead group**:
Some of a located node's beads, which can have gaps between them: runs of beads, each in one strand, in reading order. `own` is the beads inside the node's brackets that none of the nodes in it are from, such as the `+` in `a+b` or the `d`s of `dy/dx`, never its brackets. `brackets` is the beads between its range and the range inside its brackets, such as both parens of `(a+b)`.
_Avoid_: Bead set, bead list, own beads

**`boundBy`**:
What binds a located symbol: the binder, located, and the symbol's index among the symbols it binds, both where the symbol is bound and where it's used, or nothing for a free symbol. The binder is as structs sees binders (a lambda, a limit, a sum or product over an index, a definite integral, a set-builder or a function definition), and the innermost binder of a symbol's name wins, as structs' `bindingAt` works out.
_Avoid_: Scope, owner, declaration

**Bound name**:
A name that a binder around it has as its variable: the index of a sum or product in its body, or the variable of an integral in its integrand. It's read as a symbol whatever the context says, so `i` in `∑_{i=1}^n i²` isn't the imaginary unit, and the `i` after the binder is again. The binder's parselet sets it before it parses the body, looking ahead where the name is written after, as in `∫ i di`. An integral's is a bound name even where structs doesn't count it as a binder, when it's indefinite.
_Avoid_: Declared variable (that's the context's, for the whole input)

**Differential**:
The `dx` that ends an integral: a `d` and one letter, its variable, not part of a longer function name, and with no script on the letter. It may also end a fraction's numerator (`∫ dx/x`, `∫ x dx/(x²+1)` as fractions), but not when the denominator is a differential too, as in the derivative `dy/dx`. An integral reaches from its sign to its differential, across `+` and `−` (`∫ x² + 1 dx` is the integral of `x² + 1`), and stops there: what follows multiplies the integral. Written first (`∫ dx e^(−x²)`), its integrand is the product after it, up to a `+`, `−` or another `∫`. Of the differentials in one product the rightmost wins, so `∫ d dt` integrates the symbol `d`; integrals nest from the inside out, each open integral keeping one differential, so in `∫∫ xy dx dy` the inner takes `dx`. Found by looking ahead along the strand, then parsed up to with `parseRight`'s `end`.
_Avoid_: Infinitesimal, `dx` term
