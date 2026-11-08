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
    id: "gcf",
    title: "Greatest common factor",
    intro:
      "factorGcf factors out the greatest common factor, numeric and variable. A negative leading coefficient gives a negative GCF, and rational coefficients a rational one, unless turned off.",
    examples: [
      value(
        "Numeric and variable",
        `add(multiply.implicit(6, power("x", 3)), multiply.implicit(9, power("x", 2)))`,
        `factorGcf(input)`,
      ),
      value(
        "Several variables",
        `add(multiply.implicit(6, "x", "y"), multiply.implicit(9, "y"))`,
        `factorGcf(input)`,
      ),
      value(
        "Negative leading coefficient",
        `add(negate(multiply.implicit(2, power("x", 2))), multiply.implicit(4, "x"))`,
        `factorGcf(input)`,
      ),
      value(
        "Negative GCF turned off",
        `add(negate(multiply.implicit(2, power("x", 2))), multiply.implicit(4, "x"))`,
        `factorGcf(input, { negativeGcf: false })`,
      ),
      value(
        "Rational coefficients",
        `add(multiply.implicit(fraction(1, 2), "x"), fraction(1, 3))`,
        `factorGcf(input)`,
        "The GCF is the gcd of the numerators over the lcm of the denominators.",
      ),
      value(
        "Rational GCF turned off",
        `add(multiply.implicit(fraction(1, 2), "x"), fraction(1, 3))`,
        `factorGcf(input, { rationalGcf: false })`,
      ),
    ],
  },
  {
    id: "squares",
    title: "Squares",
    intro:
      "Difference of squares and perfect-square trinomials. A factoring method factors the polynomial it is given, or returns undefined when it doesn't apply.",
    examples: [
      value(
        "Difference of squares",
        `subtract(power("x", 2), 9)`,
        `factorDifferenceOfSquares(input)`,
      ),
      value(
        "With a leading coefficient",
        `subtract(multiply.implicit(4, power("x", 2)), 25)`,
        `factorDifferenceOfSquares(input)`,
      ),
      value(
        "Two variables",
        `subtract(power("x", 2), power("y", 2))`,
        `factorDifferenceOfSquares(input)`,
      ),
      value(
        "Perfect square",
        `add(power("x", 2), multiply.implicit(6, "x"), 9)`,
        `factorPerfectSquare(input)`,
      ),
      value(
        "Perfect square with a minus",
        `add(subtract(multiply.implicit(4, power("x", 2)), multiply.implicit(12, "x", "y")), multiply.implicit(9, power("y", 2)))`,
        `factorPerfectSquare(input)`,
      ),
      value(
        "A sum of squares doesn't factor",
        `add(power("x", 2), 9)`,
        `factorDifferenceOfSquares(input)`,
      ),
    ],
  },
  {
    id: "trinomials",
    title: "Trinomials",
    intro:
      "factorTrinomial factors ax² + bx + c over the integers, for any leading coefficient a: two numbers that multiply to ac and add to b give both factors.",
    examples: [
      value(
        "x² + bx + c",
        `add(power("x", 2), multiply.implicit(5, "x"), 6)`,
        `factorTrinomial(input)`,
      ),
      value(
        "Negative b and c",
        `subtract(subtract(power("x", 2), "x"), 6)`,
        `factorTrinomial(input)`,
      ),
      value(
        "Two variables",
        `add(power("x", 2), multiply.implicit(5, "x", "y"), multiply.implicit(6, power("y", 2)))`,
        `factorTrinomial(input)`,
      ),
      value(
        "A leading coefficient other than 1",
        `add(subtract(multiply.implicit(2, power("x", 2)), multiply.implicit(7, "x")), 3)`,
        `factorTrinomial(input)`,
      ),
      value(
        "Doesn't factor over the integers",
        `add(power("x", 2), "x", 1)`,
        `factorTrinomial(input)`,
      ),
    ],
  },
  {
    id: "cubes-grouping",
    title: "Cubes and grouping",
    intro:
      "Sums and differences of cubes, and four-term polynomials factored by grouping the first two terms and the last two.",
    examples: [
      value(
        "Difference of cubes",
        `subtract(power("x", 3), 8)`,
        `factorDifferenceOfCubes(input)`,
      ),
      value(
        "Sum of cubes",
        `add(multiply.implicit(8, power("x", 3)), power("y", 3))`,
        `factorSumOfCubes(input)`,
      ),
      value(
        "Grouping",
        `add(power("x", 3), multiply.implicit(2, power("x", 2)), multiply.implicit(3, "x"), 6)`,
        `factorByGrouping(input)`,
      ),
      value(
        "A grouping that fails",
        `add(power("x", 3), multiply.implicit(2, power("x", 2)), multiply.implicit(3, "x"), 5)`,
        `factorByGrouping(input)`,
      ),
    ],
  },
  {
    id: "factor",
    title: "Factoring completely",
    intro:
      "factor applies the methods in textbook order (GCF, then special patterns and trinomials, then grouping) to every polynomial in a node, and repeats on each new factor. A method is a plain function, so apps can pass their own.",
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
        "Only some methods",
        `subtract(multiply.implicit(2, power("x", 2)), 18)`,
        `factor(input, { methods: [factorGcf] })`,
        "methods chooses which methods factor may use; factoringMethods lists the built-in ones in textbook order.",
      ),
      value(
        "A custom factoring method",
        `subtract(multiply.implicit(3, power("x", 2)), 6)`,
        `const realSquares = (polynomial) =>
  equals(polynomial, subtract(power("x", 2), 2))
    ? multiply.implicit(
        grouped(subtract("x", sqrt(2))),
        grouped(add("x", sqrt(2))),
      )
    : undefined;
return factor(input, { methods: [...factoringMethods, realSquares] });`,
        "factor accepts custom methods alongside the built-in ones, and repeats them on each new factor: the GCF comes out first, then x² − 2 factors over the reals.",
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
    id: "evaluate",
    title: "Evaluating",
    intro:
      "evaluateExact gives an expression's value as a struct, with the values of its symbols in a scope: an exact rational when there is one, and an approximate number when not. evaluateFloat gives it as a JavaScript number. compileFloat turns an expression into a fast function of one variable, for evaluating at many points. evaluationProblems says why an expression has no value from a scope, so an app checks once and then evaluates as often as it needs.",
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
        "Irrational values",
        `add(1, sqrt(2))`,
        `evaluateExact(input)`,
        "An irrational value, or one too large to work out exactly, comes back as an approximate number, with at most 15 significant digits: a double holds 15 to 17, and rounding can spoil the last.",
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
        `scopeName(input)`,
        "A scope is keyed by name, and scopeName gives the key for any symbol.",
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
];
