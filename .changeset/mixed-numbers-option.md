---
"@bamboo-math/strands": patch
"@bamboo-math/input": patch
---

Mixed numbers can be turned off in the grammar: with `defaultGrammar({ numbers: { mixedNumbers: false } })`, 3½ is 3 times ½. Inputs with that grammar read it aloud as a number and a fraction, without "and", and `writeStrand` writes a mixed number as an improper fraction, 7/2.
