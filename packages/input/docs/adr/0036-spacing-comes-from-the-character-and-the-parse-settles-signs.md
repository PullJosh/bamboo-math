# Spacing comes from the character, and the parse settles signs

- **Status:** Accepted
- **Date:** 2026-12-05

Typeset math spaces its symbols by what they are: TeX puts a medium space around a binary operator (`a − b`), a thick one around a relation (`x = 1`), a thin one after punctuation (`1, 2`) and between a function's name and an argument without brackets (`sin x`), and none around a sign (`−x`) or in scripts. The input set everything snug, so `cos y` read as "cosy". But an input isn't finished math: spacing worked out from the whole expression, as KaTeX does, moves what's already typed every time the parse changes, and that's disorienting while typing.

So a symbol's space comes from its character, and the parse only settles what the character can't:

- **The character's class.** A char bead is tagged with its spacing class from its character alone, as `data-spacing`: `binary`, `relation`, `punctuation` or `opening`. The `typing` plugin's char renderer sets it, beside `data-letter`.
- **The space is inside the symbol.** It's padding on both sides of the operator's own box, so it's there before the next bead is typed, the caret after an operator sits where the next bead goes, and nothing typed before it moves. The amounts are TeX's (3, 4 and 5 eighteenths of an em), as `--math-space-thin`, `-medium` and `-thick`, and they're zero in scripts.
- **Signs from the parse, with a fallback.** A `+`, `−`, `±` or `∓` is a sign or an operation by meaning. The `spacing` plugin's styler tags it `data-math-operator="prefix"` or `"infix"` from the parse. Where the contents don't parse, spacing.css decides from the bead to its left: a sign at the start of its strand or after an operator, relation, punctuation or opening bracket, and an operation otherwise. The two agree almost everywhere; they differ only after a function name or a big operator (`sin −x`), and there the change is at the caret.
- **Function arguments from the parse.** The styler tags the first bead of a function's argument written without brackets `data-math-argument-start`, and it gets a thin space before it. It appears as the argument is typed, after what's already there.

This amends ADR 0035, which said a semantic style must not change spacing: the `spacing` plugin's attributes do, and only these. A semantic style still says what a bead is, and the stylesheet decides how far apart that sets it.

## Considered options

- **All spacing from the parse**, as KaTeX: rejected because every half-typed expression that stops parsing would collapse its spacing, and spacing would jump back as it parses again.
- **Spacing from the character alone**, as MathQuill: rejected because `−x` would read `− x`, and `sin x` would stay snug. It's the fallback instead.
- **The space on the bead after the operator**, as a pair rule like TeX's table: rejected because the space would appear only once the next bead was typed, moving it away from the caret.
- **Space only on one side of a relation or operator while it's last in the strand**: rejected because it changes as the next bead is typed.

## Consequences

- An operator's space is part of its box, so a click in the space lands on the operator, and selecting an operator highlights its space.
- Big operators, integrals and limits aren't spaced by this yet; a thin space beside them, as TeX gives, is for their own stylesheets.
- `|` isn't classed, since it opens or closes by meaning; it's set snug.
- A font stylesheet or an app can change the amounts through the three variables.
