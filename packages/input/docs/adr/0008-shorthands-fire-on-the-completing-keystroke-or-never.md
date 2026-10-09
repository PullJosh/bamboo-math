# Shorthands fire on the completing keystroke or never

- **Status:** Accepted
- **Date:** 2026-10-09

A shorthand is replaced the moment the user types the bead that completes it, and never later. When two shorthands overlap, the input could wait for the next keystroke to see which one the user means, but then a shorthand at the end of the input would sit unconverted until the user typed something else. So we don't wait. A shorthand whose completed match could still be the start of a longer shorthand is held back, so "psi" doesn't fire while the user is typing "epsilon". If the user then types something that rules out the longer shorthand, the held-back one does not fire late. When several shorthands complete on the same keystroke, as "eta" and "theta" do, the longest wins. A shorthand that is a prefix of another, such as "inf" and "infinity", could never fire, so a config that holds both throws.

## Considered options

- **Deferring a shorthand while a longer one is possible, then firing it late**: rejected because the user can't tell from the screen whether their letters are about to change.
- **Firing only at a word boundary**, so "pi" doesn't fire inside "pin": rejected so that shorthands work right after other letters, as in "2pi" or "xsqrt".

## Consequences

- "epsix" stays as plain letters. To get eψ, the user types "psi" first and then inserts "e" before it.
- Shorthands that match with a function are left out of the overlap checks, so they are never held back and never cause the config to throw.
