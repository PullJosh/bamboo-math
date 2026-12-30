# Bead renderers lay out with stack, beside, cells and mark

- **Status:** Accepted
- **Date:** 2026-10-31

A bead renderer lines its bead up with the text around it by choosing a baseline, and the CSS that does this is hard to get right by hand: an inline-block takes its baseline from its last line of text, an inline-grid only from its first item, `contain: layout` hides a part's line, and `vertical-align` does nothing on a grid or flex item (docs/research/css-baseline-features.md). So `@bamboo-math/input/dom` gives bead renderers four helpers that write that CSS for them. Like `h` and `slot`, they return plain element descriptions with published classes (ADR 0012), styled by `base.css`, and the built-in renderers use them as any bead type author would.

- `stack(parts, { baseline, raise?, align? })` puts parts one above another. `baseline` is required: `"centered"` on the math axis, or `{ index, at }` with `at` one of `"baseline"` (that part's line of text), `"above"` or `"below"` (that part's top or bottom edge). The author says where the baseline is, and the helper picks the display and the containment that give it.
- `beside(parts, { baseline? })` puts parts side by side on one shared baseline, or `"centered"`. Marks stretch to the tallest part.
- `cells(parts, { columns, align?, baseline? })` puts parts in a grid whose rows each share a baseline, centred on the math axis unless `baseline` is `"first-row-baseline"`. Each part is placed in its own cell, so an absent optional slot leaves its cell empty.
- `mark(shape, { side? })` draws a mark that fills the space it's given: up and down in `beside`, across in `stack`. A shape is a plain object (`parenShape`, `bracketShape`, `braceShape`, `angleShape`, `barShape`, `radicalShape`, or an author's own), drawn once as the opening version, upright and facing right. `side: "end"` mirrors it, and in a stack it's turned a quarter turn, so a start mark always opens toward what follows it.

`slot(address, { size })` gives a slot the `"script"` or `"fraction"` size. Sizes and the mark thickness are input-wide CSS variables; every other number lives in its own bead's or shape's CSS as `var(--math-<bead>-<thing>, default)`, so a custom bead tunes itself the same way and a font's stylesheet can tune them all.

## Considered options

- **Documenting the CSS and leaving it to authors**: rejected because writing the built-in renderers by hand turned up a trap at almost every step, from SVG aspect ratios to the caret changing a slot's height.
- **New kinds of element description that the drawer interprets**: rejected because they would grow the format that ADR 0012 keeps small, and every future renderer target would have to understand them.
- **Only the baselines CSS gives without extra elements** (the first part's edge, any part's line): rejected in favour of `"above"` and `"below"` on any part, which need one extra element.
- **Raising a nested helper by relative position, or by padding and a negative margin**: rejected because relative position doesn't make room for the raised box, and padding works only for edge baselines and only upward. Measured in Chromium, Firefox and WebKit, only putting the nested helper back in a line of text gets both right.
- **Centring a matrix with the beside around its cells**: rejected as the default, because a text part beside the cells would be lifted off the baseline with them. The cells centre themselves.

## Consequences

- A stack's parts are spaced with padding, never margins or `gap`: an `"above"` baseline is exact only when nothing lies between a part and the one before it, and a `"baseline"` stack is an inline-block, which has no `gap`.
- The helpers sometimes add elements of their own: a `math-stack-edge` around the parts above an `"above"` or `"below"` part (not for `"below"` on the first part), and a `math-line-holder` around a nested helper that has `raise` or `"centered"`. A bead's slots aren't always its direct children, so authors style parts by class, not with child selectors. The pointer only measures beads and slots, so these elements don't change how clicks land (ADR 0024).
- A `"baseline"` stack contains every part except the baseline one, not just those after it, because a stack that is a grid item is read by its first line and one in a line of text by its last.
- If a stack's baseline part is an optional slot that's absent, drawing throws. The renderer branches on `bead.slots` instead.
- The math axis is always half an x-height above the baseline, and isn't a setting.
- The built-in renderers are tested by measuring where they draw, in every engine, rather than by their markup.

## Amendment (2026-11-27): the built-in shapes are no longer exported

Since ADR 0034, marks are named by their character (`mark("(")`), and the built-in shapes are only the input's own drawings for those characters. `parenShape`, `bracketShape`, `braceShape`, `angleShape`, `verticalBarShape`, `doubleVerticalBarShape` and `radicalShape` are no longer exported. A built-in shape is still reachable as `mark(char).mark.shape`. `barShape` stayed exported, since a fraction's bar has no character, until the next amendment. `mark(shape)` still takes an author's own shape.

## Amendment (2026-11-28): `barShape` is no longer exported

Under root ADR 0004, a helper isn't exported only because a built-in uses it, so `barShape` is private too (#221). An author who needs a bar passes `mark` a shape of their own, which is a few lines of plain data; the example on `mark(shape)` is one.
