// Every card on the structs Examples tab. `latex` is written by hand to show a
// person what the struct means; it is never generated from the struct. `code`
// is run against the structs package (see `evaluate.ts`) to produce what the
// card shows, so the JSON on screen is always what structs really builds.

/** One piece of math: what it looks like, and the code that builds it. */
export interface Built {
  latex: string;
  code: string;
}

export type Example =
  /** A node built by `code`, shown as JSON. */
  | {
      kind: "node";
      title: string;
      latex: string;
      code: string;
      /** Code for a `Context` the node is read in. */
      context?: string;
      note?: string;
    }
  /** One tree read in several contexts. */
  | {
      kind: "contexts";
      title: string;
      code: string;
      readings: { label: string; latex: string; context: string }[];
      note?: string;
    }
  /** Two trees compared with `equals` and `identical`. */
  | { kind: "compare"; title: string; a: Built; b: Built; note?: string }
  /** Every node in a tree with its path, from `visit`. */
  | { kind: "paths"; title: string; latex: string; code: string; note?: string }
  /** The free symbols of a tree, from `freeSymbols`. */
  | { kind: "free"; title: string; latex: string; code: string; note?: string }
  /** Code returning `{ before, after }` nodes. */
  | {
      kind: "transform";
      title: string;
      before: string;
      after: string;
      code: string;
      note?: string;
    }
  /** Code returning any value, shown as JSON. */
  | { kind: "value"; title: string; code: string; note?: string }
  /** Code returning an operator registry, shown as a table. */
  | { kind: "registry"; title: string; code: string; note?: string }
  /** A node built by `code` that `validate` reports problems with. */
  | {
      kind: "problems";
      title: string;
      latex?: string;
      code: string;
      note?: string;
    }
  /** Code that structs rejects by throwing. */
  | {
      kind: "error";
      title: string;
      latex?: string;
      code: string;
      note?: string;
    }
  /** Math structs has no way to represent yet. */
  | { kind: "missing"; title: string; latex: string; note?: string };

export interface Section {
  id: string;
  title: string;
  intro: string;
  examples: Example[];
}

const constantCards: [string, string, string][] = [
  ["pi", String.raw`\pi`, "Pi"],
  ["e", String.raw`e`, "Euler's number"],
  ["i", String.raw`i`, "The imaginary unit"],
  ["infinity", String.raw`\infty`, "Infinity"],
  ["reals", String.raw`\mathbb{R}`, "The real numbers"],
  ["complexes", String.raw`\mathbb{C}`, "The complex numbers"],
  ["rationals", String.raw`\mathbb{Q}`, "The rational numbers"],
  ["integers", String.raw`\mathbb{Z}`, "The integers"],
  ["naturals", String.raw`\mathbb{N}`, "The natural numbers"],
  ["sin", String.raw`\sin`, "Sine"],
  ["cos", String.raw`\cos`, "Cosine"],
  ["tan", String.raw`\tan`, "Tangent"],
  ["sec", String.raw`\sec`, "Secant"],
  ["csc", String.raw`\csc`, "Cosecant"],
  ["cot", String.raw`\cot`, "Cotangent"],
  ["arcsin", String.raw`\arcsin`, "Inverse sine"],
  ["arccos", String.raw`\arccos`, "Inverse cosine"],
  ["arctan", String.raw`\arctan`, "Inverse tangent"],
  ["ln", String.raw`\ln`, "Natural logarithm"],
  ["log", String.raw`\log`, "Logarithm"],
  ["exp", String.raw`\exp`, "Exponential function"],
];

export const sections: Section[] = [
  {
    id: "numbers",
    title: "Numbers",
    intro:
      "Every exact number is a rational in lowest terms, stored as integer strings. How it was written (decimal, fraction, percent, …) is kept in its style.",
    examples: [
      {
        kind: "node",
        title: "Integer",
        latex: "42",
        code: `integer(42)`,
      },
      {
        kind: "node",
        title: "Negative integer",
        latex: "-7",
        code: `integer(-7)`,
        note: "The sign lives on the numerator. negate(7) builds this same number: a minus on a number folds into it.",
      },
      {
        kind: "node",
        title: "Integer beyond JavaScript's safe range",
        latex: "123456789012345678901234567890",
        code: `integer("123456789012345678901234567890")`,
        note: "Digits are strings, so any size survives JSON.",
      },
      {
        kind: "node",
        title: "Rational with no style",
        latex: String.raw`\frac{3}{4}`,
        code: `rational(6, 8)`,
        note: "The 6/8 is not saved anywhere. rational() keeps only the reduced value, 3/4, and adds no style, so the JSON can't tell 6/8 from 3/4. To keep the written form, use fraction(6, 8) (see “Fraction kept as written”).",
      },
      {
        kind: "node",
        title: "Plain JavaScript numbers",
        latex: "1 + 0.5",
        code: `add(1, 0.5)`,
        note: "Builders accept numbers in place of nodes. They become rationals with no style, so 0.5 is stored as 1/2 and the decimal form is lost.",
      },
      {
        kind: "node",
        title: "Decimal with a trailing zero",
        latex: "0.50",
        code: `decimal("0.50")`,
        note: "The value is 1/2; the style records only the formatting choice, 2 places, which is more than the value needs.",
      },
      {
        kind: "node",
        title: "Negative decimal",
        latex: "-2.75",
        code: `decimal("-2.75")`,
      },
      {
        kind: "node",
        title: "Fraction kept as written",
        latex: String.raw`\frac{2}{4}`,
        code: `fraction(2, 4)`,
        note: "The value reduces to 1/2. The style keeps a scale of 2 (both parts as written are twice the value's), so a checker can tell the student didn't simplify.",
      },
      {
        kind: "node",
        title: "Negative fraction",
        latex: String.raw`-\frac{3}{4}`,
        code: `rational(-3, 4)`,
        note: "By default a negative fraction has its minus outside the bar.",
      },
      {
        kind: "node",
        title: "Minus on the numerator",
        latex: String.raw`\frac{-3}{4}`,
        code: `fraction(-3, 4)`,
        note: 'The style records sign: "numerator".',
      },
      {
        kind: "node",
        title: "Mixed number",
        latex: String.raw`1\tfrac{1}{2}`,
        code: `mixed(1, 1, 2)`,
      },
      {
        kind: "node",
        title: "Negative mixed number",
        latex: String.raw`-2\tfrac{1}{3}`,
        code: `mixed(-2, 1, 3)`,
        note: "A negative whole part negates the whole number: −(2 + 1/3), not −2 + 1/3.",
      },
      {
        kind: "node",
        title: "Percent",
        latex: String.raw`12.5\%`,
        code: `percent("12.5")`,
        note: "The value is 1/8.",
      },
      {
        kind: "node",
        title: "Scientific notation",
        latex: String.raw`6.022 \times 10^{23}`,
        code: `scientific("6.022", 23)`,
      },
      {
        kind: "node",
        title: "Scientific notation, negative exponent",
        latex: String.raw`1.60 \times 10^{-19}`,
        code: `scientific("1.60", -19)`,
      },
      {
        kind: "node",
        title: "Approximate number",
        latex: String.raw`\approx 3.14159`,
        code: `approximate("3.14159")`,
        note: "Not exact, unlike every rational. Significant digits are counted from the value.",
      },
      {
        kind: "node",
        title: "Approximate number with leading zeros",
        latex: String.raw`\approx 0.00120`,
        code: `approximate("0.00120")`,
        note: "Leading zeros aren't significant; the trailing zero is.",
      },
      {
        kind: "node",
        title: "Approximate number, given precision",
        latex: String.raw`\approx 2.7`,
        code: `approximate(2.7, 2)`,
      },
      {
        kind: "node",
        title: "Approximate number in scientific style",
        latex: String.raw`\approx 6.022 \times 10^{23}`,
        code: `withStyle(approximate("602200000000000000000000", 4), { notation: "scientific" })`,
        note: "There's no builder argument for this style, so withStyle() adds it.",
      },
    ],
  },
  {
    id: "names",
    title: "Symbols",
    intro:
      "A symbol is a name with no fixed meaning. Whether it is a variable, a function, or an indexed family is up to a context, not the tree.",
    examples: [
      { kind: "node", title: "Single letter", latex: "x", code: `symbol("x")` },
      {
        kind: "node",
        title: "Greek letter",
        latex: String.raw`\theta`,
        code: `symbol("θ")`,
      },
      {
        kind: "node",
        title: "Word",
        latex: String.raw`\mathit{speed}`,
        code: `symbol("speed")`,
      },
      {
        kind: "node",
        title: "Emoji",
        latex: String.raw`\text{🍎}`,
        code: `symbol("🍎")`,
        note: "Any Unicode string is a name.",
      },
      {
        kind: "node",
        title: "Strings stand for symbols",
        latex: "x + y",
        code: `add("x", "y")`,
        note: 'Builders turn a string into a symbol, so "x" is symbol("x").',
      },
      {
        kind: "node",
        title: "Numeric subscript",
        latex: "x_1",
        code: `symbol("x", 1)`,
        note: "Whether x₁ is its own variable or entry 1 of x is decided by context. See Context.",
      },
      {
        kind: "node",
        title: "Symbolic subscript",
        latex: "a_n",
        code: `symbol("a", "n")`,
      },
      {
        kind: "node",
        title: "Expression as a subscript",
        latex: "a_{n+1}",
        code: `symbol("a", add("n", 1))`,
      },
      {
        kind: "node",
        title: "Word subscript",
        latex: String.raw`v_{\text{max}}`,
        code: `symbol("v", "max")`,
      },
    ],
  },
  {
    id: "constants",
    title: "Known constants",
    intro:
      "Names with a fixed meaning that no context can rebind: numbers, number sets, and built-in functions. Each is available as constants.<name>.",
    examples: [
      ...constantCards.map(([name, latex, title]): Example => ({
        kind: "node",
        title,
        latex,
        code: `constants.${name}`,
      })),
    ],
  },
  {
    id: "arithmetic",
    title: "Arithmetic",
    intro:
      "Operations are apply nodes naming an operator id. Trees are structural: nothing is flattened, reordered, or simplified.",
    examples: [
      { kind: "node", title: "Addition", latex: "x + 1", code: `add("x", 1)` },
      {
        kind: "node",
        title: "Addition of many terms",
        latex: "a + b + c",
        code: `add("a", "b", "c")`,
        note: "add is n-ary: one node with three arguments.",
      },
      {
        kind: "node",
        title: "Nested addition",
        latex: "a + b + c",
        code: `add(add("a", "b"), "c")`,
        note: "Looks the same as the one above, but it's a different tree. Structs don't flatten.",
      },
      {
        kind: "node",
        title: "Adding zero is kept",
        latex: "x + 0",
        code: `add("x", 0)`,
        note: "Simplifying is compute's job.",
      },
      {
        kind: "node",
        title: "Subtraction",
        latex: "x - y",
        code: `subtract("x", "y")`,
        note: "A sum with a negated term: add(x, negate(y)). A negative term after the first is written as subtraction.",
      },
      {
        kind: "node",
        title: "Polynomial",
        latex: "3x^2 - 2x + 5",
        code: `add(
  multiply(3, power("x", 2)),
  negate(multiply(2, "x")),
  5,
)`,
        note: "One sum of three terms, whatever mix of + and − joins them.",
      },
      {
        kind: "node",
        title: "Negation",
        latex: "-x",
        code: `negate("x")`,
      },
      {
        kind: "node",
        title: "Plus or minus",
        latex: String.raw`x \pm 1`,
        code: `plusMinus("x", 1)`,
        note: "± is unary only: this is the sum x + (±1), the same shape as subtraction.",
      },
      {
        kind: "node",
        title: "Unary plus or minus",
        latex: String.raw`\pm 3`,
        code: `plusMinus(3)`,
        note: "The plusMinus operator, which always has one argument.",
      },
      {
        kind: "node",
        title: "Both solutions at once",
        latex: String.raw`x = \pm\sqrt{2}`,
        code: `eq("x", plusMinus(sqrt(2)))`,
      },
      {
        kind: "node",
        title: "Multiplication with no style",
        latex: "a \\cdot b",
        code: `multiply("a", "b")`,
      },
      {
        kind: "node",
        title: "Implicit multiplication",
        latex: "2x",
        code: `multiply.implicit(2, "x")`,
        note: "multiply.implicit, .times, and .dot set the multiplication style.",
      },
      {
        kind: "compare",
        title: "multiply.implicit is shorthand",
        a: { latex: "2x", code: `multiply.implicit(2, "x")` },
        b: {
          latex: "2x",
          code: `apply("multiply", [2, "x"], { sign: "implicit" })`,
        },
        note: "The same node, built the long way.",
      },
      {
        kind: "node",
        title: "Times sign",
        latex: String.raw`3 \times 4`,
        code: `multiply.times(3, 4)`,
      },
      {
        kind: "node",
        title: "Dot",
        latex: String.raw`3 \cdot 4`,
        code: `multiply.dot(3, 4)`,
      },
      {
        kind: "node",
        title: "Division with no style",
        latex: String.raw`\frac{x}{2}`,
        code: `divide("x", 2)`,
        note: "With no style, a quotient is written with a fraction bar. divide.slash and .obelus set its notation.",
      },
      {
        kind: "node",
        title: "Division with a slash",
        latex: "x / 2",
        code: `divide.slash("x", 2)`,
      },
      {
        kind: "node",
        title: "Division with an obelus",
        latex: String.raw`6 \div 3`,
        code: `divide.obelus(6, 3)`,
      },
      {
        kind: "node",
        title: "Power",
        latex: "x^2",
        code: `power("x", 2)`,
      },
      {
        kind: "node",
        title: "Tower of powers",
        latex: "2^{3^2}",
        code: `power(2, power(3, 2))`,
        note: "Powers group to the right, so the tower is 2^(3^2).",
      },
      {
        kind: "node",
        title: "Euler's identity, left side",
        latex: String.raw`e^{i\pi}`,
        code: `power(
  constants.e,
  multiply.implicit(constants.i, constants.pi),
)`,
      },
      {
        kind: "node",
        title: "Square root",
        latex: String.raw`\sqrt{x}`,
        code: `sqrt("x")`,
        note: "sqrt() is root() with index 2. There is no separate square-root node.",
      },
      {
        kind: "node",
        title: "Cube root",
        latex: String.raw`\sqrt[3]{8}`,
        code: `root(8, 3)`,
        note: "root(radicand, index): the radicand comes first.",
      },
      {
        kind: "node",
        title: "Absolute value",
        latex: "|x - 2|",
        code: `abs(subtract("x", 2))`,
      },
      {
        kind: "node",
        title: "Absolute value as a function",
        latex: String.raw`\operatorname{abs}(x)`,
        code: `abs.function("x")`,
        note: "Bars are the default. abs.function sets the notation.",
      },
      {
        kind: "node",
        title: "Factorial",
        latex: "n!",
        code: `factorial("n")`,
      },
      {
        kind: "node",
        title: "Explicit parentheses",
        latex: "2(x + 1)",
        code: `multiply.implicit(2, grouped(add("x", 1)))`,
        note: 'grouped() records the parentheses in the style. Parentheses are the default; "square" and "curly" are the other options.',
      },
      {
        kind: "node",
        title: "Square brackets",
        latex: "3[x - 2]",
        code: `multiply.implicit(3, grouped(subtract("x", 2), "square"))`,
      },
      {
        kind: "node",
        title: "Nested grouping symbols",
        latex: String.raw`2\{3[4(x + 1)]\}`,
        code: `multiply.implicit(
  2,
  grouped(
    multiply.implicit(
      3,
      grouped(multiply.implicit(4, grouped(add("x", 1))), "square"),
    ),
    "curly",
  ),
)`,
        note: "Each level records which symbols it was written with.",
      },
      {
        kind: "node",
        title: "Redundant parentheses are kept",
        latex: "(ab) + c",
        code: `add(
  grouped(multiply.implicit("a", "b")),
  "c",
)`,
      },
      {
        kind: "node",
        title: "Parentheses around a symbol",
        latex: "(x)",
        code: `grouped("x")`,
        note: "Any kind of node can be grouped, not only operator applications.",
      },
      {
        kind: "node",
        title: "Parentheses around a negative number",
        latex: "2(-3)",
        code: `multiply.implicit(2, grouped(integer(-3)))`,
      },
      {
        kind: "node",
        title: "Quadratic formula",
        latex: String.raw`\frac{-b \pm \sqrt{b^2 - 4ac}}{2a}`,
        code: `divide(
  plusMinus(
    negate("b"),
    sqrt(subtract(power("b", 2), multiply.implicit(4, "a", "c"))),
  ),
  multiply.implicit(2, "a"),
)`,
      },
    ],
  },
  {
    id: "operators",
    title: "Operator registry",
    intro:
      "Apply nodes refer to operators by id. The definitions live in a registry, not in the tree, and say only what an operator means (arity, commutativity, associativity). How it's written belongs to each way of writing math; the optional debug fields are only for toDebugString.",
    examples: [
      {
        kind: "registry",
        title: "Some built-in operators",
        code: `Object.fromEntries(
  ["add", "multiply", "divide", "power"].map((id) => [id, operatorDefinition(id)]),
)`,
        note: "Every context knows the built-in operators. A context can add more, or override one by reusing its id.",
      },
      {
        kind: "value",
        title: "Looking up an operator",
        code: `operatorDefinition("power")`,
      },
      {
        kind: "value",
        title: "Looking up an unknown operator",
        code: `operatorDefinition("mod") ?? null`,
        note: "Unknown ids give undefined unless a context defines them. See Context.",
      },
    ],
  },
  {
    id: "logic",
    title: "Logic",
    intro:
      "and, or, and not are operators like any other, written ∧, ∨ and ¬ unless their style asks for words. compute's holds tests them.",
    examples: [
      {
        kind: "node",
        title: "And",
        latex: String.raw`x > 0 \text{ and } x < 5`,
        code: `withStyle(and(gt("x", 0), lt("x", 5)), { notation: "words" })`,
        note: "Compare the chain 0 < x < 5 under Relations.",
      },
      {
        kind: "node",
        title: "Or",
        latex: String.raw`x < -1 \text{ or } x > 1`,
        code: `withStyle(or(lt("x", -1), gt("x", 1)), { notation: "words" })`,
      },
      {
        kind: "node",
        title: "Not",
        latex: String.raw`\text{not } (x = 0)`,
        code: `withStyle(not(eq("x", 0)), { notation: "words" })`,
      },
      {
        kind: "node",
        title: "Two solutions",
        latex: String.raw`x = 2 \text{ or } x = -2`,
        code: `withStyle(or(eq("x", 2), eq("x", -2)), { notation: "words" })`,
      },
    ],
  },
  {
    id: "relations",
    title: "Relations",
    intro:
      "A relation is a chain of operands joined by =, ≠, <, ≤, >, ≥. An equation is a chain of length one.",
    examples: [
      {
        kind: "node",
        title: "Equation",
        latex: "2x + 3 = 7",
        code: `eq(
  add(multiply.implicit(2, "x"), 3),
  7,
)`,
      },
      {
        kind: "node",
        title: "Not equal",
        latex: String.raw`x \neq 0`,
        code: `ne("x", 0)`,
      },
      { kind: "node", title: "Less than", latex: "x < 5", code: `lt("x", 5)` },
      {
        kind: "node",
        title: "Less than or equal",
        latex: String.raw`x \le 5`,
        code: `le("x", 5)`,
      },
      {
        kind: "node",
        title: "Greater than",
        latex: "y > -1",
        code: `gt("y", -1)`,
      },
      {
        kind: "node",
        title: "Greater than or equal",
        latex: String.raw`y \ge 0`,
        code: `ge("y", 0)`,
      },
      {
        kind: "node",
        title: "Compound inequality",
        latex: String.raw`1 < x \le 3`,
        code: `chain(1, "lt", "x", "le", 3)`,
        note: "One relation node with two operators and three operands.",
      },
      {
        kind: "node",
        title: "Chain of equalities",
        latex: "a = b = c",
        code: `chain("a", "eq", "b", "eq", "c")`,
      },
      {
        kind: "node",
        title: "Function definition",
        latex: "f(x) = x^2",
        code: `eq(call("f", "x"), power("x", 2))`,
        note: "Just an equation with a call on the left. Nothing marks it as a definition.",
      },
      {
        kind: "node",
        title: "System of equations",
        latex: String.raw`\begin{cases} x + y = 10 \\ x - y = 2 \end{cases}`,
        code: `system(
  eq(add("x", "y"), 10),
  eq(subtract("x", "y"), 2),
)`,
      },
      {
        kind: "node",
        title: "System of inequalities",
        latex: String.raw`\begin{cases} y \ge 0 \\ y < 2x + 1 \end{cases}`,
        code: `system(
  ge("y", 0),
  lt("y", add(multiply.implicit(2, "x"), 1)),
)`,
      },
    ],
  },
  {
    id: "sets",
    title: "Sets",
    intro:
      "Finite sets, intervals, and set-builder notation are nodes. Union, intersection, and difference are operators.",
    examples: [
      {
        kind: "node",
        title: "Finite set",
        latex: String.raw`\{1, 2, 3\}`,
        code: `finiteSet(1, 2, 3)`,
      },
      {
        kind: "node",
        title: "Solution set",
        latex: String.raw`\{-2, 2\}`,
        code: `finiteSet(-2, 2)`,
      },
      {
        kind: "node",
        title: "Empty set written with braces",
        latex: String.raw`\{\}`,
        code: `finiteSet()`,
      },
      {
        kind: "node",
        title: "Empty set written with ∅",
        latex: String.raw`\varnothing`,
        code: `emptySet()`,
        note: "A finite set with no elements, styled. There's no separate empty-set kind.",
      },
      {
        kind: "node",
        title: "Half-open interval",
        latex: "[0, 1)",
        code: `interval("[", 0, 1, ")")`,
      },
      {
        kind: "node",
        title: "Closed interval",
        latex: "[a, b]",
        code: `interval("[", "a", "b", "]")`,
      },
      {
        kind: "node",
        title: "Unbounded interval",
        latex: String.raw`(-\infty, 3]`,
        code: `interval("(", negate(constants.infinity), 3, "]")`,
      },
      {
        kind: "node",
        title: "Open interval with outward square brackets",
        latex: "]0, 1[",
        code: `withStyle(interval("(", 0, 1, ")"), { openEnd: "outwardSquare" })`,
        note: "interval() takes no style, so withStyle() adds it.",
      },
      {
        kind: "node",
        title: "Union",
        latex: String.raw`(-\infty, 0) \cup (0, \infty)`,
        code: `union(
  interval("(", negate(constants.infinity), 0, ")"),
  interval("(", 0, constants.infinity, ")"),
)`,
      },
      {
        kind: "node",
        title: "Intersection",
        latex: String.raw`A \cap B`,
        code: `intersection("A", "B")`,
      },
      {
        kind: "node",
        title: "Set difference",
        latex: String.raw`\mathbb{R} \setminus \{0\}`,
        code: `setDifference(constants.reals, finiteSet(0))`,
      },
      {
        kind: "node",
        title: "Set-builder with a domain",
        latex: String.raw`\{\, 2k \mid k \in \mathbb{Z} \,\}`,
        code: `setBuilder(
  multiply.implicit(2, "k"),
  [["k", constants.integers]],
)`,
        note: "The even integers. k is bound by the set-builder.",
      },
      {
        kind: "node",
        title: "Set-builder with a condition",
        latex: String.raw`\{\, x \in \mathbb{R} \mid x > 0 \,\}`,
        code: `setBuilder("x", [["x", constants.reals]], [gt("x", 0)])`,
      },
      {
        kind: "node",
        title: "Set-builder with no domain",
        latex: String.raw`\{\, x \mid 0 < x < 1 \,\}`,
        code: `setBuilder("x", ["x"], [chain(0, "lt", "x", "lt", 1)])`,
      },
      {
        kind: "node",
        title: "Set-builder over points",
        latex: String.raw`\{\, (x, y) \mid x^2 + y^2 = 1 \,\}`,
        code: `setBuilder(
  tuple("x", "y"),
  ["x", "y"],
  [eq(add(power("x", 2), power("y", 2)), 1)],
)`,
        note: "The unit circle. Two bindings, one condition.",
      },
    ],
  },
  {
    id: "functions",
    title: "Functions",
    intro:
      "A call applies a function to arguments. The function can be a symbol, a built-in constant like sin, or a lambda.",
    examples: [
      { kind: "node", title: "Call", latex: "f(x)", code: `call("f", "x")` },
      {
        kind: "node",
        title: "Call with several arguments",
        latex: "g(x, y)",
        code: `call("g", "x", "y")`,
      },
      {
        kind: "node",
        title: "Built-in function",
        latex: String.raw`\sin(x)`,
        code: `call(constants.sin, "x")`,
        note: "sin is a known constant applied with call, not an operator.",
      },
      {
        kind: "node",
        title: "Function without parentheses",
        latex: String.raw`\sin x`,
        code: `call.bare(constants.sin, "x")`,
        note: "call.bare() records that the parentheses were left off. It takes one argument.",
      },
      {
        kind: "compare",
        title: "sin x vs. sin(x)",
        a: { latex: String.raw`\sin x`, code: `call.bare(constants.sin, "x")` },
        b: { latex: String.raw`\sin(x)`, code: `call(constants.sin, "x")` },
        note: "Leaving off the parentheses is style.",
      },
      {
        kind: "node",
        title: "Power of a function, exponent on the name",
        latex: String.raw`\sin^2 x`,
        code: `power.onFunction(call.bare(constants.sin, "x"), 2)`,
        note: "Stored as (sin x)², with style recording that the 2 was written on sin.",
      },
      {
        kind: "compare",
        title: "sin²x vs. (sin x)²",
        a: {
          latex: String.raw`\sin^2 x`,
          code: `power.onFunction(call.bare(constants.sin, "x"), 2)`,
        },
        b: {
          latex: String.raw`(\sin x)^2`,
          code: `power(grouped(call.bare(constants.sin, "x")), 2)`,
        },
        note: "The same tree; only how it was written differs: where the exponent goes, and the parentheses around sin x.",
      },
      {
        kind: "node",
        title: "Pythagorean identity",
        latex: String.raw`\sin^2\theta + \cos^2\theta = 1`,
        code: `eq(
  add(
    power.onFunction(call.bare(constants.sin, "θ"), 2),
    power.onFunction(call.bare(constants.cos, "θ"), 2),
  ),
  1,
)`,
      },
      {
        kind: "node",
        title: "Inverse trig function",
        latex: String.raw`\arctan(1)`,
        code: `call(constants.arctan, 1)`,
        note: "With no style, arcsin, arccos, and arctan are written with arc.",
      },
      {
        kind: "node",
        title: "Inverse trig function written with −1",
        latex: String.raw`\sin^{-1}(x)`,
        code: `call(withStyle(constants.arcsin, { notation: "inverse" }), "x")`,
        note: "Still the constant arcsin; the style records the sin⁻¹ notation. Only arcsin, arccos, and arctan accept this style.",
      },
      {
        kind: "compare",
        title: "arcsin vs. sin⁻¹",
        a: { latex: String.raw`\arcsin`, code: `constants.arcsin` },
        b: {
          latex: String.raw`\sin^{-1}`,
          code: `withStyle(constants.arcsin, { notation: "inverse" })`,
        },
        note: "The same function written two ways.",
      },
      {
        kind: "node",
        title: "Logarithm",
        latex: String.raw`\log(100)`,
        code: `call(constants.log, 100)`,
        note: "With no base, log is base 10.",
      },
      {
        kind: "node",
        title: "Logarithm with a base",
        latex: String.raw`\log_2 8`,
        code: `call.bare(constants.log, 8, 2)`,
        note: "The base is the call's optional second argument.",
      },
      {
        kind: "node",
        title: "Natural log",
        latex: String.raw`\ln(e)`,
        code: `call(constants.ln, constants.e)`,
      },
      {
        kind: "node",
        title: "Exponential function",
        latex: String.raw`\exp(x)`,
        code: `call(constants.exp, "x")`,
      },
      {
        kind: "node",
        title: "Nested calls",
        latex: "f(g(x))",
        code: `call("f", call("g", "x"))`,
      },
      {
        kind: "node",
        title: "Subscripted function",
        latex: "f_1(x)",
        code: `call(symbol("f", 1), "x")`,
      },
      {
        kind: "node",
        title: "Lambda",
        latex: String.raw`x \mapsto x^2 + 1`,
        code: `lambda(["x"], add(power("x", 2), 1))`,
        note: "Binds x in its body.",
      },
      {
        kind: "node",
        title: "Lambda of two variables",
        latex: String.raw`(x, y) \mapsto x + y`,
        code: `lambda(["x", "y"], add("x", "y"))`,
      },
      {
        kind: "node",
        title: "Calling a lambda",
        latex: String.raw`(x \mapsto x^2)(3)`,
        code: `call(lambda(["x"], power("x", 2)), 3)`,
      },
    ],
  },
  {
    id: "calculus",
    title: "Calculus",
    intro:
      "A derivative is of an expression with respect to a list of variables, one per differentiation, written d/dx, dy/dx, with primes or with dots. A function's derivative, f′, is a function itself. A limit binds its variable in its body and may come from one side. An integral is of a body with respect to a variable, with bounds or without: a definite integral binds its variable, and an indefinite one doesn't.",
    examples: [
      {
        kind: "node",
        title: "Derivative",
        latex: String.raw`\frac{d}{dx} x^2`,
        code: `derivative(power("x", 2), "x")`,
      },
      {
        kind: "node",
        title: "Derivative as a fraction",
        latex: String.raw`\frac{dy}{dx}`,
        code: `withStyle(derivative("y", "x"), { notation: "fraction" })`,
      },
      {
        kind: "node",
        title: "Second derivative",
        latex: String.raw`\frac{d^2y}{dx^2}`,
        code: `withStyle(derivative("y", "x", "x"), { notation: "fraction" })`,
        note: "One variable per differentiation: the order is how many there are.",
      },
      {
        kind: "node",
        title: "Mixed partial derivative",
        latex: String.raw`\frac{\partial^2 f}{\partial x \, \partial y}`,
        code: `withStyle(derivative("f", "x", "y"), {
  notation: "fraction",
  partial: true,
})`,
        note: "∂ instead of d is style: the value is the same.",
      },
      {
        kind: "node",
        title: "Prime notation",
        latex: "y''",
        code: `withStyle(derivative("y", "x", "x"), { notation: "prime" })`,
        note: "Primes don't name the variable, so whoever builds this fills it in.",
      },
      {
        kind: "node",
        title: "Dot notation",
        latex: String.raw`\dot{y}`,
        code: `withStyle(derivative("y", "t"), { notation: "dot" })`,
      },
      {
        kind: "node",
        title: "A function's derivative",
        latex: "f'(x)",
        code: `call(functionDerivative("f"), "x")`,
        note: "f′ is a function, called on x. It isn't the derivative of f(x): f′(2x) is not d/dx f(2x).",
      },
      {
        kind: "node",
        title: "A function's fourth derivative",
        latex: "f^{(4)}(x)",
        code: `call(
  withStyle(functionDerivative("f", 4), { notation: "parenthesizedOrder" }),
  "x",
)`,
      },
      {
        kind: "node",
        title: "Limit",
        latex: String.raw`\lim_{x \to 0} \frac{\sin x}{x}`,
        code: `limit(divide(call.bare(constants.sin, "x"), "x"), "x", 0)`,
      },
      {
        kind: "node",
        title: "One-sided limit",
        latex: String.raw`\lim_{x \to 0^+} \ln x`,
        code: `limit(call.bare(constants.ln, "x"), "x", 0, "right")`,
        note: "The side changes the value, so it's part of the node, not style.",
      },
      {
        kind: "node",
        title: "Limit at infinity",
        latex: String.raw`\lim_{x \to \infty} \frac{1}{x}`,
        code: `limit(divide(1, "x"), "x", constants.infinity)`,
      },
      {
        kind: "node",
        title: "Indefinite integral",
        latex: String.raw`\int x^2 \, dx`,
        code: `integral(power("x", 2), "x")`,
        note: "With no bounds, there's no bounds field at all.",
      },
      {
        kind: "node",
        title: "Definite integral",
        latex: String.raw`\int_0^1 x^2 \, dx`,
        code: `integral(power("x", 2), "x", 0, 1)`,
        note: "The bounds are one object, lower and upper, so an integral has both or neither.",
      },
      {
        kind: "node",
        title: "Improper integral",
        latex: String.raw`\int_1^\infty \frac{1}{x^2} \, dx`,
        code: `integral(divide(1, power("x", 2)), "x", 1, constants.infinity)`,
      },
      {
        kind: "node",
        title: "Double integral",
        latex: String.raw`\int \int xy \, dx \, dy`,
        code: `integral(integral(multiply("x", "y"), "x"), "y")`,
        note: "One integral inside another: the inner one is over x.",
      },
    ],
  },
  {
    id: "collections",
    title: "Vectors, matrices, and tuples",
    intro:
      "Ordered collections. A vector's orientation is meaning, since a row and a column multiply differently; brackets are style.",
    examples: [
      {
        kind: "node",
        title: "Column vector",
        latex: String.raw`\begin{bmatrix} 1 \\ 2 \\ 3 \end{bmatrix}`,
        code: `vector([1, 2, 3])`,
        note: "A vector is a column unless it says otherwise.",
      },
      {
        kind: "node",
        title: "Row vector",
        latex: String.raw`\begin{bmatrix} 1 & 2 & 3 \end{bmatrix}`,
        code: `vector([1, 2, 3], "row")`,
      },
      {
        kind: "node",
        title: "Vector in round brackets",
        latex: "(x, y)",
        code: `vector(["x", "y"], "row", { brackets: "round" })`,
        note: "Looks like the tuple below, but it's a vector.",
      },
      {
        kind: "node",
        title: "Vector in angle brackets",
        latex: String.raw`\langle 3, 4 \rangle`,
        code: `vector([3, 4], "row", { brackets: "angle" })`,
      },
      {
        kind: "node",
        title: "Matrix",
        latex: String.raw`\begin{bmatrix} 1 & 2 \\ 3 & 4 \end{bmatrix}`,
        code: `matrix([[1, 2], [3, 4]])`,
      },
      {
        kind: "node",
        title: "Matrix in round brackets",
        latex: String.raw`\begin{pmatrix} 1 & 0 \\ 0 & 1 \end{pmatrix}`,
        code: `matrix([[1, 0], [0, 1]], { brackets: "round" })`,
      },
      {
        kind: "node",
        title: "Non-square matrix of symbols",
        latex: String.raw`\begin{bmatrix} a & b & c \\ d & e & f \end{bmatrix}`,
        code: `matrix([["a", "b", "c"], ["d", "e", "f"]])`,
        note: 'Note that "e" here is the symbol e, not Euler\'s number (that is constants.e).',
      },
      {
        kind: "node",
        title: "Point",
        latex: "(1, 2)",
        code: `tuple(1, 2)`,
        note: "A tuple is in round brackets unless its style says otherwise.",
      },
      {
        kind: "node",
        title: "Point in three dimensions",
        latex: "(x, y, z)",
        code: `tuple("x", "y", "z")`,
      },
      {
        kind: "node",
        title: "A list with no brackets",
        latex: "1, 2",
        code: `tuple.bare(1, 2)`,
        note: 'An answer such as “list the solutions”: a tuple with brackets: "none".',
      },
      {
        kind: "node",
        title: "A point in one more pair of brackets",
        latex: "((1, 2))",
        code: `grouped(tuple(1, 2))`,
        note: "A tuple's own brackets are its style; brackets around it are its grouping.",
      },
    ],
  },
  {
    id: "context",
    title: "Context",
    intro:
      "A context is a separate value saying what the symbols in a tree mean. It's passed alongside a tree, never stored in it, so the same tree can mean different things.",
    examples: [
      {
        kind: "contexts",
        title: "Subscript as part of the name, or as an index",
        code: `symbol("x", 1)`,
        readings: [
          {
            label: "x₁ is its own variable",
            latex: String.raw`x_1 \text{ (unrelated to } x_2\text{)}`,
            context: `{}`,
          },
          {
            label: "x₁ is entry 1 of x",
            latex: String.raw`x_1 = x[1]`,
            context: `{ indexed: ["x"] }`,
          },
        ],
      },
      {
        kind: "contexts",
        title: "Variable domains",
        code: `eq(power("x", 2), 2)`,
        readings: [
          {
            label: "x is rational: no solutions",
            latex: String.raw`x^2 = 2,\ x \in \mathbb{Q}`,
            context: `{ variables: [{ symbol: symbol("x"), domain: constants.rationals }] }`,
          },
          {
            label: "x is real: x = ±√2",
            latex: String.raw`x^2 = 2,\ x \in \mathbb{R}`,
            context: `{ variables: [{ symbol: symbol("x"), domain: constants.reals }] }`,
          },
        ],
      },
      {
        kind: "contexts",
        title: "A custom operator",
        code: `apply("mod", [17, 5])`,
        readings: [
          {
            label: "No context: an unknown operator",
            latex: String.raw`\operatorname{mod}(17, 5)`,
            context: `{}`,
          },
          {
            label: "Context defines mod as infix",
            latex: String.raw`17 \bmod 5`,
            context: `{
  operators: {
    mod: {
      id: "mod",
      debugSymbol: "mod",
      debugNotation: "infix",
      debugPrecedence: 60,
      arity: { min: 2, max: 2 },
      commutative: false,
      associative: false,
    },
  },
}`,
          },
        ],
        note: "The tree is the same; the debug string follows the operator definition the context supplies. Without debug fields, an operator prints as id(args).",
      },
      {
        kind: "node",
        title: "f as a function",
        latex: "f(x)",
        code: `call("f", "x")`,
        context: `{ functions: [{ name: "f", parenthesesRequired: true }] }`,
        note: "A parser reading “f(x)” uses the context to build a call…",
      },
      {
        kind: "node",
        title: "f as a variable",
        latex: "f(x)",
        code: `multiply.implicit("f", grouped("x"))`,
        context: `{ variables: [{ symbol: symbol("f") }, { symbol: symbol("x") }] }`,
        note: "…or, when f is a variable, a product, with the parentheses around x kept as grouping.",
      },
      {
        kind: "node",
        title: "A custom operator for binomial coefficients",
        latex: String.raw`\binom{n}{k}`,
        code: `apply("choose", ["n", "k"])`,
        context: `{
  operators: {
    choose: {
      id: "choose",
      arity: { min: 2, max: 2 },
      commutative: false,
      associative: false,
    },
  },
}`,
      },
    ],
  },
  {
    id: "building",
    title: "Building and restyling",
    intro:
      "Helpers for turning values into nodes and changing how a node was written.",
    examples: [
      {
        kind: "node",
        title: "toNode with a decimal number",
        latex: "0.75",
        code: `toNode(0.75)`,
        note: "Becomes 3/4 with no style.",
      },
      {
        kind: "node",
        title: "toNode with a bigint",
        latex: String.raw`2^{64}`,
        code: `toNode(18446744073709551616n)`,
      },
      {
        kind: "node",
        title: "toNode with a string",
        latex: "y",
        code: `toNode("y")`,
      },
      {
        kind: "transform",
        title: "Restyle a fraction as a decimal",
        before: String.raw`\frac{2}{4}`,
        after: "0.5",
        code: `const before = fraction(2, 4);
return {
  before,
  after: withStyle(before, { notation: "decimal" }),
};`,
        note: "The value is unchanged, and the decimal's digits are worked out from it, so the style can't disagree with the value.",
      },
      {
        kind: "value",
        title: "rationalParts",
        code: `rationalParts(fraction(6, 4))`,
        note: "A rational's value as bigints, ready for arithmetic. Rationals store strings so any size survives JSON; code doing math (like compute) reads them out with this and builds the result with rational.",
      },
      {
        kind: "node",
        title: "rational from bigints",
        latex: String.raw`-\frac{1}{3}`,
        code: `rational(2n, -6n)`,
        note: "The way back from bigint arithmetic to a node (the reverse of rationalParts). Reduces, and moves the sign to the numerator. Add a style with withStyle.",
      },
    ],
  },
  {
    id: "equality",
    title: "Equality",
    intro:
      "equals compares trees ignoring style; identical also compares style. Both are structural, not mathematical.",
    examples: [
      {
        kind: "compare",
        title: "Unreduced fraction vs. reduced rational",
        a: { latex: String.raw`\frac{2}{4}`, code: `fraction(2, 4)` },
        b: { latex: String.raw`\frac{1}{2}`, code: `rational(1, 2)` },
        note: "Same value, written differently.",
      },
      {
        kind: "compare",
        title: "Decimal vs. fraction",
        a: { latex: "0.5", code: `decimal("0.5")` },
        b: { latex: String.raw`\frac{1}{2}`, code: `fraction(1, 2)` },
      },
      {
        kind: "compare",
        title: "Trailing zero",
        a: { latex: "0.50", code: `decimal("0.50")` },
        b: { latex: "0.5", code: `decimal("0.5")` },
      },
      {
        kind: "compare",
        title: "Order of terms",
        a: { latex: "x + 1", code: `add("x", 1)` },
        b: { latex: "1 + x", code: `add(1, "x")` },
        note: "Canonical isn't simplified: commutativity isn't applied.",
      },
      {
        kind: "compare",
        title: "A minus on a number",
        a: { latex: "-3", code: `integer(-3)` },
        b: { latex: "-3", code: `negate(3)` },
        note: "The minus folds into the number, so these are one node. negate(-3) stays a negation, so 3 − −3 keeps both signs.",
      },
      {
        kind: "compare",
        title: "Subtraction vs. adding a negation",
        a: { latex: "x - y", code: `subtract("x", "y")` },
        b: {
          latex: "x + -y",
          code: `add("x", withStyle(negate("y"), { afterPlus: true }))`,
        },
        note: "One sum either way. afterPlus on the negation records the + −.",
      },
      {
        kind: "compare",
        title: "Division vs. fraction",
        a: { latex: "2 / 4", code: `divide(2, 4)` },
        b: { latex: String.raw`\frac{2}{4}`, code: `fraction(2, 4)` },
        note: "An operation on two numbers vs. one number.",
      },
      {
        kind: "compare",
        title: "Parentheses",
        a: { latex: "(x + 1)", code: `grouped(add("x", 1))` },
        b: { latex: "x + 1", code: `add("x", 1)` },
        note: "Parentheses are style.",
      },
      {
        kind: "compare",
        title: "Parentheses vs. square brackets",
        a: { latex: "(x + 1)", code: `grouped(add("x", 1))` },
        b: { latex: "[x + 1]", code: `grouped(add("x", 1), "square")` },
        note: "Which grouping symbols were used is style too.",
      },
      {
        kind: "compare",
        title: "Flat vs. nested",
        a: { latex: "a + b + c", code: `add("a", "b", "c")` },
        b: { latex: "a + b + c", code: `add(add("a", "b"), "c")` },
      },
      {
        kind: "compare",
        title: "Point vs. open interval",
        a: { latex: "(1, 2)", code: `tuple(1, 2)` },
        b: { latex: "(1, 2)", code: `interval("(", 1, 2, ")")` },
      },
    ],
  },
  {
    id: "traversal",
    title: "Paths and traversal",
    intro:
      "A path is the property names and indices from a root to a node inside it. Diagnostics will use paths to point at part of an answer.",
    examples: [
      {
        kind: "paths",
        title: "Every node in an equation",
        latex: "2x + 1 = y_2",
        code: `eq(
  add(multiply.implicit(2, "x"), 1),
  symbol("y", 2),
)`,
      },
      {
        kind: "paths",
        title: "Paths into a matrix",
        latex: String.raw`\begin{bmatrix} 1 & x \\ y & 4 \end{bmatrix}`,
        code: `matrix([[1, "x"], ["y", 4]])`,
      },
      {
        kind: "paths",
        title: "Paths into a set-builder",
        latex: String.raw`\{\, 2k \mid k \in \mathbb{Z},\ k > 0 \,\}`,
        code: `setBuilder(
  multiply.implicit(2, "k"),
  [["k", constants.integers]],
  [gt("k", 0)],
)`,
      },
      {
        kind: "value",
        title: "nodeAt",
        code: `nodeAt(eq(add("x", 1), 5), ["operands", 0, "args", 1])`,
        note: "The 1 in x + 1 = 5.",
      },
      {
        kind: "value",
        title: "children",
        code: `children(interval("[", 0, "b", ")"))`,
        note: "Each direct child with the path to it.",
      },
      {
        kind: "free",
        title: "Free symbols of an expression",
        latex: "x^2 + y",
        code: `add(power("x", 2), "y")`,
      },
      {
        kind: "free",
        title: "A lambda binds its parameters",
        latex: String.raw`x \mapsto x + y`,
        code: `lambda(["x"], add("x", "y"))`,
        note: "x is bound; y is free.",
      },
      {
        kind: "free",
        title: "A set-builder binds its variables",
        latex: String.raw`\{\, x \in A \mid x > a \,\}`,
        code: `setBuilder("x", [["x", "A"]], [gt("x", "a")])`,
        note: "The domain A is outside the binding, so it is free.",
      },
      {
        kind: "free",
        title: "A limit binds its variable in its body",
        latex: String.raw`\lim_{x \to a} x^2`,
        code: `limit(power("x", 2), "x", "a")`,
        note: "The point a is outside the binding, so it is free.",
      },
      {
        kind: "free",
        title: "A derivative doesn't bind its variable",
        latex: String.raw`\frac{d}{dx} (x^2 + c)`,
        code: `derivative(add(power("x", 2), "c"), "x")`,
        note: "Its value, 2x, depends on x, so x stays free.",
      },
      {
        kind: "free",
        title: "A definite integral binds its variable",
        latex: String.raw`\int_0^a x t \, dx`,
        code: `integral(multiply("x", "t"), "x", 0, "a")`,
        note: "Its value, a²t/2, doesn't depend on x. The bounds are outside the binding, so a is free.",
      },
      {
        kind: "free",
        title: "An indefinite integral doesn't bind its variable",
        latex: String.raw`\int x \, dx`,
        code: `integral("x", "x")`,
        note: "Its value, x²/2 + C, depends on x, so x stays free, as for a derivative.",
      },
      {
        kind: "free",
        title: "Same name, bound inside and free outside",
        latex: String.raw`(x \mapsto x)(x)`,
        code: `call(lambda(["x"], "x"), "x")`,
      },
      {
        kind: "transform",
        title: "replaceAt",
        before: "x + 1 = 5",
        after: "x + 2 = 5",
        code: `const before = eq(add("x", 1), 5);
return {
  before,
  after: replaceAt(before, ["operands", 0, "args", 1], integer(2)),
};`,
      },
      {
        kind: "transform",
        title: "mapNodes: substitute x = 3",
        before: "x^2 + x",
        after: "3^2 + 3",
        code: `const before = add(power("x", 2), "x");
return {
  before,
  after: mapNodes(before, (node) =>
    node.kind === "symbol" && node.name === "x" ? integer(3) : node,
  ),
};`,
      },
      {
        kind: "transform",
        title: "substitute respects binders",
        before: String.raw`x + (x \mapsto x^2)`,
        after: String.raw`3 + (x \mapsto x^2)`,
        code: `const before = add("x", lambda(["x"], power("x", 2)));
return { before, after: substitute(before, "x", 3) };`,
        note: "Unlike replacing symbols with mapNodes, substitute leaves bound symbols alone.",
      },
      {
        kind: "transform",
        title: "substitute renames to avoid capture",
        before: String.raw`\lim_{x \to 2} a x`,
        after: String.raw`\lim_{x_1 \to 2} x \, x_1`,
        code: `const before = limit(multiply("a", "x"), "x", 2);
return { before, after: substitute(before, "a", "x") };`,
        note: "Putting x in for a would be captured by the limit's x, so that x is renamed first.",
      },
      {
        kind: "transform",
        title: "substitute into a definite integral",
        before: String.raw`\int_0^b a x \, dx`,
        after: String.raw`\int_0^2 a x \, dx`,
        code: `const before = integral(multiply("a", "x"), "x", 0, "b");
return { before, after: substitute(before, "b", 2) };`,
        note: "The bound b is free, so it's replaced; the bound x inside is left alone.",
      },
      {
        kind: "transform",
        title: "substituteAll replaces at once",
        before: "x + y",
        after: "y + x",
        code: `const before = add("x", "y");
return {
  before,
  after: substituteAll(before, [
    [symbol("x"), symbol("y")],
    [symbol("y"), symbol("x")],
  ]),
};`,
      },
    ],
  },
  {
    id: "validate",
    title: "Reported by validate",
    intro:
      "Builders never throw on math that has no meaning (structs ADR 0003): they build the node as written, and validate(node, context) lists what's wrong with it, each problem at its path. A parsed tree has no problems.",
    examples: [
      {
        kind: "node",
        title: "Zero denominator",
        latex: String.raw`\frac{1}{0}`,
        code: `fraction(1, 0)`,
        note: "A rational over zero has no meaning, so fraction builds the division 1 / 0 it was written as. That's a well-formed tree: its value being undefined is compute's business, so validate reports nothing.",
      },
      {
        kind: "problems",
        title: "Ragged matrix",
        code: `matrix([[1, 2], [3]])`,
      },
      {
        kind: "problems",
        title: "Unfinished chain",
        code: `chain(1, "lt")`,
      },
      {
        kind: "problems",
        title: "A derivative with no variable",
        code: `derivative(power("x", 2))`,
      },
      {
        kind: "problems",
        title: "A function's derivative of order 0",
        code: `functionDerivative("f", 0)`,
        note: "The order is a positive whole number.",
      },
      {
        kind: "problems",
        title: "Wrong number of arguments",
        latex: "1^{2^{3}}?",
        code: `apply("power", [1, 2, 3])`,
      },
      {
        kind: "problems",
        title: "Unknown operator",
        latex: String.raw`\operatorname{frobnicate}(x)`,
        code: `apply("frobnicate", ["x"])`,
        note: "A context can define it: validate checks against the context's operators as well as the built-ins.",
      },
      {
        kind: "problems",
        title: "A decimal that never ends",
        latex: String.raw`\frac{1}{3} \text{ as a decimal}`,
        code: `withStyle(rational(1, 3), { notation: "decimal" })`,
        note: "Style can't disagree with the value, but it can ask for a decimal that never ends. Printers fall back to the default spelling.",
      },
      {
        kind: "problems",
        title: "Too few decimal places",
        latex: "0.2?",
        code: `withStyle(rational(1, 4), { notation: "decimal", places: 1 })`,
      },
      {
        kind: "problems",
        title: "Interval with its ends crossed",
        latex: "[5, 1]",
        code: `interval("[", 5, 1, "]")`,
      },
      {
        kind: "problems",
        title: "Exponent on a function that isn't one",
        latex: "x^2",
        code: `withStyle(power("x", 2), { onFunction: true })`,
        note: "power.onFunction() only accepts a call, but withStyle() can put the style on any power. The printer ignores it.",
      },
      {
        kind: "problems",
        title: "∅ with elements",
        latex: String.raw`\{1\}`,
        code: `withStyle(finiteSet(1), { emptySymbol: true })`,
      },
      {
        kind: "problems",
        title: "A problem deep in a tree",
        latex: String.raw`1 + 2^{x \cdot ?}`,
        code: `add(1, power(2, apply("multiply", ["x"])))`,
        note: "Each problem's path leads from the root to the node it's about.",
      },
    ],
  },
  {
    id: "errors",
    title: "Rejected by builders",
    intro:
      "Builders still throw on a malformed literal, a mistake in the calling code that no node could stand for, and substitute throws on a replacement it can't make. A parselet never meets these: it passes builders only what its grammar matched.",
    examples: [
      {
        kind: "error",
        title: "Malformed decimal",
        code: `decimal("1.2.3")`,
      },
      {
        kind: "error",
        title: "Non-integer passed as an integer",
        code: `integer("1.5")`,
      },
      {
        kind: "error",
        title: "Unsafe JavaScript integer",
        code: `integer(2 ** 60)`,
        note: "Pass a string or bigint for large integers.",
      },
      {
        kind: "error",
        title: "Infinity as a number",
        code: `add(1, Infinity)`,
        note: "Use constants.infinity.",
      },
      {
        kind: "error",
        title: "Substituting before differentiating",
        latex: String.raw`\frac{d}{dx} x^2 \text{ at } x = 3`,
        code: `substitute(derivative(power("x", 2), "x"), "x", 3)`,
        note: "d/dx x² at 3 is 6, not d/dx 9. Differentiate first.",
      },
      {
        kind: "error",
        title: "Substituting into an indefinite integral",
        latex: String.raw`\int x \, dx \text{ at } x = 3`,
        code: `substitute(integral("x", "x"), "x", 3)`,
        note: "∫ x dx at 3 is 9/2 + C, not ∫ 3 d3. Integrate first.",
      },
    ],
  },
  {
    id: "unchecked",
    title: "Accepted without checks",
    intro:
      "Structs that are built without complaint, and that validate doesn't report either, even though they may not make sense. Listed so the gaps are visible.",
    examples: [
      {
        kind: "node",
        title: "Style for a different operator",
        latex: "a + b",
        code: `apply("add", ["a", "b"], { sign: "dot", notation: "obelus" })`,
        note: "Each operator's style is typed, so TypeScript rejects this, but nothing checks it at runtime.",
      },
      {
        kind: "node",
        title: "Calling a number",
        latex: "3(x)",
        code: `call(3, "x")`,
      },
    ],
  },
  {
    id: "missing",
    title: "Not yet representable",
    intro:
      "Common school math that structs has no node, operator, or relation for yet. Some could be added through a context's custom operators; that's noted where it applies.",
    examples: [
      {
        kind: "missing",
        title: "Sums and products",
        latex: String.raw`\sum_{k=1}^{n} k \qquad \prod_{k=1}^{n} k`,
        note: "Binders over an index.",
      },
      {
        kind: "missing",
        title: "Piecewise functions",
        latex: String.raw`f(x) = \begin{cases} x & x \ge 0 \\ -x & x < 0 \end{cases}`,
      },
      {
        kind: "missing",
        title: "Set membership and subsets",
        latex: String.raw`x \in A \qquad A \subseteq B`,
        note: "Relations only cover =, ≠, <, ≤, >, ≥.",
      },
      {
        kind: "missing",
        title: "Approximately equal",
        latex: String.raw`\pi \approx 3.14`,
        note: "No ≈ relation operator.",
      },
      {
        kind: "missing",
        title: "Congruence",
        latex: String.raw`a \equiv b \pmod{n}`,
      },
      {
        kind: "missing",
        title: "Inverse functions and composition",
        latex: String.raw`f^{-1}(x) \qquad (f \circ g)(x) \qquad \sec^{-1} x`,
        note: "power(f, -1) would mean 1/f. Composition could be a context operator. sin⁻¹, cos⁻¹, and tan⁻¹ are styles of arcsin, arccos, and arctan (see Functions), but there is no arcsec, arccsc, or arccot.",
      },
      {
        kind: "missing",
        title: "Function signatures",
        latex: String.raw`f : \mathbb{R} \to \mathbb{R}`,
      },
      {
        kind: "missing",
        title: "Repeating decimals",
        latex: String.raw`0.\overline{3}`,
        note: "The value is the rational 1/3, but no rational style records the repeating digits.",
      },
      {
        kind: "missing",
        title: "Units and degrees",
        latex: String.raw`5\,\text{m/s} \qquad 30^\circ`,
      },
      {
        kind: "missing",
        title: "Ratios",
        latex: "3 : 4",
      },
      {
        kind: "missing",
        title: "Floor, ceiling, and similar functions",
        latex: String.raw`\lfloor x \rfloor \quad \lceil x \rceil \quad \gcd(a, b) \quad \binom{n}{k}`,
        note: "Not built in. A context can define them as custom operators (see Context).",
      },
      {
        kind: "missing",
        title: "Matrix operations",
        latex: String.raw`A^{T} \qquad \det A \qquad A^{-1}`,
        note: "Not built in. A context can define transpose and det.",
      },
      {
        kind: "missing",
        title: "Cross product",
        latex: String.raw`\vec{u} \times \vec{v}`,
        note: 'multiply.times("u", "v") prints the same ×, but multiply is registered as commutative and the cross product isn\'t. It needs its own operator, which a context can define for now.',
      },
      {
        kind: "missing",
        title: "Sequences and ellipses",
        latex: String.raw`\{1, 2, 3, \ldots\} \qquad a_1, a_2, \ldots, a_n`,
      },
    ],
  },
];
