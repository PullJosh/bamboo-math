# LaTeX

LaTeX as a flat format (root ADR 0006): it reads LaTeX math into beads and writes beads as LaTeX. `latex()` has every built-in piece, and `latex([defaultLatex({ … }), …])` chooses them. The beads it reads are the ones the input would hold had someone typed the same math, and `parseStructs` from `strands` reads those into structs, so what the math means is decided once, by the strands parselets (root ADR 0001). Every range in what `read` returns counts characters of the text.

Each construct is a piece in `src/pieces/`, with its parselet, its writer and a table of LaTeX that round-trips. A piece of an author's own is made the same way, with `defineLatexPiece` and the helpers in `src/reading.ts` that are on the package's entry. Two things are the format's, so no writer handles them (`src/format.ts`): the names it's given, found in runs of letters, and the space between a command and a letter after it.

## Language

**Token**:
One item of LaTeX source: a command such as `\frac` or `\{`, or one other character. Whitespace, comments, spacing commands such as `\,`, style commands such as `\displaystyle`, and sizing commands such as `\left` are dropped by the tokenizer. Each token keeps its character offsets, which is how the format turns the parse's ranges into ranges of the text.
_Avoid_: Lexeme, char (a char bead is a bead)

**Command**:
A backslash and the letters after it, or a backslash and one other character: `\frac`, `\alpha`, `\{`, `\\`.
_Avoid_: Macro, control sequence

**Symbol**:
A token that writes char beads, with the characters it writes: `\times` writes `×`, `-` writes `−` (as the input types it), and `\sin` writes `sin`. Any other character that isn't LaTeX syntax writes itself. The symbols piece's options add to them, for reading only.
_Avoid_: Glyph

**Group**:
A `{…}` with no backslash. It only groups, so it writes the beads inside it and none of its own: `{x+1}` writes the same beads as `x+1`.
_Avoid_: Braces (`\{…\}` writes brace chars)

**Argument**:
What a command or script takes, read as LaTeX reads it: a group, or else the single token after it. So `x^23` puts only the 2 in the superscript, and `\frac12` is ½.

**Awaited closer**:
The `}` or `]` that the group or optional argument being read is waiting for, as in `\sqrt[3]{x}` after the 3. A parselet that takes any character checks `isAwaitedCloser` and leaves it; other parselets don't need to.
