# Braille

Math in braille as two flat formats (root ADR 0006), Nemeth and Unified English Braille (UEB). Each reads its braille into beads and writes beads as braille: ½ is `⠹⠂⠌⠆⠼` in Nemeth and `⠼⠁⠌⠃` in UEB. `nemeth()` and `ueb()` have every built-in piece, and `nemeth([defaultNemeth({ … }), …])` and `ueb([defaultUeb({ … }), …])` choose them. What they write follows the code books as `docs/research/nemeth-ueb-rules.md` sets them out, and root ADR 0007 where the books leave a choice.

- `src/nemeth/` and `src/ueb/` are the formats. Neither imports from the other.
- `src/shared/` is what they have in common: the two spellings of braille cells, and tables of which cells a character is written with.

In both, each construct is a piece in `pieces/`, with its parselet and its writer. Writers give parts (`parts.ts`), not text, and the format turns them all into cells at once at the end, since cells depend on what's around them. Each format writes one form, and reads every form with only one possible meaning.

Code here says cells in Braille ASCII, since `?1/2#` can be read and typed in an editor and `⠹⠂⠌⠆⠼` can't. The formats write Unicode braille. Every function that takes cells to look for takes them in lowercase Braille ASCII.

## Nemeth

Reading and writing each have one hard part:

- **Writing** needs to know what's around a symbol: the level it's at, whether a numeral starts there, whether a space belongs. A writer never writes a level indicator, a numeric indicator or the space around a comparison sign.
- **Reading** needs to know what's being read, since a cell's meaning depends on it. `src/nemeth/reading.ts` keeps the level and the place (a numerator, a grid's entry) as scopes, and asks what the cells next to it are.

Where spaces decide between two meanings, as in `⠨⠅` for = or κ, they count. Everywhere else they don't.

Rules:

- **Level indicators are absolute.** `^^` is the superscript of a superscript, wherever the text was before. A space before a comparison sign returns to the baseline, and the one after a function's name keeps the name's level.
- **A numeral right after a letter or function name is its subscript**: `x1` is x₁, and `x"1` is x times 1.
- **Braille can't always tell rows apart.** A system or cases inside a row of another, unless it's first in the row, reads as more rows. `src/nemeth/round-trip.test.ts` lists this and everything else that comes back changed.

## UEB

What depends on the surroundings here is where a number is still going on, whether a slot is one item, and whether a letter is beside a function's name.

Rules:

- **Everything is grade 1**, with no indicators to say so. `;`, `;;` and `;;;` read as nothing. We write `;` only to keep two things apart: a number and a letter from a to j, as in `#b;a`, or two symbols that would read as another.
- **An indicator applies to one item.** Anything longer has grouping: `x9<n"6#a>`.
- **No spaces around signs of comparison.** Print has them and they're read, but in a row a space ends an entry.
- **Cases directly inside a row of a system or cases read as more rows.** `src/ueb/round-trip.test.ts` lists this and everything else that comes back changed.

## Language

### Both

**Cell**:
One braille character of six dots, or eight. Always one character of text, in either spelling, so an offset in one is the same offset in the other.
_Avoid_: Letter, dot pattern

**Unicode braille**:
Cells as the characters U+2800 to U+28FF, such as `⠹`. What the formats write, and what a braille display shows as the same dots whatever its settings are.

**Braille ASCII**:
Cells as the 64 ASCII characters that braille embossers and older software use, such as `?` for `⠹`. It has no eight-dot cells. Capital and small letters are the same cell.
_Avoid_: BRF (a file format that uses it), computer braille

**Run together**:
Of two symbols, to give different symbols when their cells are read one after the other. `symbols.runTogether` finds these, so that a format can keep them apart.

**Part**:
What a writer gives: cells that are written as they are, or a mark, such as a fraction, whose cells depend on what's around it. Each format has its own marks.
_Avoid_: Token (that's a cell that was read)

**Place**:
What kind of slot is being read, where some cells mean something else. A space ends a grid's entry, and in Nemeth the line of a fraction ends a numerator.

### Nemeth

**Level**:
Where text stands, above or below the baseline: `""` for the baseline, `"^"` for a superscript, `"^;"` for its subscript. Written as the indicators that go there.
_Avoid_: Depth, script

**Modified expression**:
A sign with something directly under or over it, as in `".,s%i<n]`. The code book's name.
_Avoid_: Limits (those are the slots)

### UEB

**Item**:
What an indicator such as a superscript's applies to: a whole number, a fraction, a radical, what's between brackets, or a single symbol. The guidelines' name.
_Avoid_: Operand, group

**Grouping**:
The indicators `<` and `>` around something longer than an item. They aren't brackets, and nothing in the beads says they were there.
_Avoid_: Brackets, parentheses

**Numeric mode**:
From `#` for as long as cells can go on with the number. The letters a to j are digits in it.
