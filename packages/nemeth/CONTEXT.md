# Nemeth

The Nemeth braille code as a flat format (root ADR 0006): it reads Nemeth such as `⠹⠂⠌⠆⠼` into beads and writes beads as Nemeth. `nemeth()` has every built-in piece, and `nemeth([defaultNemeth({ … }), …])` chooses them. What it writes follows the code book as `docs/research/nemeth-ueb-rules.md` sets it out, and root ADR 0007 where the book leaves a choice.

Each construct is a piece in `src/pieces/`, with its parselet and its writer. Reading and writing each have one hard part:

- **Writing** needs to know what's around a symbol: the level it's at, whether a numeral starts there, whether a space belongs. So writers give parts (`src/parts.ts`), not text, and the format turns them all into cells at once at the end. A writer never writes a level indicator, a numeric indicator or the space around a comparison sign.
- **Reading** needs to know what's being read, since a cell's meaning depends on it. `src/reading.ts` keeps the level and the place (a numerator, a grid's entry) as scopes, and asks what the cells next to it are.

It writes one form, and reads every form with only one possible meaning. Where spaces decide between two meanings, as in `⠨⠅` for = or κ, they count. Everywhere else they don't.

## Rules

- **Level indicators are absolute.** `^^` is the superscript of a superscript, wherever the text was before. A space before a comparison sign returns to the baseline, and the one after a function's name keeps the name's level.
- **A numeral right after a letter or function name is its subscript**: `x1` is x₁, and `x"1` is x times 1.
- **Braille can't always tell rows apart.** A system or cases inside a row of another, unless it's first in the row, reads as more rows. `src/round-trip.test.ts` lists this and everything else that comes back changed.

## Language

**Level**:
Where text stands, above or below the baseline: `""` for the baseline, `"^"` for a superscript, `"^;"` for its subscript. Written as the indicators that go there.
_Avoid_: Depth, script

**Part**:
What a Nemeth writer gives: cells that are written as they are, or a mark such as a fraction or a comparison sign, whose cells depend on what's around it.
_Avoid_: Token (that's a cell that was read)

**Place**:
What kind of slot is being read, where some cells mean something else. The line of a fraction ends a numerator, and a space ends a grid's entry.

**Modified expression**:
A sign with something directly under or over it, as in `".,s%i<n]`. The code book's name.
_Avoid_: Limits (those are the slots)
