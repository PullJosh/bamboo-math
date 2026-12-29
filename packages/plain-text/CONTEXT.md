# Plain Text

Plain text as a flat format (root ADR 0006): it reads math such as `(x+1)/2` into beads and writes beads as plain text. `plainText()` has every built-in piece, and `plainText([defaultPlainText({ … }), …])` chooses them. The beads it reads are the ones the input would hold had someone typed the same math, and `parseStructs` from `strands` reads those into structs, so what the math means is decided once, by the strands parselets (root ADR 0001). Every range in what `read` returns counts characters of the text.

Each construct is a piece in `src/pieces/`, with its parselet, its writer and the words it reads. A piece of an author's own is made the same way, with `definePlainTextPiece` and the helpers on the package's entry. Two things are the format's, so no writer handles them (`src/format.ts`): the parentheses that keep a bead apart from its neighbors, and the space between names or operators that would run together.

It writes ASCII, in AsciiMath's spellings (root ADR 0003). It reads what it writes, and what people write by hand, which has fewer parentheses. It reads leniently: a bracket with no partner, or an operator with nothing beside it, is a character like any other. Only a slash, `^` or `_` with nothing after it doesn't read.

## Rules

- **A slash takes a whole product before it and one operand after it.** `2x/3` is one fraction, and `1/2x` is ½x. A function's call is one operand, so `1/sin(x)` has it all below the bar.
- **Parentheses that only group are dropped**: around a fraction's parts, a script or a root's contents, and around a fraction beside a factor, as in `(1/2)x`. After a letter or number they stay, since `f(1/2)` may be a call.
- **Words are read only where they stand alone** (`pi`, `sum`), except functions and roots, which are found in a run of letters (`2sqrt2`). A piece says which for each of its words.
- **Raised and lowered characters are scripts**: `x²` is `x^2`, and `x₁` is `x_1`. A run of them is one script, and says just what's written, so `f⁽ⁿ⁾` keeps its parentheses. Likewise `√` is `sqrt`.
- **A character that stands for more is read as what it stands for**: `½` is a fraction, `∛x` a root with its index, `∑` and `∫` the beads, `″` two primes, and an italic `𝑥` the letter. Only where there's one sensible reading: a bold `𝐱` and a `ϕ` stay, since they can differ from `x` and `φ`, and an en dash stays, since it can mean a range.
- **`+-` is ±**, as AsciiMath reads it. `+ -` with a space is a plus and a minus.

## Language

**Token**:
One item of plain text: a number, a word, a run of raised or lowered characters, or one symbol. Each keeps its character offsets and whether whitespace came before it.
_Avoid_: Lexeme, char (a char bead is a bead)

**Word**:
Letters that a piece reads as one thing, such as `pi`, `sqrt` or `sin`. Letters that aren't one are read separately.
_Avoid_: Name (a name is a function or symbol the grammar knows), keyword

**Closed**:
Written so that nothing beside it can split it, as `x`, `12.5` and `sqrt(x+1)` are but `1/2` isn't. A bead that isn't closed gets parentheses where it would run into its neighbors.
_Avoid_: Atomic

**Partner**:
The token that closes the bracket or bar a token opens, or opens the one it closes. Only brackets and bars with a partner group what's between them.
_Avoid_: Match

**Group**:
Brackets or bars that are partners, with what's between them.
