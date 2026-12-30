# Input

Customizable math inputs for the browser. The contents of an input are modeled as nested sequences of typed items that a user edits with a caret.

## Language

### Contents

**Input**:
The thing on a page that a user types math into. It has contents, a selection and an undo history.
_Avoid_: Editor, field, widget

Strands, beads, bead types, slots, slot arrays, layouts and positions are defined in the [Strands](../strands/CONTEXT.md) context.

**Bead renderer**:
The definition of how the beads of one bead type are drawn on a page, given only the bead. It places each of the bead's slots but never draws what's around the bead, such as the caret or the highlight.
_Avoid_: View, template, component, node view

**Mark**:
A part of a bead's drawing that is neither text nor a slot, such as a fraction bar, a radical sign or a brace. Marks are always drawn in the color of the text around them, including the range's text color.
_Avoid_: Decoration, glyph, ornament, symbol

**Bracket group**:
A pair the parse reported, with what's between them, drawn together so the brackets grow to it. Only the drawing has groups: in the contents, brackets are chars of their own in a flat strand (ADR 0041).
_Avoid_: Paren bead, bracket pair (a pair may not be drawn grown), fence

**Math axis**:
The line half an x-height above the baseline of the text around a bead, where fraction bars and the middles of matrices sit.
_Avoid_: Center line, middle, axis height

**Math font**:
A font made for setting math, which carries the math data an input can be fitted to, such as STIX Two Math. An input works without one.
_Avoid_: Font kit, math typeface

**Font stylesheet**:
The stylesheet that fits an input to one math font: the font's letters, its own drawings of the marks and big operators, and its spacing. It applies only to the inputs that ask for its font.
_Avoid_: Font theme, font package

**Plugin**:
A bundle of everything one feature of an input's editing needs: bead types with how they're drawn and their structure read aloud, and any shorthands, key handlers, run readers and a mount. An input is made entirely of plugins, the built-in features included. Each has a name unique in the input; a later plugin takes priority over an earlier one. What the contents mean is never a plugin's: it comes from the input's grammar (see [Strands](../strands/CONTEXT.md)), which plugins may read but never define.
_Avoid_: Extension, kit, module, addon

**Preset**:
A plugin made of other plugins, in an order it sets, each of which the input author can turn off or configure through the preset's options.
_Avoid_: Plugin collection, bundle, kit

**Semantic style**:
A look given to beads because of what they mean as math, such as an upright function name or a parameter's color, set as data attributes on the beads' elements and drawn by CSS. It follows the meaning, so it changes when the parse does. It's named apart from any style a user might one day apply to a range by hand.
_Avoid_: Syntax highlighting, highlight, decoration

**Spacing class**:
How a character is spaced, from the character alone: a binary operator, a relation, punctuation or an opening bracket, as TeX classes its symbols. A `+`, `−` or `±` is a sign instead where the parse reads it as one.
_Avoid_: Atom type, math class

**Bead role**:
What part a bead plays among the beads beside it: an operand, an operator, or an opening or closing bracket. It decides how much `/` takes into a numerator. A bead type gives it, but where the grammar reads the bead as an infix operator, the grammar decides (ADR 0042).
_Avoid_: Spacing class (how a character is spaced), kind, category

**Styler**:
A function a plugin gives that reads an input's parsed contents and says which semantic styles go on which beads. It never changes the contents or how a bead is laid out.
_Avoid_: Highlighter, syntax highlighter, theme

**Mount**:
What a plugin sets up on the page of one input, such as listeners or a menu, for as long as the input has the plugin. It acts for the user through the input's own methods, never through how the input is drawn (ADR 0044).
_Avoid_: Lifecycle, effect, attach

**Override**:
A replacement for how one bead type is drawn or read aloud, given by a later plugin or the input author, that leaves the rest of the bead type as it is.
_Avoid_: Patch, customization

**Extension point**:
A place where the input calls code an author supplies: a plugin, and within it a bead renderer, bead reader, run reader, key handler, shorthand or styler. The built-in features use the same extension points as anyone else's.
_Avoid_: Hook, plugin point

**Extension API**:
Everything an extension point hands to an author's code or lets it call, including the types its signature names. A built-in reaches the input only through it; anything a built-in uses beyond it is a private helper an author could write for themselves.
_Avoid_: Plugin API, internals, public API (the public API is wider: it also holds what apps call)

### People

**Plugin author**:
Someone who writes a plugin, often to publish for inputs they will never see.
_Avoid_: Developer, extension author

**Bead type author**:
Someone who defines a bead type, possibly for use in inputs they will never see.
_Avoid_: Developer, consumer, library user

**Input author**:
Someone who puts an input on a page and configures it, choosing its plugins and overrides.
_Avoid_: Developer, consumer, integrator

**User**:
The person typing into an input.
_Avoid_: End user, student, editor

### Editing

**Caret editing**:
The input's only way of editing its contents, like editing text with a caret between beads. There is no separate structural editing mode that selects one bead at a time and moves through the nesting of beads (ADR 0017).
_Avoid_: Editing mode, interaction mode, structural editing

**Read-only input**:
An input the user can focus, select in and copy from, but whose contents nothing they do changes, like a read-only text field. Code on the page still changes them (ADR 0037).
_Avoid_: Static math, display mode, disabled input

**Static math**:
A strand drawn as an input draws it, but not an input: nothing in it can be focused, selected bead by bead or changed. It's HTML that needs no DOM to make, so a server renders it and the page shows it with no JavaScript, in the size and color of the text around it. Screen readers hear the strand read aloud, and copying gives its plain text (ADR 0040).
_Avoid_: Read-only input, display math, rendered math

**Disabled input**:
An input the user can't focus, select in or change, left out of the tab order and dimmed, like a disabled text field. Code on the page still changes its contents (ADR 0038).
_Avoid_: Inert input, locked input, inactive input

**Chunk**:
One bead, or a run of beads that a run reader reads as one, such as a fraction, "120" or "sin". Which runs of letters are names comes from the grammar and the structs context, so changing the context can re-split them. The chunk keys move the caret past a chunk, select it or delete it, and its reading is announced whole.
_Avoid_: Word, term, token, piece

**Editing option**:
A choice the input author makes about how editing behaves, applying to every bead type in the input. There are none at the moment: arrow movement, Backspace and Delete, and Up and Down to the edges became user preferences, and the platform is a fact passed beside the config, not a choice.
_Avoid_: Setting, config

**User preference**:
A choice the user can make for themselves while using the input, such as verbosity or whether Left and Right follow the layout or reading order. The input author may set its starting value and narrow which values the user can choose from; with only one value left, the user can't change it. Changing one is not an edit, and is never undone.
_Avoid_: Setting, user option, editing option

**Preference store**:
Where the current value of one user preference lives, outside the input: it can be read, changed and watched for changes, by the input and by anything else on the page. Inputs that share a preference store share that preference.
_Avoid_: Preference handler, settings store, provider

**Selection**:
What the user has selected in caret editing: an anchor and a head, each a position. The user moves the head; the anchor stays where the selection began.
_Avoid_: Cursor, highlight

**Anchor**:
The position where a selection began, which stays put while the user extends the selection.

**Head**:
The position of a selection that the user moves.
_Avoid_: Focus, active end

**Range**:
What a selection covers: either a strand range or a slot range. Every selection has exactly one range.
_Avoid_: Selection range, span

**Strand range**:
A range that is a run of gaps and beads in one strand: the smallest such run that contains both the anchor and the head. A bead the anchor or head is nested in is covered whole. Its direction is left to right or right to left, from the anchor to the head in reading order.

**Slot range**:
A range that is a block of slots within one bead, when the anchor and head are in different slots of that bead: the run of children, from the anchor's slot to the head's, in the deepest row, column, grid or slot array of the bead's layout that holds both. A row or column gives a run of its children and a grid a rectangle of its cells; a slot array is covered by whole items. A slot range can cover every slot of the bead, which is different from covering the bead itself: that takes a strand range, with the head outside the bead. Its direction is given for each axis its row, column or grid has: left to right or right to left, top to bottom or bottom to top, from the anchor's slot to the head's.
_Avoid_: Cell range, rectangle

**Block**:
The slots a slot range covers, with their contents and their arrangement, as copied out of a bead.
_Avoid_: Clip, cell range, rectangle

**Caret**:
What the user sees of a selection whose anchor and head are the same position, which is "just a caret": a line at that position. A selection that covers anything shows a highlight instead, never both.
_Avoid_: Cursor, insertion point

**Highlight**:
What the user sees of a range: rectangles drawn behind what it covers, as few as the range's shape allows. A strand range is always one rectangle.
_Avoid_: Selection box, range background

**Overlay**:
Something a plugin draws over the math, covering one bead or range, such as a handle for resizing a matrix or a zone for dragging a number's value. It is drawn by the input where it measures the bead or range to be, never by a bead renderer, and parts of it can take pointer gestures that edit the contents.
_Avoid_: Decoration, widget, handle, adornment

**Pointer target**:
A part of an overlay that the user can click or drag to edit the contents, such as a matrix's resize handle. While a drag moves, its edit is worked out again from the contents as they were when it began, so the whole drag is one transaction and one undo step, and Escape takes it all back. A click is one transaction too; one that takes no action, like a press on a target that only drags, is an ordinary click on the math beneath. A pointer target is never the only way to make an edit.
_Avoid_: Drag target, handle, grip, control, draggable

**Floating part**:
A part of an overlay drawn above the page instead of in the input, so the input's edges don't clip it, as with a matrix's size shown while it's resized. It's still placed against its overlay's box, even where that box is scrolled out of the input's view, and is still part of the input for events and styles.
_Avoid_: Tooltip, popup, portal

**Held transaction**:
A transaction that code on the page keeps open while something outside the input is dragged, such as a slider's thumb: each update works out the edit again from the contents as they were when it began, and it ends when the code commits it or cancels it. Like a drag on a drag target, it is one undo step.
_Avoid_: Live transaction, preview, session

**Reading order**:
The order of positions in an input when its math is written out on one line, the way it is spoken or typed: by bead, then by the order a bead's slots are read, then by gap. A bead's slots aren't always read in the order they're arranged: an integral's lower limit is read before the upper limit above it.
_Avoid_: Layout order, visual order

**Key press**:
One press of a key on a keyboard, physical or on-screen, with the modifiers held. A copy, cut or paste is the key press of Mod+C, Mod+X or Mod+V, and it comes with the clipboard.
_Avoid_: Keyboard event, keystroke

**Key entry**:
One of the keys a key handler listens to, such as Mod+Z, or Alt+Shift+KeyR by the physical key. It can name other keys for a Mac, as the chunk keys do: Ctrl+Right elsewhere, Option+Right on a Mac.
_Avoid_: Keybinding, hotkey

**Pointer gesture**:
One press of a mouse or trackpad button in an input, from the press to the release, with any movement in between and the modifiers held. A click, a drag, a Shift+click and a double-click are each one pointer gesture.
_Avoid_: Mouse event, click handler

**Edit**:
One change to an input's contents, its selection, or both. Moving the selection is an edit too.
_Avoid_: Command, operation

**Transaction**:
Everything one key press, one pointer gesture, or one direct request from code on the page, does to an input: its edits, its announcement, changes to user preferences and content for the clipboard, applied together when it ends. Every edit happens in a transaction; an input author replacing the whole contents from code, as with a controlled value, is not an edit.
_Avoid_: Batch, command, update

**Action**:
One thing a transaction does, such as inserting beads, announcing or changing a user preference. Actions exist only inside a transaction, never on the input itself.
_Avoid_: Command, operation, edit helper

**Key handler**:
A definition that looks at a key press and either ignores it or takes it, taking actions in the key press's transaction. A key press whose key handler takes no action is ignored. An input has an ordered list of key handlers, and the first one that doesn't ignore a key press handles it.
_Avoid_: Keybinding, command, shortcut

**Shortcut**:
A key handler's keys together with the name the help screen lists it under. Only key handlers that describe themselves for the help screen have one.
_Avoid_: Command, hotkey, keybinding

**Shorthand**:
A run of beads, usually characters, that, as soon as the user finishes typing it, is replaced with something else, such as "sqrt" becoming a radical. Undoing the replacement brings back what the user typed.
_Avoid_: Input pattern, autoreplacement, macro, input rule

**Undo step**:
What one undo takes back, restoring the contents and selection from before it: one transaction that changed the contents, or several consecutive typed characters together. Moving the selection is not an undo step, but it ends a run of typing. Replacing a shorthand is always an undo step of its own.
_Avoid_: History entry, checkpoint

### Screen readers

**Announcement**:
What the input tells the user's screen reader to say, such as "fraction, denominator, blank" after the user types a slash. Every edit has a default announcement worked out from what it changed; a key handler can make its own announcement instead, with or without an edit.
_Avoid_: Readout, notification, alert

**Announcer**:
What delivers the input's announcements to the user's screen reader. Each input has its own unless the input author gives one, such as an announcer the rest of their app already uses.
_Avoid_: Announcement channel, notifier

**Bead reader**:
The definition of how the beads of one bead type are read aloud, given only the bead and where it sits: its spoken names, its slots' names, and the words around its slots. It reads one bead on its own; runs of beads are left to run readers.
_Avoid_: Speaker, describer, speech rule

**Run reader**:
A definition that matches a run of beads in one strand and replaces how that run is read, such as a run of digits read as a number or "s i n" read as "sine". It never changes the contents, and never decides what they mean: it finds names with the input's grammar and the function names in its structs context, so a name is read as it's parsed.
_Avoid_: Run rule, heuristic, speech rule

**Script level**:
The level a slot is read at, such as superscript, named from the baseline ("Super Subscript"). A bead reader declares it on a slot; the input says the level words, including "Baseline" on coming back, because they depend on what's around the bead.
_Avoid_: Script depth, nesting level

**Review command**:
A key handler that reads part of the input to the user without editing it, such as read all or where am I.
_Avoid_: Speak command, read command

**Help screen**:
What shows the user the keys they can press in an input and what each one does, and lets them change their user preferences. A key press or something on the page can open it. Each input has its own unless the input author gives one.
_Avoid_: Help dialog, help menu, settings panel

**Verbosity**:
How much an announcement, or a reading of the whole input, says: verbose, brief or superbrief, following MathSpeak's levels.
_Avoid_: Detail level, speech level

### Flat formats

**Flat format**:
A way of writing a strand as one line of text, such as Nemeth, UEB, plain text (`x^2`) or a LaTeX subset, together with how that text is parsed back into beads. Parsing gives only beads, the same structure a user could type, never mathematical meaning. The built-in flat formats are not special: an input author can add their own, such as Typst.
_Avoid_: Serializer, codec, notation, syntax

**Format piece**:
One construct in one flat format: the parselets that read it into beads and the writers that write its beads back. A flat format is made of them, and a plugin can carry them (root ADR 0006).
_Avoid_: Format plugin, serializer

**Editing mode**:
One of the ways a user can edit an input, named and chosen by the input author. An input's modes share its bead types, grammar and contents, and the user can switch between them (ADR 0043). Not HTML's `inputmode`, which picks an on-screen keyboard.
_Avoid_: Input mode, flat editing mode, braille mode

**Rich mode**:
An editing mode in which the user edits the drawn beads with a caret.
_Avoid_: Visual mode, WYSIWYG mode

**Text mode**:
An editing mode in which the user edits the text of one flat format directly, and the input's contents are read from that text. While it lasts, the text is the source and the beads follow it.
_Avoid_: Flat editing mode, source mode, braille mode

**Unread bead**:
A bead holding a part of a text mode's text that couldn't be read, exactly as typed.
_Avoid_: Error bead, invalid bead, raw text
