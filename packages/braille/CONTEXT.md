# Braille

What Bamboo's braille formats share: the two spellings of braille cells, and tables of which cells a character is written with. The codes themselves are in [Nemeth](../nemeth/CONTEXT.md) and [UEB](../ueb/CONTEXT.md).

Code here and in the formats says cells in Braille ASCII, since `?1/2#` can be read and typed in an editor and `⠹⠂⠌⠆⠼` can't. The formats write Unicode braille. Every function that takes cells to look for takes them in lowercase Braille ASCII.

## Language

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
