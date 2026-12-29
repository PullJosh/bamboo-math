# UEB

Unified English Braille's math as a flat format (root ADR 0006): it reads UEB such as `⠼⠁⠌⠃` into beads and writes beads as UEB. `ueb()` has every built-in piece, and `ueb([defaultUeb({ … }), …])` chooses them. What it writes follows the Guidelines for Technical Material as `docs/research/nemeth-ueb-rules.md` sets them out, and root ADR 0007 where they leave a choice.

Each construct is a piece in `src/pieces/`, with its parselet and its writer. As in [Nemeth](../nemeth/CONTEXT.md), writers give parts (`src/parts.ts`), and the format turns them all into cells at the end. What depends on the surroundings here is where a number is still going on, whether a slot is one item, and whether a letter is beside a function's name.

It writes one form, and reads every form with only one possible meaning.

## Rules

- **Everything is grade 1**, with no indicators to say so. `;`, `;;` and `;;;` read as nothing. We write `;` only to keep two things apart: a number and a letter from a to j, as in `#b;a`, or two symbols that would read as another.
- **An indicator applies to one item.** Anything longer has grouping: `x9<n"6#a>`.
- **No spaces around signs of comparison.** Print has them and they're read, but in a row a space ends an entry.
- **Cases directly inside a row of a system or cases read as more rows.** `src/round-trip.test.ts` lists this and everything else that comes back changed.

## Language

**Item**:
What an indicator such as a superscript's applies to: a whole number, a fraction, a radical, what's between brackets, or a single symbol. The guidelines' name.
_Avoid_: Operand, group

**Grouping**:
The indicators `<` and `>` around something longer than an item. They aren't brackets, and nothing in the beads says they were there.
_Avoid_: Brackets, parentheses

**Numeric mode**:
From `#` for as long as cells can go on with the number. The letters a to j are digits in it.

**Part**:
What a UEB writer gives: cells that are written as they are, or a mark such as a fraction or a number, whose cells depend on what's around it.
_Avoid_: Token (that's a cell that was read)

**Place**:
What kind of slot is being read, where some cells mean something else. A space ends a grid's entry, and only there.
