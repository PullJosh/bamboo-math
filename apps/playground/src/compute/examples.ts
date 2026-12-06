// Every card on the compute Examples tab. `input` and `code` are run against
// structs and compute (see `run.ts`): `input` builds the node a card starts
// from, and `code` is run with it in scope as `input`. A card shows what the
// code returns: a node as math, anything else as a value.

export interface Example {
  /** `"error"` for code that compute rejects by throwing. */
  kind: "value" | "error";
  title: string;
  input: string;
  code: string;
  note?: string;
}

export interface Section {
  id: string;
  title: string;
  intro: string;
  examples: Example[];
}

const value = (
  title: string,
  input: string,
  code: string,
  note?: string,
): Example => ({ kind: "value", title, input, code, ...(note && { note }) });

export const sections: Section[] = [
  {
    id: "arithmetic",
    title: "Arithmetic",
    intro: "simplifyArithmetic evaluates numbers and drops trivial parts.",
    examples: [
      value(
        "Numbers and identities",
        `add(multiply(2, 3), multiply("x", 1), 0, negate(negate("a")))`,
        `simplifyArithmetic(input)`,
      ),
      value(
        "Inside an equation",
        `eq(add("x", 0), subtract(5, rational(-2)))`,
        `simplifyArithmetic(input)`,
        "Every subexpression is simplified, so both sides of a relation are.",
      ),
      value(
        "Signs of terms",
        `subtract(add("x", rational(-3)), negate("y"))`,
        `simplifyArithmetic(input)`,
        "Adding a negative becomes subtracting, and subtracting a negative becomes adding.",
      ),
      value(
        "Keeps how numbers were written",
        `multiply.dot(decimal("0.5"), 3, grouped(add("y", 1), "square"))`,
        `simplifyArithmetic(input)`,
        "The product stays a decimal and the untouched bracketed sum keeps its node and style.",
      ),
      value(
        "Only inside at",
        `eq(add("x", 0), add("y", 0))`,
        `simplifyArithmetic(input, { at: ["operands", 1] })`,
      ),
      value(
        "Nothing to do",
        `add(multiply.implicit(2, "x"), 1)`,
        `simplifyArithmetic(input)`,
        "The same node comes back.",
      ),
    ],
  },
  {
    id: "like-terms",
    title: "Combining like terms",
    intro:
      "combineLikeTerms combines terms whose variable parts match, and puts the terms in descending degree.",
    examples: [
      value(
        "Integer coefficients",
        `add(multiply.implicit(3, "x"), 5, multiply.implicit(2, "x"))`,
        `combineLikeTerms(input)`,
      ),
      value(
        "Several groups",
        `add(5, "x", power("x", 2), multiply.implicit(2, "x"), multiply.implicit(3, power("x", 2)), 1)`,
        `combineLikeTerms(input)`,
      ),
      value(
        "Rational coefficients",
        `add(multiply.implicit(fraction(1, 2), "x"), multiply.implicit(fraction(1, 3), "x"))`,
        `combineLikeTerms(input)`,
      ),
      value(
        "Several variables",
        `add(multiply.implicit("x", "y"), multiply.implicit(2, "y", "x"), "x")`,
        `combineLikeTerms(input)`,
        "xy and yx are like terms: variables are compared, not written order.",
      ),
      value(
        "Opaque parts",
        `add(multiply.implicit(3, call.bare(constants.sin, "x")), multiply.implicit(2, call.bare(constants.sin, "x")))`,
        `combineLikeTerms(input)`,
        "sin x isn't a polynomial, so it is treated as one atom, and 3 sin x and 2 sin x still combine.",
      ),
      value(
        "Terms that cancel",
        `subtract(add(multiply.implicit(3, "x"), 5), multiply.implicit(3, "x"))`,
        `combineLikeTerms(input)`,
        "Terms that cancel are dropped.",
      ),
      value("Nothing to do", `add("x", "y", 1)`, `combineLikeTerms(input)`),
    ],
  },
  {
    id: "expand",
    title: "Expanding",
    intro:
      "expand multiplies out products and powers of sums, then combines like terms. The whole polynomial expression around a product of sums is multiplied out together.",
    examples: [
      value(
        "Product of binomials",
        `multiply.implicit(grouped(add("x", 2)), grouped(subtract("x", 3)))`,
        `expand(input)`,
      ),
      value(
        "Without combining",
        `multiply.implicit(grouped(add("x", 2)), grouped(subtract("x", 3)))`,
        `expand(input, { combine: false })`,
        "combine: false keeps every partial product, in the order multiplying out gives them.",
      ),
      value(
        "Power of a sum",
        `power(grouped(add("x", 1)), 3)`,
        `expand(input)`,
      ),
      value(
        "Distributing a negative",
        `subtract("x", grouped(add(multiply.implicit(2, "x"), 1)))`,
        `expand(input)`,
      ),
      value(
        "Nested products",
        `multiply.implicit(2, grouped(add("x", multiply.implicit(grouped(add("x", 1)), grouped(add("x", 2))))))`,
        `expand(input)`,
        "The inner product expands first, then the outer one.",
      ),
      value(
        "Both sides of an equation",
        `eq(multiply.implicit(grouped(add("x", 1)), grouped(add("x", 1))), multiply.implicit(2, grouped(add("x", 3))))`,
        `expand(input)`,
      ),
      value(
        "One side, with at",
        `eq(multiply.implicit(grouped(add("x", 1)), grouped(add("x", 1))), multiply.implicit(2, grouped(add("x", 3))))`,
        `expand(input, { at: ["operands", 1] })`,
      ),
    ],
  },
  {
    id: "collect",
    title: "Collecting",
    intro:
      "collect groups terms by powers of the variable it is given. Every other symbol is part of a coefficient.",
    examples: [
      value(
        "By x",
        `add(multiply.implicit("a", "x"), multiply.implicit("b", "x"), "c")`,
        `collect(input, "x")`,
      ),
      value(
        "Several powers",
        `add(multiply.implicit("a", power("x", 2)), multiply.implicit("b", "x"), multiply.implicit("c", power("x", 2)), "d", multiply.implicit(2, "x"))`,
        `collect(input, "x")`,
      ),
      value(
        "The variable matters",
        `add(multiply.implicit("x", "y"), multiply.implicit(3, "y"))`,
        `collect(input, "y")`,
        "Collecting by x instead would leave this unchanged.",
      ),
    ],
  },
  {
    id: "solve",
    title: "Solving",
    intro:
      "solveFor solves an equation for a variable when it is linear or quadratic in it, treating every other symbol as a number. It returns the solved equation, variable = …, each value with no ±, and a problem when it can't solve.",
    examples: [
      value(
        "Linear",
        `eq(add(multiply.implicit(2, "x"), multiply.implicit(3, "y")), 6)`,
        `solveFor(input, "y").solved`,
      ),
      value(
        "A coefficient with another variable",
        `eq(add(multiply.implicit("x", "y"), "y"), 1)`,
        `solveFor(input, "y").solved`,
      ),
      value(
        "A square root",
        `eq(add(power("x", 2), power("y", 2)), 16)`,
        `solveFor(input, "y").solved`,
      ),
      value(
        "The quadratic formula",
        `eq(add(power("y", 2), "y"), "x")`,
        `solveFor(input, "y").solved`,
      ),
      value(
        "Each value",
        `eq(add(power("y", 2), multiply.implicit(3, "y"), 2), 0)`,
        `solveFor(input, "y").solutions`,
      ),
      value(
        "A problem",
        `eq(power("y", 3), "x")`,
        `solveFor(input, "y").problem`,
        "Solving for x instead works: x = y³.",
      ),
    ],
  },
  {
    id: "solveSet",
    title: "Solution sets",
    intro:
      "solveSet solves an equation for every value of a variable, as a set: a finite set for what solveFor solves, and set-builders over the integers for the endless solutions of sin, cos and tan. It reduces |u| = 0, √u = 0, uⁿ = 0 and a product equal to 0 first. elementsBetween lists a set's elements in a range, in order and each once.",
    examples: [
      value(
        "A finite set",
        `eq(power("x", 2), 4)`,
        `solveSet(input, "x").set`,
        "What solveFor solves, as a set.",
      ),
      value(
        "Endless solutions",
        `eq(call(constants.cos, "x"), 0)`,
        `solveSet(input, "x").set`,
        "A set-builder over the integers, the existing set-builder struct with k bound to ℤ.",
      ),
      value(
        "Two families",
        `eq(call(constants.sin, "x"), fraction(1, 2))`,
        `solveSet(input, "x").set`,
        "sin u = c has two families of solutions, joined with a union. arcsin ½ isn't worked out to π/6 yet.",
      ),
      value(
        "Inside a function",
        `eq(call(constants.cos, multiply.implicit(2, "x")), 0)`,
        `solveSet(input, "x").set`,
        "What's inside is solved with solveFor, with k as one more parameter.",
      ),
      value(
        "A product equal to 0",
        `eq(multiply.implicit("x", call(constants.sin, "x")), 0)`,
        `solveSet(input, "x").set`,
        "Each factor with x in it, equal to 0. |u| = 0, √u = 0 and uⁿ = 0 become u = 0 the same way.",
      ),
      value(
        "A problem",
        `eq(call(constants.sin, power("x", 3)), 0)`,
        `solveSet(input, "x").problem`,
        "x³ = kπ is past what solveFor solves.",
      ),
      value(
        "Elements in a range",
        `eq(call(constants.cos, "x"), 0)`,
        `const { set } = solveSet(input, "x");
return elementsBetween(set, {}, -5, 5).map((e) => e.exact);`,
        "Each element exactly, with an integer put in for k. Each also has its value as a float, at.",
      ),
      value(
        "Values from the scope",
        `eq(call(constants.sin, subtract("x", "a")), 0)`,
        `const { set } = solveSet(input, "x");
return elementsBetween(set, { a: 1 }, 0, 7).map((e) => e.at);`,
        "Elements are valued with a scope, here a = 1.",
      ),
      value(
        "Can't be listed",
        `eq(call(constants.sin, power("x", 2)), 0)`,
        `const { set } = solveSet(input, "x");
return elementsBetween(set, {}, -4, 4);`,
        "x = ±√(kπ) isn't evenly spaced in k, so there's no way to tell which k are in range. Nothing comes back, as it also does for more than 4096 elements.",
      ),
    ],
  },
  {
    id: "gcf",
    title: "Greatest common factor",
    intro:
      "factor takes out the greatest common factor first, numeric and variable. A negative leading coefficient gives a negative GCF, and rational coefficients a rational one, unless turned off with negativeGcf or rationalGcf.",
    examples: [
      value(
        "Numeric and variable",
        `add(multiply.implicit(6, power("x", 3)), multiply.implicit(9, power("x", 2)))`,
        `factor(input)`,
      ),
      value(
        "Several variables",
        `add(multiply.implicit(6, "x", "y"), multiply.implicit(9, "y"))`,
        `factor(input)`,
      ),
      value(
        "Negative leading coefficient",
        `add(negate(multiply.implicit(2, power("x", 2))), multiply.implicit(4, "x"))`,
        `factor(input)`,
      ),
      value(
        "Negative GCF turned off",
        `add(negate(multiply.implicit(2, power("x", 2))), multiply.implicit(4, "x"))`,
        `factor(input, { negativeGcf: false })`,
      ),
      value(
        "Rational coefficients",
        `add(multiply.implicit(fraction(1, 2), "x"), fraction(1, 3))`,
        `factor(input)`,
        "The GCF is the gcd of the numerators over the lcm of the denominators.",
      ),
      value(
        "Rational GCF turned off",
        `add(multiply.implicit(fraction(1, 2), "x"), fraction(1, 3))`,
        `factor(input, { rationalGcf: false })`,
      ),
    ],
  },
  {
    id: "squares",
    title: "Squares",
    intro:
      "factor recognizes differences of squares and perfect-square trinomials. A polynomial that fits no pattern comes back as the same node.",
    examples: [
      value(
        "Difference of squares",
        `subtract(power("x", 2), 9)`,
        `factor(input)`,
      ),
      value(
        "With a leading coefficient",
        `subtract(multiply.implicit(4, power("x", 2)), 25)`,
        `factor(input)`,
      ),
      value(
        "Two variables",
        `subtract(power("x", 2), power("y", 2))`,
        `factor(input)`,
      ),
      value(
        "Perfect square",
        `add(power("x", 2), multiply.implicit(6, "x"), 9)`,
        `factor(input)`,
      ),
      value(
        "Perfect square with a minus",
        `add(subtract(multiply.implicit(4, power("x", 2)), multiply.implicit(12, "x", "y")), multiply.implicit(9, power("y", 2)))`,
        `factor(input)`,
      ),
      value(
        "A sum of squares doesn't factor",
        `add(power("x", 2), 9)`,
        `factor(input)`,
      ),
    ],
  },
  {
    id: "trinomials",
    title: "Trinomials",
    intro:
      "factor factors a trinomial ax² + bx + c over the integers, for any leading coefficient a: two numbers that multiply to ac and add to b give both factors.",
    examples: [
      value(
        "x² + bx + c",
        `add(power("x", 2), multiply.implicit(5, "x"), 6)`,
        `factor(input)`,
      ),
      value(
        "Negative b and c",
        `subtract(subtract(power("x", 2), "x"), 6)`,
        `factor(input)`,
      ),
      value(
        "Two variables",
        `add(power("x", 2), multiply.implicit(5, "x", "y"), multiply.implicit(6, power("y", 2)))`,
        `factor(input)`,
      ),
      value(
        "A leading coefficient other than 1",
        `add(subtract(multiply.implicit(2, power("x", 2)), multiply.implicit(7, "x")), 3)`,
        `factor(input)`,
      ),
      value(
        "Doesn't factor over the integers",
        `add(power("x", 2), "x", 1)`,
        `factor(input)`,
      ),
    ],
  },
  {
    id: "cubes-grouping",
    title: "Cubes and grouping",
    intro:
      "factor recognizes sums and differences of cubes, and factors four-term polynomials by grouping the first two terms and the last two.",
    examples: [
      value(
        "Difference of cubes",
        `subtract(power("x", 3), 8)`,
        `factor(input)`,
      ),
      value(
        "Sum of cubes",
        `add(multiply.implicit(8, power("x", 3)), power("y", 3))`,
        `factor(input)`,
      ),
      value(
        "Grouping",
        `add(power("x", 3), multiply.implicit(2, power("x", 2)), multiply.implicit(3, "x"), 6)`,
        `factor(input)`,
      ),
      value(
        "A grouping that fails",
        `add(power("x", 3), multiply.implicit(2, power("x", 2)), multiply.implicit(3, "x"), 5)`,
        `factor(input)`,
      ),
    ],
  },
  {
    id: "factor",
    title: "Factoring completely",
    intro:
      "factor applies its methods in textbook order (GCF, then special patterns and trinomials, then grouping) to every polynomial in a node, and repeats on each new factor.",
    examples: [
      value(
        "GCF, then a difference of squares",
        `subtract(multiply.implicit(2, power("x", 2)), 18)`,
        `factor(input)`,
      ),
      value(
        "GCF, then a trinomial",
        `add(multiply.implicit(2, power("x", 2)), multiply.implicit(10, "x"), 12)`,
        `factor(input)`,
      ),
      value(
        "GCF, then a trinomial with a ≠ 1",
        `add(subtract(multiply.implicit(4, power("x", 3)), multiply.implicit(14, power("x", 2))), multiply.implicit(6, "x"))`,
        `factor(input)`,
      ),
      value(
        "Grouping, then a difference of squares",
        `subtract(subtract(add(power("x", 3), multiply.implicit(2, power("x", 2))), multiply.implicit(9, "x")), 18)`,
        `factor(input)`,
      ),
      value(
        "A difference of squares twice",
        `subtract(power("x", 4), 1)`,
        `factor(input)`,
      ),
      value(
        "Both sides of an equation",
        `eq(subtract(power("x", 2), 9), add(power("x", 2), multiply.implicit(5, "x"), 6))`,
        `factor(input)`,
      ),
      value(
        "One side, with at",
        `eq(subtract(power("x", 2), 9), add(power("x", 2), multiply.implicit(5, "x"), 6))`,
        `factor(input, { at: ["operands", 1] })`,
      ),
      value(
        "Prime",
        `add(power("x", 2), 1)`,
        `factor(input)`,
        "Nothing factors over the integers, so the same node comes back.",
      ),
    ],
  },
  {
    id: "cancel",
    title: "Cancelling",
    intro:
      "cancel divides out the common factors of each fraction: both sides are factored completely, as factor does, and factors on both sides cancel, as do common numbers. A factor cancels with its opposite too, leaving −1. What remains is left factored.",
    examples: [
      value("A monomial", `divide(power("x", 2), "x")`, `cancel(input)`),
      value(
        "A difference of squares",
        `divide(subtract(power("x", 2), 1), subtract("x", 1))`,
        `cancel(input)`,
      ),
      value(
        "Two trinomials",
        `divide(
  add(subtract(power("x", 2), multiply.implicit(5, "x")), 6),
  subtract(power("x", 2), 4),
)`,
        `cancel(input)`,
        "x² − 5x + 6 is (x − 2)(x − 3) and x² − 4 is (x − 2)(x + 2), so x − 2 cancels.",
      ),
      value(
        "Opposite factors",
        `divide(subtract(1, "x"), subtract("x", 1))`,
        `cancel(input)`,
        "1 − x is −(x − 1), so they cancel to −1.",
      ),
      value(
        "A sign left over",
        `divide(subtract("x", 1), power(grouped(subtract(1, "x")), 2))`,
        `cancel(input)`,
        "The minus sign goes on the numerator.",
      ),
      value(
        "Numbers",
        `divide(multiply.implicit(6, "x"), multiply.implicit(4, power("x", 2)))`,
        `cancel(input)`,
        "Common numbers cancel to lowest terms.",
      ),
      value(
        "A sum of cubes",
        `divide(add(power("x", 3), 1), add(subtract(power("x", 2), "x"), 1))`,
        `cancel(input)`,
        "x³ + 1 is (x + 1)(x² − x + 1).",
      ),
      value(
        "Two variables",
        `divide(subtract(power("x", 2), power("y", 2)), subtract("x", "y"))`,
        `cancel(input)`,
      ),
      value(
        "Atoms",
        `divide(
  multiply.implicit("x", call.bare(constants.sin, "x")),
  multiply.implicit(power("x", 2), call.bare(constants.sin, "x")),
)`,
        `cancel(input)`,
        "Anything factor treats as an atom, such as sin x, cancels like a symbol.",
      ),
      value(
        "Nothing in common",
        `divide(add("x", 1), add("x", 2))`,
        `cancel(input)`,
      ),
      value(
        "Inside an expression",
        `add(1, divide(power("x", 2), "x"))`,
        `cancel(input)`,
        "Every fraction is cancelled, innermost first. Pass at to cancel only one.",
      ),
      value(
        "Cancelling widens the domain",
        `divide(power("x", 2), "x")`,
        `[cancel(input), ...restrictions(input, {}, "x")]`,
        "x²/x has no value at 0, but x does. restrictions on the original says what it excluded.",
      ),
    ],
  },
  {
    id: "differentiate",
    title: "Differentiating",
    intro:
      "differentiate takes the derivative of an expression with respect to a variable, by the sum, product, quotient, power and chain rules and each known function's derivative. Every other symbol is a constant unless it's dependent. The result has its arithmetic done, like terms combined and a quotient's numerator multiplied out, but isn't factored or cancelled. Given no variable, it carries out the derivatives written in a tree; compileFloat, evaluateExact and evaluationProblems do the same.",
    examples: [
      value(
        "A polynomial",
        `add(subtract(add(power("x", 3), multiply.implicit(2, power("x", 2))), "x"), 7)`,
        `differentiate(input, "x")`,
      ),
      value(
        "The chain rule",
        `power(add(power("x", 2), 1), 3)`,
        `differentiate(input, "x")`,
        "3(x² + 1)² times the derivative of the inside, 2x, with the numbers multiplied in front.",
      ),
      value(
        "The product rule",
        `multiply.implicit(power("x", 2), call.bare(constants.sin, "x"))`,
        `differentiate(input, "x")`,
        "Each factor is differentiated in its place.",
      ),
      value(
        "The quotient rule",
        `divide(add(power("x", 2), 1), subtract("x", 1))`,
        `differentiate(input, "x")`,
        "The numerator is multiplied out and its like terms combined.",
      ),
      value(
        "A known function, inside another",
        `call(constants.sin, power("x", 2))`,
        `differentiate(input, "x")`,
      ),
      value(
        "A logarithm",
        `call(constants.ln, add(power("x", 2), 1))`,
        `differentiate(input, "x")`,
      ),
      value(
        "x to the x",
        `power("x", "x")`,
        `differentiate(input, "x")`,
        "A variable base and exponent: x^x = e^(x ln x).",
      ),
      value(
        "Numbers reduced",
        `sqrt(add(power("x", 2), 1))`,
        `differentiate(input, "x")`,
        "2x/(2√(x² + 1)) with its 2s cancelled.",
      ),
      value(
        "A defined function",
        `call(symbol("f"), multiply.implicit(3, "x"))`,
        `differentiate(input, "x", { scope: { f: lambda(["t"], power("t", 2)) } })`,
        "f(3x) = 9x², so 18x.",
      ),
      value(
        "A function with no definition",
        `call(symbol("f"), power("x", 2))`,
        `differentiate(input, "x")`,
        "The chain rule with f′, a function derivative.",
      ),
      value(
        "Other symbols are constants",
        `multiply.implicit("a", power("x", 2))`,
        `differentiate(input, "x")`,
      ),
      value(
        "Implicit differentiation",
        `eq(add(power("x", 2), power("y", 2)), 25)`,
        `differentiate(input, "x", { dependent: ["y"] })`,
        "Both sides of an equation are differentiated, and y, dependent on x, has derivative dy/dx.",
      ),
      value(
        "Carrying out a derivative",
        `derivative(power("x", 3), "x", "x")`,
        `differentiate(input)`,
        "With no variable, the derivatives written in the tree are carried out: here, the second.",
      ),
      value(
        "A function's derivative",
        `call(functionDerivative(symbol("f")), 2)`,
        `differentiate(input, { scope: { f: lambda(["t"], power("t", 3)) } })`,
        "f′(2) with f(t) = t³ is 3 · 2².",
      ),
      value(
        "dy/dx stays as written",
        `derivative("y", "x")`,
        `differentiate(input)`,
        "The derivative of a lone symbol names a quantity, so it's left as it is.",
      ),
      value(
        "Evaluating a derivative",
        `derivative(power("x", 3), "x")`,
        `const slope = compileFloat(input, {}, "x");
return [1, 2, 3].map(slope);`,
        "compileFloat carries out a derivative before compiling it.",
      ),
      value(
        "Restrictions see through it",
        `derivative(call.bare(constants.ln, "x"), "x")`,
        `restrictions(input, {}, "x")`,
        "ln x needs x > 0, and its derivative, 1/x, needs x ≠ 0.",
      ),
      {
        kind: "error",
        title: "No derivative",
        input: `factorial("x")`,
        code: `differentiate(input, "x")`,
        note: "A factorial has no derivative by these rules, nor does a limit yet: differentiate throws.",
      },
    ],
  },
  {
    id: "limit",
    title: "Limits",
    intro:
      "findLimit finds the limit of an expression as a variable approaches a point, from both sides or one, by the algebra of limits: each part's limit, combined, cancelling and then L'Hôpital's rule where that meets 0/0 or ∞/∞. Values are exact where they can be; what the rules can't decide is estimated from nearby values and comes back approximate. When there's no limit, a problem says why. It also finds a written limit, and compileFloat, evaluateExact and evaluationProblems use it.",
    examples: [
      value(
        "By putting the point in",
        `power("x", 2)`,
        `findLimit(input, "x", 3).value`,
      ),
      value(
        "A hole, by cancelling",
        `divide(subtract(power("x", 2), 1), subtract("x", 1))`,
        `findLimit(input, "x", 1).value`,
      ),
      value(
        "sin x / x",
        `divide(call.bare(constants.sin, "x"), "x")`,
        `findLimit(input, "x", 0).value`,
        "0/0, so L'Hôpital's rule: cos x / 1, which is exactly 1 at 0.",
      ),
      value(
        "L'Hôpital twice",
        `divide(subtract(1, call.bare(constants.cos, "x")), power("x", 2))`,
        `findLimit(input, "x", 0).value`,
      ),
      value(
        "0 · ∞",
        `multiply.implicit("x", call.bare(constants.ln, "x"))`,
        `findLimit(input, "x", 0, { side: "right" }).value`,
        "Rewritten as ln x / (1/x), which is ∞/∞.",
      ),
      value(
        "1^∞",
        `power(add(1, divide(1, "x")), "x")`,
        `findLimit(input, "x", constants.infinity).value`,
        "As e^(x ln(1 + 1/x)), whose exponent goes to 1.",
      ),
      value(
        "A rational function at ∞",
        `divide(
  add(multiply.implicit(3, power("x", 2)), 1),
  subtract(multiply.implicit(2, power("x", 2)), "x"),
)`,
        `findLimit(input, "x", constants.infinity).value`,
        "The bottom is ∞ − ∞, settled by taking 2x² out.",
      ),
      value(
        "Growth rates",
        `divide(power(constants.e, "x"), power("x", 2))`,
        `findLimit(input, "x", constants.infinity).value`,
      ),
      value(
        "An exact value",
        `call.bare(constants.arctan, "x")`,
        `findLimit(input, "x", constants.infinity).value`,
      ),
      value(
        "Bounded over growing",
        `divide(call.bare(constants.sin, "x"), "x")`,
        `findLimit(input, "x", constants.infinity).value`,
        "sin x has no limit at ∞, but it stays between −1 and 1, so over x it goes to 0.",
      ),
      value(
        "From one side",
        `divide(1, "x")`,
        `[
  findLimit(input, "x", 0, { side: "left" }).value,
  findLimit(input, "x", 0, { side: "right" }).value,
]`,
      ),
      value(
        "Sides that differ",
        `divide(abs("x"), "x")`,
        `findLimit(input, "x", 0).problem`,
        "Each side's limit comes with the problem.",
      ),
      value(
        "No value on one side",
        `sqrt("x")`,
        `findLimit(input, "x", 0).problem`,
        "√x has no value left of 0. From the right, its limit is 0.",
      ),
      value(
        "Oscillating",
        `call(constants.sin, divide(1, "x"))`,
        `findLimit(input, "x", 0).problem`,
      ),
      value(
        "Estimated",
        `subtract(sqrt(add(power("x", 2), "x")), "x")`,
        `findLimit(input, "x", constants.infinity).value`,
        "∞ − ∞ the rules can't settle here, so it's estimated from values for large x, and comes back as an approximate number.",
      ),
      value(
        "A written limit",
        `limit(divide(call.bare(constants.sin, "x"), "x"), "x", 0)`,
        `findLimit(input).value`,
      ),
      value(
        "Evaluating a written limit",
        `limit(power("t", 2), "t", "x")`,
        `const f = compileFloat(input, {}, "x");
return [1, 2, 3].map(f);`,
        "lim_{t→x} t² is x², so compileFloat gives x² at each x.",
      ),
      value(
        "A limit with no value",
        `limit(divide(1, "t"), "t", 0)`,
        `evaluationProblems(input)`,
      ),
    ],
  },
  {
    id: "integrate",
    title: "Integrals",
    intro:
      "integrate integrates an expression with respect to a variable. Without bounds it finds an antiderivative by the methods of a calculus course: a table of integrals, substitution, integration by parts, partial fractions and powers of trig functions. Each antiderivative is checked by differentiating it, so it may find none but never a wrong one, and it comes back with a constant of integration. With from and to it gives a definite integral, taking limits at infinite bounds and at breaks between them, and estimates one with no antiderivative to be found. When there's no value, a problem says why. It also integrates a written integral, and compileFloat, evaluateExact and evaluationProblems use it.",
    examples: [
      value(
        "A polynomial",
        `add(multiply.implicit(3, power("x", 2)), multiply.implicit(2, "x"), 1)`,
        `integrate(input, "x").value`,
      ),
      value(
        "The constant of integration",
        `power("x", 2)`,
        `integrate(input, "x").constant`,
        "C is an ordinary symbol, returned beside the value so an app can find it.",
      ),
      value(
        "A fresh constant",
        `multiply.implicit("C", "x")`,
        `const { value, constant } = integrate(input, "x");
return [value, constant];`,
        "C is taken by the integrand, so the constant is C₁.",
      ),
      value(
        "Without a constant",
        `power("x", 2)`,
        `integrate(input, "x", { constant: false }).value`,
      ),
      value(
        "1/x",
        `divide(1, "x")`,
        `integrate(input, "x", { constant: false }).value`,
        "ln|x|, which has 1/x as its derivative on both sides of 0.",
      ),
      value(
        "A linear inside",
        `call.bare(constants.cos, multiply.implicit(3, "x"))`,
        `integrate(input, "x", { constant: false }).value`,
      ),
      value(
        "Substitution",
        `multiply.implicit("x", power(constants.e, power("x", 2)))`,
        `integrate(input, "x", { constant: false }).value`,
        "With u = x², x dx is du/2.",
      ),
      value(
        "Substitution for a log",
        `divide(call.bare(constants.ln, "x"), "x")`,
        `integrate(input, "x", { constant: false }).value`,
      ),
      value(
        "By parts",
        `multiply.implicit("x", call.bare(constants.ln, "x"))`,
        `integrate(input, "x", { constant: false }).value`,
      ),
      value(
        "Parts that come back around",
        `multiply.implicit(power(constants.e, "x"), call.bare(constants.sin, "x"))`,
        `integrate(input, "x", { constant: false }).value`,
        "Integrating by parts twice gives the integral again, so it's solved for.",
      ),
      value(
        "Partial fractions",
        `divide(add("x", 1), subtract(add(power("x", 2), "x"), 2))`,
        `integrate(input, "x", { constant: false }).value`,
      ),
      value(
        "A quadratic with no real roots",
        `divide(1, add(power("x", 2), multiply.implicit(2, "x"), 5))`,
        `integrate(input, "x", { constant: false }).value`,
      ),
      value(
        "A power of a trig function",
        `power.onFunction(call.bare(constants.sin, "x"), 3)`,
        `integrate(input, "x", { constant: false }).value`,
      ),
      value(
        "sec³",
        `power.onFunction(call.bare(constants.sec, "x"), 3)`,
        `integrate(input, "x", { constant: false }).value`,
      ),
      value(
        "No antiderivative",
        `power(constants.e, power("x", 2))`,
        `integrate(input, "x").problem`,
        "e^(x²) has no antiderivative written with the usual functions.",
      ),
      value(
        "Definite",
        `power("x", 2)`,
        `integrate(input, "x", { from: 0, to: 1 }).value`,
      ),
      value(
        "An exact value that isn't a rational",
        `divide(1, "x")`,
        `integrate(input, "x", { from: 1, to: 2 }).value`,
      ),
      value(
        "Symbols for bounds",
        `symbol("x")`,
        `integrate(input, "x", { from: "a", to: "b" }).value`,
      ),
      value(
        "To ∞",
        `divide(1, power("x", 2))`,
        `integrate(input, "x", { from: 1, to: constants.infinity }).value`,
        "An improper integral, as the limit of F at ∞.",
      ),
      value(
        "Over the whole line",
        `divide(1, add(1, power("x", 2)))`,
        `integrate(input, "x", {
  from: negate(constants.infinity),
  to: constants.infinity,
}).value`,
      ),
      value(
        "Diverging",
        `divide(1, power("x", 2))`,
        `integrate(input, "x", { from: -1, to: 1 }).problem`,
        "1/x² runs off to ∞ at 0, between the bounds.",
      ),
      value(
        "No values",
        `sqrt("x")`,
        `integrate(input, "x", { from: -2, to: -1 }).problem`,
      ),
      value(
        "Estimated",
        `power(constants.e, power("x", 2))`,
        `integrate(input, "x", { from: 0, to: 1 }).value`,
        "With no antiderivative to be found, it's estimated numerically, and comes back as an approximate number.",
      ),
      value(
        "A written integral",
        `integral(power("x", 2), "x", 0, 3)`,
        `integrate(input).value`,
      ),
      value(
        "Integrals inside",
        `integral(integral(multiply.implicit("x", "y"), "x"), "y")`,
        `integrate(input).value`,
        "The inner integral is integrated first, without a constant of its own; the outer one adds C.",
      ),
      value(
        "Evaluating a written integral",
        `integral(power("t", 2), "t", 0, "x")`,
        `const f = compileFloat(input, {}, "x");
return [1, 2, 3].map(f);`,
        "∫₀ˣ t² dt is x³/3.",
      ),
      value(
        "An indefinite integral has no value",
        `integral(power("x", 2), "x")`,
        `evaluationProblems(input)`,
      ),
    ],
  },
  {
    id: "evaluate",
    title: "Evaluating",
    intro:
      "evaluateExact gives an expression's value as a struct, with the values of its symbols in a scope: exactly when it can, as a rational or a sum of rational multiples of π and square roots written one way however it was written (√8 is 2√2, ½π is π/2), and as an approximate number when not. evaluateFloat gives it as a JavaScript number. compileFloat turns an expression into a fast function of one variable, for evaluating at many points. evaluationProblems says why an expression has no value from a scope, so an app checks once and then evaluates as often as it needs.",
    examples: [
      value(
        "Exactly",
        `add(fraction(1, 3), fraction(2, 3), divide("x", 4))`,
        `evaluateExact(input, { x: 2 })`,
        "Exact rational arithmetic on bigints: 1/3 + 2/3 is exactly 1.",
      ),
      value(
        "Beyond floating point",
        `add(power(10, 20), 1)`,
        `evaluateExact(input)`,
        "A float can't hold 10²⁰ + 1; an exact rational can.",
      ),
      value(
        "Exact roots",
        `add(sqrt(fraction(4, 9)), power(-8, fraction(1, 3)))`,
        `evaluateExact(input)`,
        "Roots and rational powers are exact when the answer is rational, and odd roots of negatives are real.",
      ),
      value(
        "Numbers in the scope",
        `multiply("x", 3)`,
        `evaluateExact(input, { x: 0.1 })`,
        "A number in the scope is read as it's written, so 0.1 is 1/10, not the float nearest it.",
      ),
      value(
        "π and square roots",
        `add(multiply(sqrt(2), sqrt(8)), call(constants.sin, divide(constants.pi, 4)), multiply(fraction(-1, 2), constants.pi))`,
        `evaluateExact(input)`,
        "Rational multiples of π and square roots are exact too, written one way: √2·√8 is 4, sin(π/4) is √2/2, and −½π is −π/2.",
      ),
      value(
        "Inexact values",
        `add(1, root(2, 3))`,
        `evaluateExact(input)`,
        "Any other value (a cube root, e, sin 1), or one too large to work out exactly, comes back as an approximate number, with at most 15 significant digits: a double holds 15 to 17, and rounding can spoil the last.",
      ),
      value(
        "No real value",
        `divide(1, subtract(2, 2))`,
        `evaluateExact(input)`,
        "Nothing comes back when there's no real value.",
      ),
      value(
        "In floating point",
        `add(1, sqrt(2))`,
        `evaluateFloat(input)`,
        "A JavaScript number, for code that computes with the value rather than shows it.",
      ),
      value(
        "Constants and functions",
        `call(constants.sin, divide(constants.pi, 6))`,
        `evaluateFloat(input)`,
        "Angles are in radians.",
      ),
      value(
        "Infinity",
        `divide(-1, 0)`,
        `evaluateFloat(input)`,
        "Floating point throughout: 1/0 is ±Infinity, as in JavaScript, and NaN where there's no real value.",
      ),
      value(
        "Definitions in the scope",
        `call(symbol("f"), "a")`,
        `evaluateFloat(input, {
  a: add("b", 1),
  b: 2,
  f: lambda(["x"], power("x", 2)),
})`,
        "A scope value can be a node: an expression for a symbol, or a lambda for a function.",
      ),
      value(
        "At many points",
        `divide(1, "x")`,
        `const f = compileFloat(input, {}, "x");
return [-2, -1, 0, 1, 2].map(f);`,
        "compileFloat compiles once, then evaluates in plain numbers with no struct per point, so a graph can call it hundreds of times a frame. 1/0 is Infinity, as in JavaScript.",
      ),
      value(
        "Several variables",
        `subtract("x", "y")`,
        `const f = compileFloat(input, {}, ["x", "y"]);
return [f(5, 2), f(2, 5)];`,
        "Given a list of variables, compileFloat compiles a function of all of them, taking their values in the same order.",
      ),
      value(
        "What's missing from the scope",
        `add("a", call(symbol("f"), "x"))`,
        `evaluationProblems(input, {}, { variables: ["x"] })`,
        "variables names the symbols a compiled function will be given values for.",
      ),
      value(
        "Circular definitions and wrong arity",
        `add("a", call(symbol("f"), 1, 2))`,
        `evaluationProblems(input, {
  a: add("b", 1),
  b: symbol("a"),
  f: lambda(["x"], "x"),
})`,
      ),
      value(
        "Not a number",
        `eq("x", 1)`,
        `evaluationProblems(input, { x: 1 })`,
        "An equation, a set, i, or ± has no single real value.",
      ),
      value(
        "Why there's no exact value",
        `add(1, sqrt(2))`,
        `evaluationProblems(input, {}, { exact: true })`,
        "With exact, one more problem says where an exact value fails, and why: inexact, noValue or tooLarge.",
      ),
      value(
        "Naming subscripted symbols",
        `symbol("x", 1)`,
        `symbolKey(input)`,
        "A scope is keyed by name, and symbolKey gives the key for any symbol.",
      ),
    ],
  },
  {
    id: "holds",
    title: "Testing relations",
    intro:
      "holds says whether an equation or inequality is true, with the values of its symbols in a scope: true, false, or undefined when it can't be told. compileHolds does the same at many points.",
    examples: [
      value("An inequality", `lt(power("x", 2), 5)`, `holds(input, { x: 2 })`),
      value(
        "At the boundary",
        `ge("y", power("x", 2))`,
        `[holds(input, { x: 2, y: 4 }), holds(gt("y", power("x", 2)), { x: 2, y: 4 })]`,
        "≥ holds where the sides are equal, and > doesn't.",
      ),
      value(
        "Exactly",
        `eq(add(decimal("0.1"), decimal("0.2")), decimal("0.3"))`,
        `holds(input)`,
        "Sides with exact values are compared exactly, so this holds, though 0.1 + 0.2 !== 0.3 in JavaScript.",
      ),
      value(
        "Irrational sides",
        `eq(power(sqrt(2), 2), 2)`,
        `holds(input)`,
        "Otherwise the sides are compared in floating point, where values within about 12 significant digits count as equal. (√2)² is 2.0000000000000004 as a float.",
      ),
      value(
        "A chain",
        `chain(1, "lt", "x", "le", 3)`,
        `[0, 1, 2, 3, 4].map((x) => holds(input, { x }))`,
        "A chain holds when every link does.",
      ),
      value(
        "A system",
        `system(gt("x", 0), lt("y", "x"))`,
        `holds(input, { x: 2, y: 1 })`,
        "A system holds when every relation in it does.",
      ),
      value(
        "Definitions in the scope",
        `lt(call(symbol("f"), "a"), 10)`,
        `holds(input, {
  a: add("b", 1),
  b: 2,
  f: lambda(["x"], power("x", 2)),
})`,
      ),
      value(
        "Can't be told",
        `gt(divide(1, "x"), 0)`,
        `holds(input, { x: 0 })`,
        "undefined when a side has no real value, as here, or a symbol isn't in the scope. evaluationProblems on each side says why.",
      ),
      value(
        "At many points",
        `gt(multiply.implicit("x", "y"), 1)`,
        `const inside = compileHolds(input, {}, ["x", "y"]);
return [inside(2, 1), inside(-2, -1), inside(-2, 1), inside(0, 5)];`,
        "compileHolds compiles a relation into a fast test of its variables, as a graph shading a region needs. It compares in floating point only, and a side that isn't finite, such as 1/0, has no value.",
      ),
    ],
  },
  {
    id: "domain",
    title: "Domains",
    intro:
      "restrictions lists the conditions an expression puts on a variable to have a real value, read from the expression as written. specialPoints solves their boundaries and sorts each point in a range into a hole, pole, jump, edge or isolated point by the values beside it. compileCurve samples a curve for a graph in pieces cut exactly at those points.",
    examples: [
      value(
        "Restrictions",
        `divide(sqrt("x"), subtract("x", 2))`,
        `restrictions(input, {}, "x")`,
        "A denominator isn't 0, and a square root's radicand isn't negative. Logarithms, inverse sines, tan and negative or fractional powers have theirs too.",
      ),
      value(
        "As written",
        `divide(power("x", 2), "x")`,
        `restrictions(input, {}, "x")`,
        "x²/x simplifies to x, but as written it has no value at 0.",
      ),
      value(
        "Through definitions",
        `call(symbol("f"), multiply.implicit(2, "x"))`,
        `restrictions(input, { f: lambda(["t"], divide(1, "t")) }, "x")`,
        "A function's restrictions, with its argument put in.",
      ),
      value(
        "Trigonometric",
        `call(constants.tan, "x")`,
        `restrictions(input, {}, "x")`,
      ),
      value(
        "A hole",
        `divide(subtract(power("x", 2), 1), subtract("x", 1))`,
        `specialPoints(input, {}, "x", -10, 10).points.map((p) =>
  [p.kind, p.at, p.left, p.right],
)`,
        "No value at 1, but the same limit, 2, from each side. left and right are the limits from below and above.",
      ),
      value(
        "Poles",
        `divide(1, "x")`,
        `specialPoints(input, {}, "x", -10, 10).points.map((p) =>
  [p.kind, p.at, p.left, p.right],
)`,
        "A limit of ±Infinity is a pole, with the way it runs off on each side. A logarithm's slow growth counts too.",
      ),
      value(
        "Edges",
        `sqrt(subtract(power("x", 2), 4))`,
        `specialPoints(input, {}, "x", -10, 10).points.map((p) =>
  [p.kind, p.at, p.value, p.left, p.right],
)`,
        "A value on one side only. These edges are closed, with a value at the point: an undefined limit means no value on that side.",
      ),
      value(
        "A jump",
        `divide(abs("x"), "x")`,
        `specialPoints(input, {}, "x", -10, 10).points.map((p) =>
  [p.kind, p.at, p.left, p.right],
)`,
      ),
      value(
        "Endlessly many",
        `call(constants.tan, "x")`,
        `specialPoints(input, {}, "x", -5, 5).points.map((p) => p.exact)`,
        "Boundaries are solved with solveSet, so tan x has a pole at every π/2 + kπ in the range. Each point's exact place is given beside its float.",
      ),
      value(
        "Unsolved",
        `call(constants.tan, power("x", 3))`,
        `specialPoints(input, {}, "x", -5, 5).unsolved`,
        "A restriction whose boundary can't be solved, or has too many solutions in the range, comes back unsolved. compileCurve searches for its points instead.",
      ),
      value(
        "Sampling a curve",
        `sqrt("x")`,
        `const sample = compileCurve(input, {}, "x")(-1, 1, 0.25);
return sample.pieces.map((piece) => piece.map(({ t, v }) => [t, v]));`,
        "compileCurve solves once, then samples a range at every multiple of a step. Each piece of the curve starts and ends exactly at a special point, so √x starts at (0, 0) however it's sampled.",
      ),
      value(
        "Running off to infinity",
        `divide(1, "x")`,
        `const sample = compileCurve(input, {}, "x")(-1, 1, 0.25);
const [left, right] = sample.pieces;
const ends = [left.at(-1), right[0]].map(({ t, v }) => [t, v]);
return [ends, sample.asymptotes];`,
        "A piece next to a pole ends at ±Infinity, the way it runs off, and the pole is an asymptote.",
      ),
      value(
        "Holes and dots",
        `divide(call(constants.sin, "x"), call(constants.sin, "x"))`,
        `const sample = compileCurve(input, {}, "x")(-4, 4, 0.1);
return sample.holes.map(({ t, v }) => [t, v]);`,
        "Holes are drawn as open circles. Edges and lone points come back as dots, drawn filled.",
      ),
      value(
        "Searching",
        `call(constants.tan, power("x", 3))`,
        `const sample = compileCurve(input, {}, "x")(1, 1.3, 0.01);
return sample.asymptotes;`,
        "An unsolved pole is found between samples, by bisection where they change sign and a search for a peak where they don't. This one is at the cube root of π/2. Holes, and poles that grow as slowly as a logarithm, can't be found this way.",
      ),
    ],
  },
];
