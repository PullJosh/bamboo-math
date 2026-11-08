// Every card on the compute Examples tab. `input` and `code` are run against
// structs and compute (see `run.ts`): `input` builds the node a card starts
// from, and `code` is run with it in scope as `input`. A computation card's
// code returns a Computation, or `{ computation, rules }` when its steps come
// from custom rules that describing them needs. A value card's code returns
// anything else, such as a number from `evaluate`, shown as it is.

export type Example =
  /** Code returning a computation, shown with its trace. */
  | {
      kind: "computation";
      title: string;
      input: string;
      code: string;
      note?: string;
    }
  /** Code returning paths, from `findMatches`, highlighted on the input. */
  | {
      kind: "matches";
      title: string;
      input: string;
      code: string;
      note?: string;
    }
  /** Code returning any other value, such as a number, shown as JSON. */
  | {
      kind: "value";
      title: string;
      input: string;
      code: string;
      note?: string;
    }
  /** Code that compute rejects by throwing. */
  | {
      kind: "error";
      title: string;
      input: string;
      code: string;
      note?: string;
    };

export interface Section {
  id: string;
  title: string;
  intro: string;
  examples: Example[];
}

const computation = (
  title: string,
  input: string,
  code: string,
  note?: string,
): Example => ({
  kind: "computation",
  title,
  input,
  code,
  ...(note && { note }),
});

const value = (
  title: string,
  input: string,
  code: string,
  note?: string,
): Example => ({ kind: "value", title, input, code, ...(note && { note }) });

/** A custom rule an app might define: `a - a → 0`. */
const subtractSelfRule = `const subtractSelf = defineRule({
  id: "app.subtractSelf",
  validity: "valid",
  match(node) {
    if (node.kind !== "apply" || node.operator !== "subtract") return undefined;
    const [a, b] = node.args;
    return equals(a, b) ? { term: a } : undefined;
  },
  rewrite: () => ({
    result: integer(0),
    highlights: [{ before: [["args", 0], ["args", 1]], after: [[]], role: "same" }],
  }),
  describe: ({ term }) => ["Anything minus itself is 0: ", { math: subtract(term, term) }],
});`;

export const sections: Section[] = [
  {
    id: "arithmetic",
    title: "Arithmetic",
    intro:
      "simplifyArithmetic evaluates numbers and drops trivial parts. Other operations use the same rules for cleanup, so cleanup always shows as its own steps.",
    examples: [
      computation(
        "Numbers and identities",
        `add(multiply(2, 3), multiply("x", 1), 0, negate(negate("a")))`,
        `simplifyArithmetic(input)`,
      ),
      computation(
        "Inside an equation",
        `eq(add("x", 0), subtract(5, rational(-2)))`,
        `simplifyArithmetic(input)`,
        "Every subexpression is simplified, so both sides of a relation are.",
      ),
      computation(
        "Signs of terms",
        `subtract(add("x", rational(-3)), negate("y"))`,
        `simplifyArithmetic(input)`,
        "Adding a negative becomes subtracting, and subtracting a negative becomes adding.",
      ),
      computation(
        "Keeps how numbers were written",
        `multiply.dot(decimal("0.5"), 3, grouped(add("y", 1), "square"))`,
        `simplifyArithmetic(input)`,
        "The product stays a decimal and the untouched bracketed sum keeps its node and style.",
      ),
      computation(
        "Only inside at",
        `eq(add("x", 0), add("y", 0))`,
        `simplifyArithmetic(input, { at: ["operands", 1] })`,
      ),
      computation(
        "Nothing to do",
        `add(multiply.implicit(2, "x"), 1)`,
        `simplifyArithmetic(input)`,
        "The same node comes back with no steps.",
      ),
    ],
  },
  {
    id: "like-terms",
    title: "Combining like terms",
    intro:
      "combineLikeTerms combines terms whose variable parts match. Each group is highlighted with the term it became, and the result is in descending degree.",
    examples: [
      computation(
        "Integer coefficients",
        `add(multiply.implicit(3, "x"), 5, multiply.implicit(2, "x"))`,
        `combineLikeTerms(input)`,
      ),
      computation(
        "Several groups",
        `add(5, "x", power("x", 2), multiply.implicit(2, "x"), multiply.implicit(3, power("x", 2)), 1)`,
        `combineLikeTerms(input)`,
      ),
      computation(
        "Rational coefficients",
        `add(multiply.implicit(fraction(1, 2), "x"), multiply.implicit(fraction(1, 3), "x"))`,
        `combineLikeTerms(input)`,
      ),
      computation(
        "Several variables",
        `add(multiply.implicit("x", "y"), multiply.implicit(2, "y", "x"), "x")`,
        `combineLikeTerms(input)`,
        "xy and yx are like terms: variables are compared, not written order.",
      ),
      computation(
        "Opaque parts",
        `add(multiply.implicit(3, call.bare(constants.sin, "x")), multiply.implicit(2, call.bare(constants.sin, "x")))`,
        `combineLikeTerms(input)`,
        "sin x isn't a polynomial, so it is treated as one atom, and 3 sin x and 2 sin x still combine.",
      ),
      computation(
        "Terms that cancel",
        `subtract(add(multiply.implicit(3, "x"), 5), multiply.implicit(3, "x"))`,
        `combineLikeTerms(input)`,
        "The 0x left behind is cleaned up in steps of its own.",
      ),
      computation(
        "Nothing to do",
        `add("x", "y", 1)`,
        `combineLikeTerms(input)`,
      ),
    ],
  },
  {
    id: "expand",
    title: "Expanding",
    intro:
      "expand multiplies out products and powers of sums, then combines like terms. Each distribution nests multiplying out and tidying each partial product as substeps.",
    examples: [
      computation(
        "Product of binomials",
        `multiply.implicit(grouped(add("x", 2)), grouped(subtract("x", 3)))`,
        `expand(input)`,
      ),
      computation(
        "Without combining",
        `multiply.implicit(grouped(add("x", 2)), grouped(subtract("x", 3)))`,
        `expand(input, { combine: false })`,
        "combine: false stops at the distributed form.",
      ),
      computation(
        "Power of a sum",
        `power(grouped(add("x", 1)), 3)`,
        `expand(input)`,
      ),
      computation(
        "Distributing a negative",
        `subtract("x", grouped(add(multiply.implicit(2, "x"), 1)))`,
        `expand(input)`,
      ),
      computation(
        "Nested products",
        `multiply.implicit(2, grouped(add("x", multiply.implicit(grouped(add("x", 1)), grouped(add("x", 2))))))`,
        `expand(input)`,
        "The inner product expands first, then the outer one.",
      ),
      computation(
        "Both sides of an equation",
        `eq(multiply.implicit(grouped(add("x", 1)), grouped(add("x", 1))), multiply.implicit(2, grouped(add("x", 3))))`,
        `expand(input)`,
      ),
      computation(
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
      computation(
        "By x",
        `add(multiply.implicit("a", "x"), multiply.implicit("b", "x"), "c")`,
        `collect(input, "x")`,
      ),
      computation(
        "Several powers",
        `add(multiply.implicit("a", power("x", 2)), multiply.implicit("b", "x"), multiply.implicit("c", power("x", 2)), "d", multiply.implicit(2, "x"))`,
        `collect(input, "x")`,
      ),
      computation(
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
      "solveFor solves an equation for a variable when it is linear or quadratic in it, treating every other symbol as a number. It returns the steps to variable = …, each value with no ±, and a problem when it can't solve.",
    examples: [
      computation(
        "Linear",
        `eq(add(multiply.implicit(2, "x"), multiply.implicit(3, "y")), 6)`,
        `solveFor(input, "y")`,
      ),
      computation(
        "A coefficient with another variable",
        `eq(add(multiply.implicit("x", "y"), "y"), 1)`,
        `solveFor(input, "y")`,
      ),
      computation(
        "A square root",
        `eq(add(power("x", 2), power("y", 2)), 16)`,
        `solveFor(input, "y")`,
      ),
      computation(
        "The quadratic formula",
        `eq(add(power("y", 2), "y"), "x")`,
        `solveFor(input, "y")`,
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
      computation(
        "Numeric and variable",
        `add(multiply.implicit(6, power("x", 3)), multiply.implicit(9, power("x", 2)))`,
        `factorGcf(input)`,
      ),
      computation(
        "Several variables",
        `add(multiply.implicit(6, "x", "y"), multiply.implicit(9, "y"))`,
        `factorGcf(input)`,
      ),
      computation(
        "Negative leading coefficient",
        `add(negate(multiply.implicit(2, power("x", 2))), multiply.implicit(4, "x"))`,
        `factorGcf(input)`,
      ),
      computation(
        "Negative GCF turned off",
        `add(negate(multiply.implicit(2, power("x", 2))), multiply.implicit(4, "x"))`,
        `factorGcf(input, { negativeGcf: false })`,
      ),
      computation(
        "Rational coefficients",
        `add(multiply.implicit(fraction(1, 2), "x"), fraction(1, 3))`,
        `factorGcf(input)`,
        "The GCF is the gcd of the numerators over the lcm of the denominators.",
      ),
      computation(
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
      "Difference of squares and perfect-square trinomials. Highlights identify a and b.",
    examples: [
      computation(
        "Difference of squares",
        `subtract(power("x", 2), 9)`,
        `factorDifferenceOfSquares(input)`,
      ),
      computation(
        "With a leading coefficient",
        `subtract(multiply.implicit(4, power("x", 2)), 25)`,
        `factorDifferenceOfSquares(input)`,
      ),
      computation(
        "Two variables",
        `subtract(power("x", 2), power("y", 2))`,
        `factorDifferenceOfSquares(input)`,
      ),
      computation(
        "Perfect square",
        `add(power("x", 2), multiply.implicit(6, "x"), 9)`,
        `factorPerfectSquare(input)`,
      ),
      computation(
        "Perfect square with a minus",
        `add(subtract(multiply.implicit(4, power("x", 2)), multiply.implicit(12, "x", "y")), multiply.implicit(9, power("y", 2)))`,
        `factorPerfectSquare(input)`,
      ),
      computation(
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
      "x² + bx + c by finding two numbers, and ax² + bx + c by the AC method, which shows its work as substeps.",
    examples: [
      computation(
        "x² + bx + c",
        `add(power("x", 2), multiply.implicit(5, "x"), 6)`,
        `factorTrinomial(input)`,
      ),
      computation(
        "Negative b and c",
        `subtract(subtract(power("x", 2), "x"), 6)`,
        `factorTrinomial(input)`,
      ),
      computation(
        "Two variables",
        `add(power("x", 2), multiply.implicit(5, "x", "y"), multiply.implicit(6, power("y", 2)))`,
        `factorTrinomial(input)`,
      ),
      computation(
        "AC method",
        `add(subtract(multiply.implicit(2, power("x", 2)), multiply.implicit(7, "x")), 3)`,
        `factorAc(input)`,
      ),
      computation(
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
      computation(
        "Difference of cubes",
        `subtract(power("x", 3), 8)`,
        `factorDifferenceOfCubes(input)`,
      ),
      computation(
        "Sum of cubes",
        `add(multiply.implicit(8, power("x", 3)), power("y", 3))`,
        `factorSumOfCubes(input)`,
      ),
      computation(
        "Grouping",
        `add(power("x", 3), multiply.implicit(2, power("x", 2)), multiply.implicit(3, "x"), 6)`,
        `factorByGrouping(input)`,
      ),
      computation(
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
      "factor applies the methods in textbook order (GCF, then special patterns and trinomials, then grouping) and repeats on each new factor. Several methods nest under one step.",
    examples: [
      computation(
        "GCF, then a difference of squares",
        `subtract(multiply.implicit(2, power("x", 2)), 18)`,
        `factor(input)`,
      ),
      computation(
        "GCF, then a trinomial",
        `add(multiply.implicit(2, power("x", 2)), multiply.implicit(10, "x"), 12)`,
        `factor(input)`,
      ),
      computation(
        "GCF, then the AC method",
        `add(subtract(multiply.implicit(4, power("x", 3)), multiply.implicit(14, power("x", 2))), multiply.implicit(6, "x"))`,
        `factor(input)`,
      ),
      computation(
        "Grouping, then a difference of squares",
        `subtract(subtract(add(power("x", 3), multiply.implicit(2, power("x", 2))), multiply.implicit(9, "x")), 18)`,
        `factor(input)`,
      ),
      computation(
        "A difference of squares twice",
        `subtract(power("x", 4), 1)`,
        `factor(input)`,
      ),
      computation(
        "Both sides of an equation",
        `eq(subtract(power("x", 2), 9), add(power("x", 2), multiply.implicit(5, "x"), 6))`,
        `factor(input)`,
      ),
      computation(
        "One side, with at",
        `eq(subtract(power("x", 2), 9), add(power("x", 2), multiply.implicit(5, "x"), 6))`,
        `factor(input, { at: ["operands", 1] })`,
      ),
      computation(
        "Only some methods",
        `subtract(multiply.implicit(2, power("x", 2)), 18)`,
        `factor(input, { methods: [factoringMethods[0]] })`,
        "factoringMethods lists the built-in methods in order; here only GCF is allowed.",
      ),
      computation(
        "Prime",
        `add(power("x", 2), 1)`,
        `factor(input)`,
        "Nothing factors over the integers, so the same node comes back with no steps.",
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
    id: "custom",
    title: "Custom rules",
    intro:
      "Apps define rules with defineRule, the same API the built-in rules use, and run them with applyRule, applyUntilDone, and findMatches. andThen chains computations, and describeStep and describeStepText put steps into words.",
    examples: [
      computation(
        "Defining and applying a rule",
        `eq(add(subtract("x", "x"), subtract("y", "y")), 0)`,
        `${subtractSelfRule}
return { computation: applyRule(input, subtractSelf), rules: [subtractSelf] };`,
        "applyRule makes one bottom-up pass, with one step per match. describeStep needs the rule passed in to describe its steps.",
      ),
      computation(
        "At one path",
        `eq(add(subtract("x", "x"), subtract("y", "y")), 0)`,
        `${subtractSelfRule}
const computation = applyRule(input, subtractSelf, {
  at: ["operands", 0, "args", 1],
});
return { computation, rules: [subtractSelf] };`,
      ),
      {
        kind: "error",
        title: "At a path the rule doesn't match",
        input: `eq(add(subtract("x", "x"), subtract("y", "y")), 0)`,
        code: `${subtractSelfRule}
return applyRule(input, subtractSelf, { at: ["operands", 1] });`,
        note: "With at, applyRule throws rather than doing nothing, so a click-to-apply UI fails loudly.",
      },
      computation(
        "Repeating until done",
        `power("x", 4)`,
        `const peel = defineRule({
  id: "app.peelPower",
  validity: "valid",
  match(node) {
    if (node.kind !== "apply" || node.operator !== "power") return undefined;
    const [base, exponent] = node.args;
    const n = Number(exponent.numerator);
    return n >= 2 ? { base, n } : undefined;
  },
  rewrite: (node, { base, n }) => ({
    result: multiply.dot(base, n === 2 ? base : power(base, n - 1)),
  }),
  describe: ({ n }) => [\`Peel one factor off a power of \${n}\`],
});
return { computation: applyUntilDone(input, peel), rules: [peel] };`,
        "applyUntilDone makes passes until nothing matches, and throws past maxSteps.",
      ),
      {
        kind: "matches",
        title: "Finding matches",
        input: `eq(add(subtract("x", "x"), subtract("x", "y")), subtract(1, 1))`,
        code: `${subtractSelfRule}
return findMatches(input, subtractSelf);`,
        note: "findMatches lists where a rule applies without rewriting anything, for offering “you could apply this here”.",
      },
      computation(
        "A custom factoring method",
        `subtract(multiply.implicit(3, power("x", 2)), 6)`,
        `const realSquares = defineRule({
  id: "app.realDifferenceOfSquares",
  validity: "valid",
  match: (node) =>
    equals(node, subtract(power("x", 2), 2)) ? {} : undefined,
  rewrite: () => ({
    result: multiply.implicit(
      grouped(subtract("x", sqrt(2))),
      grouped(add("x", sqrt(2))),
    ),
  }),
  describe: () => ["Factor x² − 2 over the reals"],
});
const computation = factor(input, {
  methods: [...factoringMethods, realSquares],
});
return { computation, rules: [realSquares] };`,
        "factor accepts custom methods alongside the built-in ones.",
      ),
      computation(
        "One operation after another",
        `multiply.implicit(2, grouped(add("x", 3)))`,
        `andThen(expand(input), (node) => factor(node))`,
        "andThen runs the next computation on the first one's result and joins the steps.",
      ),
      value(
        "Steps as text",
        `multiply.implicit(grouped(add("x", 2)), grouped(subtract("x", 3)))`,
        `expand(input).steps.map((step) => describeStepText(step))`,
        "describeStepText writes a step's description as plain text, with math in toDebugString's notation.",
      ),
      value(
        "The built-in rules",
        `integer(0)`,
        `builtinRules.map((rule) => rule.id)`,
        "builtinRules lists every built-in rule, for describing steps or applying a single rule.",
      ),
    ],
  },
];
