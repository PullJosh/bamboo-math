# How math is written and read in braille

- **Status:** Accepted; every rule here is provisional until braille readers have tested it
- **Date:** 2026-12-29

The Nemeth and UEB formats (ADR 0006) follow the code books wherever they give a rule, as set out in `docs/research/nemeth-ueb-rules.md`. These are the choices the books leave open, or that depend on something a bead doesn't say.

Reading and writing differ on purpose: **we write one form, and read every form with only one possible meaning.**

## Rules

| Topic          | Written                                                                                                                                           | Also read                                               |
| -------------- | ------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------- |
| Grids          | On one line. Each row in its own large brackets, with a space between rows: `@,(#1 #2@,) @,(#3 #4@,)` in Nemeth                                   | MathCAT's `⣍` between rows, and rows on separate lines  |
| Systems, cases | The same, with a large left brace starting each row. A closing brace comes after the last row only if more math follows                           | As above, with or without closing braces                |
| Integrals      | Limits as scripts: `!;a^b"` in Nemeth, `!5a9b` in UEB. Sums, products and limits keep the above-and-below form                                    | Limits above and below                                  |
| UEB grade 1    | The whole field is one grade 1 passage, with no indicators for it                                                                                 | Grade 1 indicators, which change nothing                |
| Empty slots    | Nemeth `=` (⠿), UEB `$#d:` (⠫⠼⠙⠱)                                                                                                                 | Nothing at all. The symbol is never added to typed text |
| Function names | Nemeth: a space after the name and its scripts. UEB: a space only between a name and a Latin letter. The names are the ones every format is given | No space                                                |
| Mixed numbers  | A whole number right before a fraction of only digits is a mixed number: `#3_?1/2_#` in Nemeth                                                    | `#3?1/2#`                                               |

- **Reading doesn't complain about a form it understands.** A missing Nemeth numeric indicator isn't a problem, and neither are missing spaces around a comparison sign, except where the cells would then mean something else: Nemeth's `.k` is = with spaces and κ without, `.1` is > or a decimal, and `"k` is < or a k back on the baseline. Only braille that can't be read, or that could mean two things, is.
- **UEB has no spaces around signs of comparison.** The guidelines allow both. Their own examples mostly have the spaces, but in a grid a space ends an entry.
- **UEB's empty slot ends with `:`**, since the guidelines need it wherever a shape isn't followed by a space.
- **A comma has a space after it**, but not inside a script: `(x, y)`, but `x5<i1j>`.
- **In a row of a Nemeth grid, a space ends the entry.** A function's name or a comparison sign at the end of one gets `"` after it, so that the space isn't its own.
- **Nemeth grids stand on the baseline**, also inside a script, since a space returns to it.
- **Rows inside rows** can't be told from more rows, unless they come first. Nothing marks them, and they read as more rows.
- **Copying gives what the field shows.** UEB math pasted into ordinary UEB text needs its grade 1 indicators added by hand.

## Considered options

- **Grids on separate lines**, as both books lay them out: rejected as messy. It works only when the grid is the last thing in the math. The books put what follows a grid on its _top_ line, so reading it means matching columns, and typing on one line pushes the next out of place. A grid inside a fraction has no such layout at all.
- **Writing `⣍` between rows**: shorter, and a few Nemeth readers chose it, but it needs eight dots, so it can't be typed on a six-dot keyboard or written as Braille ASCII.
- **Integral limits above and below**, as the input draws them: rejected because the UEB guidelines recommend scripts, and readers meet them more often.
- **Starting UEB with a passage indicator**: rejected because every field would start with three cells that say nothing.
- **Leaving empty slots out**: rejected because a reader couldn't tell a gap from a mistake.

## To check with braille readers

- Whether rows in their own brackets are clear, and whether the closing brace after a system, which is our invention, is understood.
- Whether scripts on an integral drawn with limits above and below are confusing.
- Whether UEB readers expect the passage indicator, above all in what they copy.
- Whether `⠿` and `⠫⠼⠙⠱` are understood as "nothing here yet".
- Whether a fraction typed right after a whole number is meant as a mixed number.
