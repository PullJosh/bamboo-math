# Style records formatting choices, not a second copy of the value

- **Status:** Accepted, not yet implemented (#178)
- **Date:** 2026-11-21

Style is how a node was written. The experience log found several ways style went wrong:

- A decimal's `digits` and a fraction's unreduced parts are a second copy of the value, and nothing kept the two in agreement.
- `integer(0)` and the 0 inside `ne(b, 0)` differed only by an `"integer"` notation, so tests that compared them failed.
- `multiplication` style was accepted on `add`, and `power: "onFunction"` on any power.
- `grouped` overwrote itself, so `((x))` lost a pair of brackets.
- Bracket names differed from one style to the next.

So style follows these rules, together with ADR 0001:

1. **Style never changes the value**, and `equals` ignores it.
2. **Every field is optional, and leaving it out means the default spelling.** The default is what a printer writes for a node with no style, so compute's results print in textbook form without copying style around. No field names the default, so there is no `"integer"` notation.
3. **Style records formatting choices, never the value again.** `0.50` is ½ with `places: 2`. `2/4` is ½ with `scale: "2"`. Scientific notation stores its exponent, and the mantissa is worked out from the value. The style can't disagree with the value. At worst it can ask for something impossible (too few places, or a decimal for a value that doesn't terminate), which `validate` reports (ADR 0003).
4. **Style is typed per kind, and per operator for `apply`.** `Apply` becomes a union keyed by operator id, with one generic case for operators a context adds.
5. **Style describes the node it's on.** The only exception is `afterPlus`, which describes how a term sits in a sum, because the alternative (a list of joiners on the sum, running parallel to its terms) can disagree with the terms.
6. **Only printers and source maps read `grouped`.**

## The styles

```ts
type Bracket = "round" | "square" | "curly";

/** Every kind. The outermost bracket comes first, so ((x)) is ["round", "round"]. */
interface Grouped {
  grouped?: readonly Bracket[];
}

/** A rational's value is in lowest terms. Its style holds formatting only. */
type RationalStyle = Grouped &
  (
    | { notation?: undefined } // an integer if the denominator is 1, else a fraction
    | {
        notation: "decimal";
        places?: number; // 0.50 has 2. At least as many as the value needs.
        leadingZero?: false; // .5
        trailingPoint?: true; // 30.
      }
    | {
        notation: "fraction";
        scale?: string; // 2/4 is ½ with scale "2"
        sign?: "numerator"; // (−1)/2. By default −½ has the minus outside the bar.
      }
    | { notation: "mixed"; scale?: string }
    | { notation: "percent"; places?: number }
    | { notation: "scientific"; exponent: number; places?: number }
  );

interface ApproximateStyle extends Grouped {
  notation?: "scientific";
}

// Apply, by operator id
interface MultiplyStyle extends Grouped {
  sign?: "implicit" | "times" | "dot";
}
interface DivideStyle extends Grouped {
  notation?: "slash" | "obelus"; // default: a fraction bar
}
interface PowerStyle extends Grouped {
  onFunction?: true; // sin²x. Only valid when the base is a call.
}
interface RootStyle extends Grouped {
  showIndex?: true; // ²√x. By default an index of 2 is unwritten.
}
interface AbsStyle extends Grouped {
  notation?: "function"; // abs(x). Default: bars.
}
interface NegateStyle extends Grouped {
  afterPlus?: true; // 3 + −2. Only valid on a term of a sum.
}
interface LogicStyle extends Grouped {
  notation?: "words"; // and, or, not. Default: ∧ ∨ ¬.
}
// add, plusMinus, factorial, set operators and context operators: Grouped only

interface CallStyle extends Grouped {
  parentheses?: false; // sin x
}
interface InverseTrigStyle extends Grouped {
  notation?: "inverse"; // sin⁻¹. Default: arcsin.
}
interface FiniteSetStyle extends Grouped {
  emptySymbol?: true; // ∅. Only valid when empty.
}
interface IntervalStyle extends Grouped {
  openEnd?: "outwardSquare"; // ]a, b[
}
interface SetBuilderStyle extends Grouped {
  separator?: "colon"; // { x : x > 0 }
}
interface TupleStyle extends Grouped {
  brackets?: Bracket | "none"; // default: round, so a point
}
interface VectorStyle extends Grouped {
  brackets?: "round" | "angle"; // default: square
}
interface MatrixStyle extends Grouped {
  brackets?: "round"; // default: square
}
interface DerivativeStyle extends Grouped {
  notation?: "fraction" | "prime" | "dot"; // default: the operator d/dx
  partial?: true;
}
interface FunctionDerivativeStyle extends Grouped {
  notation?: "parenthesizedOrder" | "dot"; // default: primes
}
// symbol, constant (other than inverse trig), relation, system, lambda and limit: Grouped only
```

These styles move from style into meaning:

- **Vector orientation.** A row and a column vector multiply differently, so `orientation` becomes a field of `Vector`.

Room is left for:

- **Repeating decimals**, as `{ notation: "decimal", repeating: true }`. The repeating digits come from the exact value.
- **`arcsec`, `arccsc` and `arccot`**, which take `InverseTrigStyle` when they're added.

## Considered options

- **Keep the digits as written** (today's `digits`, and a fraction's unreduced `numerator` and `denominator`): rejected because every computed decimal had to regenerate them, and nothing caught a mismatch. Formatting choices can be carried onto a new value as they are.
- **One shared style shape for every `apply`**: rejected because it accepts styles that mean nothing on their node, which the log found more than once.
- **Joiners on the sum** (`joins: ["plus", "minus"]`) instead of `afterPlus` on a term: rejected because the list runs parallel to the terms and can disagree with them.

## Consequences

- What is lost: `−0` keeps no sign (as today). `−(3)`, with brackets around only the digits, becomes −3 grouped as a whole. `2×3·4` stays two nested products, because each product has one multiplication sign (as today).
- `toDebugString`, the playground's LaTeX printer and strands' `writeStrand` read these styles and their defaults.
