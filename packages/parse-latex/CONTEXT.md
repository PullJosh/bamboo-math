# Parse LaTeX

Reads LaTeX math into beads. Its one export, `parseLatex(text, { symbols })`, tokenizes the text and runs its own LaTeX parselets with the `parse` core. The result is parse's `ParseResult<Strand>`: the beads the input would hold had someone typed the same math. Every range in it (issues, fragments, the source map) counts characters of `text`, with `path` always `[]`, so `text.slice(range.start, range.end)` is the text to highlight. `parseStructs` from `strands` then reads that strand into structs, so what the math means is decided once, by the strands parselets (see `docs/adr/0001-one-parser-core-and-a-package-per-way-of-writing.md`).

The tokenizer and the LaTeX parselets are private: there's no LaTeX extension point. The only way to change how LaTeX reads is the `symbols` option.

## Language

**Token**:
One item of LaTeX source: a command such as `\frac` or `\{`, or one other character. Whitespace, comments, spacing commands such as `\,`, style commands such as `\displaystyle`, and sizing commands such as `\left` are dropped by the tokenizer. Each token keeps its character offsets, which is how `parseLatex` turns the parse's ranges into ranges of the text.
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
