# Bead types serialize themselves to plain text and LaTeX

- **Status:** Accepted
- **Date:** 2026-11-24
- **Superseded in part by:** ADR 0006 (not built yet): writing moves from bead types to format pieces, and the clipboard's formats become configurable
- **Supersedes in part:** ADR 0001's "each of these packages will also write its own form back out"

Copying from an input puts three types on the clipboard: the beads (`application/x-math-beads+json`, lossless), plain text (`text/plain`) and bare LaTeX with no `$$` (`application/x-latex`). To write the last two, **every bead type has a bead serializer for each way of writing**, required by `defineBeadType` in strands, so a bead type with no way to be copied is a type error, and a server can serialize beads without the input. The format packages don't write their own form back out: strands holds the shared rules and character tables, since the format packages depend on it. Overrides can replace a bead type's serializers, as they replace how it's drawn and read aloud.

## Rules

- **Serialize the beads as typed, not the parsed structs.** Copying works on contents that don't parse, which is most of the time while typing, and keeps what the user wrote.
- **Plain text groups by whether text is closed, not by precedence.** A slot that isn't closed is written in parentheses (`(x+1)/2`, `1/(2x)`, `x^(2y)`), and so is a bead that isn't closed when what's beside it would stick to it (`(1/2)x`). This reads the same whether a tool takes `1/2x` as `(1/2)x` or `1/(2x)`, and needs no binding powers from the grammar. LaTeX needs no added grouping: braces do it.
- **Plain text is ASCII**, in AsciiMath's spellings (`*`, `-`, `<=`, `sqrt(x)`, `root(3)(x)`, `pi`, `oo`, Greek letters by name, `[[a,b],[c,d]]`), which calculators and CASes read. A mixed number is written `2 1/3`; an empty slot `()`.
- **LaTeX optionally takes names**, found in runs of letters as the name parselet finds them: the structs context's function names (root ADR 0002), written as `\sin` or `\operatorname{lcm}`, and the grammar's declared symbols, written as `\mathrm{cost}`. Without them, letters stay letters. Brackets are written as typed, without `\left`/`\right`; an empty slot is `{}`.
- **A block is serialized as a bead of its type holding only the copied slots.**
- **Paste** reads the beads, then `application/x-latex` through parse-latex, then `text/plain` through parse-plain-text (amended 2026-12-21; it was pasted as chars). Text that doesn't read whole, or reads into a bead type the input lacks, falls through to the next, and plain text falls back to chars. A slash in plain text takes one operand after it, so `1/2x` pastes as ½x.

## Considered options

- **Serializers in the plaintext and latex packages** (ADR 0001): rejected, so that a bead type can't exist without a way to be copied, and a plugin's bead type brings its serializers with it.
- **Serializers on `defineBead` in the input**: rejected so servers can serialize without the input.
- **Printing the parsed structs with real precedence**: rejected, since it fails on contents that don't parse and loses the user's spelling.
- **MathML in `text/html`**: left out. No app was found that turns it into an equation on paste, and rich editors that prefer `text/html` would likely flatten a fraction into `x+12`, worse than the plain text.
- **LaTeX in `text/plain`**, as Desmos does: rejected; `text/plain` is the only type native apps see, and readable plain text serves more of them.

## Consequences

- Custom types such as `application/x-latex` reach only web pages in the same browser (in Safari, the same origin). Word, Docs and other native apps see only `text/plain`, so it carries most of the interoperability.
