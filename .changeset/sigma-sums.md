---
"@bamboo-math/structs": minor
"@bamboo-math/strands": minor
"@bamboo-math/compute": minor
"@bamboo-math/input": minor
---

Sums in sigma notation are read: `∑_{n=1}^5 n²` parses as a `Summation`, a new kind of node built with `summation`, where a sum bead used to be `unsupported`. The summand ends before a `+` or `−`, so `∑ n² + n` is `(∑ n²) + n`. The index is bound, so inputs match and color it below the sign and in the summand. Code that handles every kind of node needs a case for `summation`. `compute` doesn't evaluate these sums yet. The new grammar piece is `sumsGrammar`; leave it out with `defaultGrammar({ sums: false })`.

The variable of a sum or an integral is now a symbol inside it, whatever its letter means outside. In `∑_{i=1}^n i²`, `i` is the index, not the imaginary unit, and `∫ e de` is the integral of the symbol `e`, where the integrand used to be Euler's number.

`writeStrand` also brackets a limit with a factor after it, as in `(lim x)·y`, which used to read back as the limit of the product.
