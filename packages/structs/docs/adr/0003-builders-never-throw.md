# Builders never throw, and validation is separate

- **Status:** Accepted, not yet implemented (#178)
- **Date:** 2026-11-21

Some builders throw (`fraction` with a zero denominator, `matrix` with ragged rows, `chain` with a bad alternation), while others accept anything (`apply("power", [1, 2, 3])`, unknown operator ids, a style that means nothing on its node). Parsing must never throw (parse ADR 0001), so parselets check before calling a builder that can throw, or build the node by hand. Meanwhile mistakes the builders accept go unnoticed.

So **every builder is total**, and **`validate(node, context)` reports problems** without throwing.

- **Total**: where a request has no rational meaning, the builder builds the honest node instead. `fraction(1, 0)` is the division `1 / 0` with fraction style.
- **Validated**: `validate(node, context)` checks:
  - arity against the operator registry, and unknown ids
  - styles that are only valid in some places (ADR 0002): `onFunction`, `afterPlus`, `emptySymbol`, too few decimal `places`, a decimal for a value that doesn't terminate
  - `negate` wrapping a positive rational literal (ADR 0001)
  - ragged matrices, intervals with crossed ends, and relation chains whose lengths don't match

Tests and development builds call it. Parse results are valid by construction, which a test checks over the parse fixtures.

## Considered options

- **Builders that throw everywhere**: rejected because every parselet would need a try/catch or a pre-check, and the pre-checks are a second copy of the rules.
- **Builders that return a result or an error**: rejected because nearly every call site would unwrap it for cases that can't happen there.
