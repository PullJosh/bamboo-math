# Input

Customizable math inputs for the browser. The contents of an input are modeled as nested sequences of typed items that a user edits with a caret or by selecting beads.

## Language

### Contents

**Strand**:
An ordered list of beads.
_Avoid_: Row, sequence, list, expression

**Root strand**:
The one strand in an input that is not inside any slot; it holds the input's entire contents.
_Avoid_: Document, top level, root node

**Bead**:
An item in a strand. Every bead has a bead type and may contain slots.
_Avoid_: Node, atom, element, token

**Bead type**:
The definition of a kind of bead: the properties its beads carry, the slots they contain, and how they behave while being edited.
_Avoid_: Node type, kind, component

**Slot**:
A space within a bead that contains exactly one nested strand. A bead has every required slot its bead type declares; an optional slot may be present or absent, and a present slot may hold an empty strand.
_Avoid_: Child, field, argument, hole

**Slot array**:
A named, repeating group of slots within a bead, such as the cells of a matrix or the cases of a piecewise function. How many slots it holds is part of the bead's contents, not its properties.
_Avoid_: Slot list, repeated slot

**Layout**:
The logical arrangement of a bead type's slots and slot arrays into rows, columns, and grids. Editing behavior such as keyboard navigation is derived from it; it does not describe how the bead is drawn.
_Avoid_: Template, structure

### People

**Bead type author**:
Someone who defines a bead type, possibly for use in inputs they will never see.
_Avoid_: Developer, consumer, library user

**Input author**:
Someone who puts an input on a page and configures it, choosing its bead types and editing options.
_Avoid_: Developer, consumer, integrator

**User**:
The person typing into an input.
_Avoid_: End user, student, editor

### Editing

**Editing mode**:
A way of editing an input's contents. Caret editing works like editing text with a caret between beads; structural editing selects one bead at a time and moves through the nesting of beads.
_Avoid_: Interaction mode

**Editing option**:
A choice the input author makes about how editing behaves, such as whether Left and Right move through columns. It applies to every bead type in the input.
_Avoid_: Setting, config, preference

**Caret**:
The position where the user is editing in caret editing: a gap before, between, or after the beads of one strand.
_Avoid_: Cursor, insertion point
