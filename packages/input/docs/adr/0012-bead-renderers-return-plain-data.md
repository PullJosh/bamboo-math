# Bead renderers return plain data and are passed beside the config

- **Status:** Accepted; superseded in part by ADR 0029, in which bead renderers come with the bead type from `defineBead` rather than beside the config
- **Date:** 2026-10-10
- **Amended:** 2026-11-23 by ADR 0032: no escape hatch; what needs listeners or measuring is an overlay

A bead renderer is a function from a bead to a plain-data description of one element: its tag, attributes, text and children, with markers where the bead's slots go. It doesn't return DOM nodes or framework components, and it's given only the bead, never the selection or focus. The input turns that description into DOM, fills each slot with its strand, and draws everything around the beads itself, such as the caret and the range. Bead renderers are passed to the input as a record keyed by bead type name, beside the input config rather than inside it or on the bead types. `@math-libraries/input/dom` exports the built-in ones, and the input throws if a bead type in the config has none (ADR 0010).

We chose data so that a bead renderer can't take over editing inside its slots, so that the input can redraw a bead only when that bead changes, and so that the same bead renderers work in every framework and could later render on a server. Keeping bead renderers off bead types and out of the config keeps `handleKeyPress` and the rest of the package free of the DOM.

## Considered options

- **Functions that return DOM nodes**, as the playground's debug renderer did: rejected because they can't run on a server and can move or reuse the slot elements the input owns.
- **Framework components**: rejected because they would tie bead types to one framework.
- **A `render` field on the bead type**: rejected because bead types are also used where there's no DOM, and because changing how a built-in bead type is drawn would then mean redefining the bead type.
- **Drawing from the layout when a bead type has no bead renderer**: rejected because the layout doesn't describe how a bead is drawn, and because a missing bead renderer would then go unnoticed.

## Consequences

- A bead renderer can't hold state, listen for events, or measure the page. If a bead type needs that, the format gains an escape hatch.
- Every input names its bead renderers, even when it uses only the built-ins.
