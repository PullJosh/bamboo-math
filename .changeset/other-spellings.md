---
"@bamboo-math/strands": minor
"@bamboo-math/input": minor
"@bamboo-math/input-react": minor
"@bamboo-math/input-svelte": minor
---

A format can have more than one spelling. `respell` in `defineFormat` gives text the spelling the format writes, and a text mode does that as the user types, so typed Braille ASCII shows as Unicode braille. `otherSpelling` is one users can copy the text in: a text mode whose format has it has the key Alt+Shift+O, "Copy as Braille ASCII" in Nemeth. A key handler of your own can do it with `tx.copyOtherSpelling()`.
