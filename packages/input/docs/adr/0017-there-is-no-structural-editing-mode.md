# There is no structural editing mode

- **Status:** Accepted (provisional until tested with blind users)
- **Date:** 2026-10-13

The input has one editing mode: caret editing. We considered a second, structural editing mode, like exploring math in MathCAT. It selects one bead at a time: Left and Right move between beads, Down goes into a bead's slots and Up goes back out. It was meant mainly for screen reader users, who can't see the shape of the math. We decided against it. Screen reader users get around with review commands, announcements, Tab to the next empty slot, and `arrowMovementStyle: "reading-order"` (ADR 0014).

The strongest case for the mode was skimming a long expression. Checking the third term of 3/(x+1) + 5/(x−2) − 7/(x²+4) = 0 takes about 17 Right presses in caret editing, each announcing one character or boundary. A structural mode takes about 6, each announcing a whole term, and the gap grows with the size of the expression. That advantage comes from moving one whole bead at a time and announcing each bead whole, not from having a separate mode. Caret editing can get both, for example with a modifier+arrow that skips past a whole bead.

## Considered options

- **A separate explore mode, entered and left with a key**, as MathCAT does: rejected because users have to learn a mode switch and more keys, and can lose track of which mode they're in. It also can't be left with Escape, because NVDA uses Escape to return to browse mode. What only a mode gives is Up stepping out to the enclosing bead on a plain key, and a single selected bead to act on.
- **One blended mode**, with structural moves added to caret editing on their own keys: not needed as a whole. Moving past a whole bead may still be added to caret editing on its own.

## Consequences

- Moving one whole bead at a time, with the bead announced whole, is still open as a caret-editing key.
- "Where am I" is the only way to hear which beads the caret is nested in. Users can't step out to an enclosing bead and act there without moving the caret out themselves.
- User testing should check:
  - whether blind users can check and fix long, nested expressions without getting lost or worn out by moving one character at a time
  - whether "where am I" keeps them oriented
  - whether a key that skips a whole bead closes the gap
