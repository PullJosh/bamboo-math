# Shift moves never take the head into beads off the anchor's path

- **Status:** Accepted, extended by ADR 0006
- **Date:** 2026-10-06

A range always lies in one strand, so once the head goes into a bead that the anchor isn't in, the range covers that whole bead, and moving the head around inside it changes nothing the user can see. So with Shift held, the head only goes into beads on the anchor's path. Left and Right step over any other bead in one press, and Up and Down only land on gaps that don't go into such a bead. The head can still go into the beads that hold the anchor, so a selection that starts inside a slot can grow outward and come back.

## Considered options

- **Moving the head by the caret rules unchanged**: rejected because getting past a bead takes one press per gap inside it, and every press after the first changes nothing on screen.

## Consequences

- Shift+Right steps over a bead that Right without Shift would go into, so Shift and plain moves can leave the head in different places.
