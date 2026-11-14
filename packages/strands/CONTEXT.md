# Strands

The contents of an input, as plain data: nested strands of typed beads, and the bead types that define them. Also what beads mean as math: parselets that turn beads into structs. Like the plaintext and latex packages, it owns the conversions to and from its own way of writing math. Editing beads is the input package's job.

## Language

**Strand**:
An ordered list of beads.
_Avoid_: Row, sequence, list, expression

**Root strand**:
The one strand that is not inside any slot; it holds the entire contents.
_Avoid_: Document, top level, root node

**Bead**:
An item in a strand. Every bead has a bead type and may contain slots.
_Avoid_: Node, atom, element, token

**Bead type**:
The definition of a kind of bead: the properties its beads carry and the slots they contain, arranged in a layout.
_Avoid_: Node type, kind, component

**Slot**:
A space within a bead that contains exactly one nested strand. A bead has every required slot its bead type declares; an optional slot may be present or absent, and a present slot may hold an empty strand.
_Avoid_: Child, field, argument, hole

**Slot array**:
A named, repeating group of slots within a bead, such as the cells of a matrix or the cases of a piecewise function. How many slots it holds is part of the bead's contents, not its properties.
_Avoid_: Slot list, repeated slot

**Layout**:
The logical arrangement of a bead type's slots and slot arrays into rows, columns, and grids, and the order they are read in. Editing behavior such as keyboard navigation is derived from it; it does not describe how the bead is drawn.
_Avoid_: Template, structure

**Position**:
A gap before, between, or after the beads of one strand, anywhere in the contents.
_Avoid_: Caret position, point, offset

**Function name**:
Letters that name a known function, such as `sin` in `sinx`. Parsing and the input's speech find them from one shared list, anywhere in a run of letters, the longest first. A name an input reads aloud beyond that list, such as `sinh`, is only read aloud: parsing reads its letters as symbols. A multi-letter symbol name declared to the letter parselet, such as `cost`, wins over a function name in both.
_Avoid_: Keyword, operator name
