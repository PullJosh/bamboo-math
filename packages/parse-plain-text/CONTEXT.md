# Parse Plain Text

Reads math written as plain text into beads. Its one export, `parsePlainText(text)`, tokenizes the text and runs its own parselets with the `parse` core. The result is parse's `ParseResult<Strand>`: the beads the input would hold had someone typed the same math. Every range in it counts characters of `text`, with `path` always `[]`. `parseStructs` from `strands` then reads that strand into structs, so what the math means is decided once, by the strands parselets (see `docs/adr/0001-one-parser-core-and-a-package-per-way-of-writing.md`).

It reads what strands' `serializePlainText` writes (AsciiMath's spellings, root ADR 0003), and what people write by hand, which has fewer parentheses. It reads leniently: a bracket with no partner, or an operator with nothing beside it, is a character like any other. Only a slash, `^` or `_` with nothing after it doesn't read.

## Rules

- **A slash takes a whole product before it and one operand after it.** `2x/3` is one fraction, and `1/2x` is ½x. A function's call is one operand, so `1/sin(x)` has it all below the bar.
- **Parentheses that only group are dropped**: around a fraction's parts, a script or a root's contents, and around a fraction beside a factor, as in `(1/2)x`. After a letter or number they stay, since `f(1/2)` may be a call.
- **Names are read only where they stand alone** (`pi`, `sum`), except functions and roots, which are found in a run of letters (`2sqrt2`).
- **Raised and lowered characters are scripts**: `x²` is `x^2`, and `x₁` is `x_1`. A run of them is one script, and says just what's written, so `f⁽ⁿ⁾` keeps its parentheses. Likewise `√` is `sqrt`.
- **A character that stands for more is read as what it stands for**: `½` is a fraction, `∛x` a root with its index, `∑` and `∫` the beads, `″` two primes, and an italic `𝑥` the letter. Only where there's one sensible reading: a bold `𝐱` and a `ϕ` stay, since they can differ from `x` and `φ`, and an en dash stays, since it can mean a range.
- **`+-` is ±**, as AsciiMath reads it. `+ -` with a space is a plus and a minus.

## Language

**Token**:
One item of plain text: a number, a known word, a run of raised or lowered characters, or one symbol. Each keeps its character offsets and whether whitespace came before it.
_Avoid_: Lexeme, char (a char bead is a bead)

**Partner**:
The token that closes the bracket or bar a token opens, or opens the one it closes. Only brackets and bars with a partner group what's between them.
_Avoid_: Match

**Group**:
Brackets or bars that are partners, with what's between them.
