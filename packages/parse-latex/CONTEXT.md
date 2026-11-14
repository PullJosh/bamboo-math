# Parse LaTeX

Parselets that read LaTeX math into beads, run by the `parse` core. `defineLatexParselets(options)` returns the parselets to pass to `parse`, along with tokens from `tokenizeLatex`. The result is a strand: the beads the input would hold had someone typed the same math. `parseStructs` from `strands` then reads that strand into structs, so what the math means is decided once, by the strands parselets (see `docs/adr/0001-one-parser-core-and-a-package-per-way-of-writing.md`).

## Language

**Token**:
One item of LaTeX source: a command such as `\frac` or `\{`, or one other character. Whitespace, comments, spacing commands such as `\,`, style commands such as `\displaystyle`, and sizing commands such as `\left` are dropped by `tokenizeLatex`. Each token keeps its character offsets, so a source range maps back to the text with `textRangeOf`.
_Avoid_: Lexeme, char (a char bead is a bead)

**Command**:
A backslash and the letters after it, or a backslash and one other character: `\frac`, `\alpha`, `\{`, `\\`.
_Avoid_: Macro, control sequence

**Symbol**:
A token that writes char beads, with the characters it writes: `\times` writes `×`, `-` writes `−` (as the input types it), and `\sin` writes `sin`. Any other character that isn't LaTeX syntax writes itself. The `symbols` option adds to them.
_Avoid_: Glyph

**Group**:
A `{…}` with no backslash. It only groups, so it writes the beads inside it and none of its own: `{x+1}` writes the same beads as `x+1`.
_Avoid_: Braces (`\{…\}` writes brace chars)

**Argument**:
What a command or script takes, read as LaTeX reads it: a group, or else the single token after it. So `x^23` puts only the 2 in the superscript, and `\frac12` is ½.
