# Plugins edit through overlays, and drags re-run from the start

- **Status:** Accepted
- **Date:** 2026-11-23

Plugins need to put things on the page that the pointer can edit the contents with: a handle in a matrix's corner that drags it to more or fewer rows and columns, and a mode where a number can be dragged left and right to change its value, as in Blender, over all of the beads it's written with. The graphing calculator's sliders edit the contents from outside the input the same way, and fake it today: each tick undoes the last one with `tx.undo()` and writes again, the number is found by searching for the first `=`, and the user's selection is moved.

A plugin now gives **overlays**: `overlays: (view) => Overlay[]`, a pure function of `{ state, parsed, config, preferences, focused, drag }`, run again after every draw. An overlay is anchored with `at` to a bead or a strand range, and the input draws it as one box over the rectangle it measures there, as it measures a strand range's highlight (ADR 0026), above the math. Its children are plain data, as a bead renderer's are. Parts of it are **pointer targets**, with `click(tx, c)`, `drag: { threshold?, lockPointer?, move(tx, d) }`, or both:

```ts
overlays: ({ state, config }) =>
  matricesIn(state.root, config).map(({ path, index, rows, cols }) => ({
    at: { path, index },
    key: JSON.stringify([path, index]),
    children: [
      {
        class: "math-matrix-resize",
        drag: {
          threshold: 0,
          move: (tx, { dx, dy, box }) =>
            tx.resizeGrid(
              { path, bead: index, array: "cells" },
              sizeAfter({ rows, cols }, box, dx, dy),
            ),
        },
      },
    ],
  })),
```

- **A drag is one transaction, re-run from its start.** On every move the input throws the draft away and calls `move` again on the state from when the drag began, with the total `dx` and `dy`, the anchor's `box` measured at the press, `locked` and the modifier keys. So a path found when the overlay was made stays right for the whole drag, however much the drag's own edits change the contents, and shrinking a matrix and growing it again in one drag brings the cells' contents back. Pressing or releasing a modifier calls `move` again. Release commits the last move as one undo step with one announcement, and an `announce` in `move` is said only if that move is committed. Escape cancels the drag, as does losing the pointer lock, which the browser takes back on Escape before the page sees the key.
- **A click is one transaction.** It runs on a release before the pointer passes the drag's `threshold` (3px by default), or on any release for a target with no `drag`. A click that takes no action passes through to the math beneath, as a key press no key handler takes is passed on (ADR 0019), so a press on a number in scrub mode still places the caret. A target with no `click` passes every click through.
- **`lockPointer`** locks the pointer if it can, so the cursor disappears and comes back where the drag began. Where it can't, as on iOS or in an iframe without `allow-pointer-lock`, the input hides the cursor and tracks the pointer with pointer capture instead, and `move` gets the same `dx` either way.
- **Floating parts** (`float: true`) aren't clipped by the input, which scrolls and so clips what it holds. The input puts them in a popover in the overlay's box, drawn in the top layer and placed over the box's place on the screen, so their CSS places them against the box as it would any part, and they stay in the input for events, CSS and `contains`. They're placed again when the page scrolls or is resized, and still drawn where the box is scrolled out of the input's view. A matrix's size, shown beside its handle while it's dragged, floats. A floating part can be `position: fixed` to be placed by CSS anchor positioning against a part that isn't floating: the size is anchored to the handle, on the side `matrixResizing`'s `sizeLabel` option says, and with `position-visibility: always` it stays in sight for the whole drag, even while the handle is scrolled out of view. The handle itself doesn't float: like the math, it's clipped where the input scrolls, at its sides, and a matrix's vertical margin leaves room for it below.
- **Hover and looks are CSS.** The input sets `data-hovered` on an overlay's box while the pointer is in it or in one of its pointer targets, and `data-dragging` on the box, the target and the input's root during a drag. During a drag, a layer over the page keeps the target's cursor wherever the pointer goes, or hides it for `lockPointer`. The plugin's stylesheet draws everything else (ADR 0029). Pointer targets take mouse, pen and touch, with `touch-action: none`.
- **Two new actions** work in any transaction: `tx.replaceRange(range, beads)`, which leaves positions before the range where they are, shifts those after it in its strand, and moves those inside it to the end of the replacement; and `tx.resizeGrid({ path, bead, array }, { rows, cols })`, which adds and removes at the bottom and right within the grid's limits, removes cells whatever they hold, and moves a caret in a removed cell to the end of the nearest kept one.
- **Replacing a parsed node** is `tx.replaceNode(structsPath, beads, { root?, flipOperator? })`. Replacing a node's beads with others can change what the contents mean around them: a −3 written in place of the 2 of `2^x` reads as `−3^x`, the negation of a power. So `replaceNode` parses each way of writing the beads and keeps the first whose parse is the intended struct, the old one with the node replaced by what the beads parse to alone, compared ignoring style: with `flipOperator`, folding the sign into the `+` or `−` before the node (`2+3` with −1 is `2−1`, and `2−3`, whose −3 takes its `−`, with 1 is `2+1`); then the beads as they are; then the beads in round brackets (`(−3)^x`). A node already in brackets has what's inside them replaced. If none parses as intended, it takes no action. It edits beads, never the struct: the struct is worked out from the beads, which keep what the user wrote, and the parser stays the one thing that knows precedence. Because drags re-run from the start, brackets it adds go away again when they're no longer needed. `scrubbableDecimals` and the graphing calculator's sliders write their numbers with it.
- **Code on the page holds a transaction** with `input.hold()`, which gives `update(body)`, `commit()` and `cancel()`. Each `update` re-runs from the start, as a drag's moves do, and it's one undo step. Any other edit commits it first, and setting `value` or `state` from code cancels it. A drag in the input is a held transaction the input drives, so overlays use nothing code on the page can't.
- **What overlays see of a drag.** `view.drag` is `{ plugin, key, dx, dy }`: the plugin whose target is dragged, the `key` of its overlay, and how far the pointer has moved, so an overlay can show feedback such as the matrix's new size. An overlay's `key` also keeps its elements from one draw to the next.
- **Listeners hear held states.** `input` and `selectionchange` listeners get a second argument, `{ held }`: `true` for each drawn move of a drag or update of a held transaction, and `false` once when it's committed or cancelled. A graph redraws on all of them, and saving waits for `held: false`.
- **Options stay live through `setPlugins`.** Changing a plugin's options rebuilds the plugin list, which keeps the contents, selection and history; a plugin is turned off by leaving it out, and `false`, `null` and `undefined` in the list are skipped. A drag survives `setPlugins` unless its plugin is gone.
- **A pointer target is never the only way to make an edit.** Overlays are in the drawn contents, which are hidden from screen readers (ADR 0013), and take no focus, so whatever a target does is also reachable by typing, a key handler or an action.

## Considered options

- **An escape hatch in bead renderers** for elements with listeners, which ADR 0012 anticipated: rejected because a resize handle is editing UI drawn around the math, like the caret and the highlight, which bead renderers never draw; an override of the bead type's `render` would silently drop it; and a number's drag zone spans several beads, so no one renderer could draw it.
- **Separate concepts for handles and for zones over ranges**: rejected for one overlay anchored to a bead or a range, with targets inside it, since the corner handle is a target inside a box over its bead.
- **Each move editing the state the last one left**: rejected because a drag would have to find its number again after its own edits changed its length, and content removed while shrinking would be gone when growing back.
- **`start`, `end` and `cancel` hooks** on drags: rejected because everything they were wanted for is state, which `view.drag` gives overlays, or news of the end, which `held` gives listeners. Hooks would invite side effects in `move`, which is called any number of times and thrown away.
- **Overlay boxes that take the pointer**, so `:hover` works in CSS, with presses that aren't for a target passed to the math beneath: rejected for `data-hovered`, which leaves the beads' own hover and cursor alone and keeps every press on the math a press on the math.
- **An `enabled` option** for plugins that can be turned on and off: rejected because leaving a plugin out of the list already does it, for every plugin.
- **Wheel, context menu, double-click and hover callbacks** on targets: left out until something needs them; each would be another optional key on a target. So are clicks that open something outside the input, which would need state a plugin owns.

## Consequences

- This amends ADR 0012: bead renderers stay plain data with no escape hatch, and what needed one is an overlay. It amends ADR 0024: a pointer gesture on a target can edit the contents, and is still one transaction. It amends ADR 0027: listeners hear held states, marked by `held`.
- Edits no longer cancel a pointer gesture just because they change the contents: a drag's positions are in the contents it began with, which it re-runs from.
- Pointer targets listen for pointer events, for the lock and for pen and touch; the selection gesture on the math still uses mouse events. A press on a target whose drag has a threshold also starts that gesture on the math beneath, as the browser's mousedown follows the pointerdown, and the drag drops it once the threshold is passed; a target with no threshold cancels the pointerdown, so no mousedown follows.
- The graphing calculator's sliders use `input.hold()`, `parsed` and `replaceRange`, and leave the user's selection where it is.
- The `matrixResizing` and `scrubbableDecimals` plugins are built this way, and aren't in `defaults()`; each ships a stylesheet beside it. `scrubbableDecimals` finds numbers through `parsed`, so it needs the input to have a grammar, and shows nothing on a number in a part that doesn't parse, such as inside a matrix with an empty cell.
