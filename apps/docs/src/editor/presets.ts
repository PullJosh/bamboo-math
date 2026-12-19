// Code the editor's menus write in for you. The computations use compute's
// main features, one each, written as the reference's examples call them;
// each works on the struct, `input`, and the ones that need a variable use
// x. The structs are ones compute's examples build, so there's something for
// each computation to work on.

export interface Preset {
  code: string;
  /** What it does, in a few words. */
  label: string;
}

export interface PresetGroup {
  /** The group's heading, or none for presets above the groups. */
  label?: string;
  presets: Preset[];
}

export const structPresets: PresetGroup[] = [
  {
    label: "Expressions",
    presets: [
      {
        code: 'add(multiply(2, 3), multiply("x", 1), 0, negate(negate("a")))',
        label: "Arithmetic to tidy",
      },
      {
        code: 'add(multiply.implicit(3, "x"), 5, multiply.implicit(2, "x"))',
        label: "Like terms",
      },
      {
        code: 'add(power("x", 2), multiply.implicit(5, "x"), 6)',
        label: "Quadratic",
      },
      {
        code: 'divide(add("x", 1), subtract(add(power("x", 2), "x"), 2))',
        label: "Rational expression",
      },
      {
        code: 'add(fraction(1, 3), fraction(2, 3), divide("x", 4))',
        label: "Fractions",
      },
      {
        code: "add(sqrt(fraction(4, 9)), power(-8, fraction(1, 3)))",
        label: "Roots",
      },
      { code: 'call(constants.sin, power("x", 2))', label: "Sine" },
      {
        code: 'call(constants.ln, add(power("x", 2), 1))',
        label: "Logarithm",
      },
      {
        code: 'divide(call.bare(constants.sin, "x"), "x")',
        label: "sin x / x",
      },
    ],
  },
  {
    label: "Equations",
    presets: [
      {
        code: 'eq(add(multiply.implicit(2, "x"), 3), 7)',
        label: "Linear equation",
      },
      {
        code: 'eq(add(power("x", 2), multiply.implicit(3, "x")), 4)',
        label: "Quadratic equation",
      },
      {
        code: 'eq(add(power("x", 2), power("y", 2)), 25)',
        label: "Circle",
      },
      {
        code: 'eq(add(multiply.implicit("a", "x"), "b"), "c")',
        label: "Literal equation",
      },
      { code: 'eq(call(constants.cos, "x"), 0)', label: "Trig equation" },
      { code: 'chain(1, "lt", "x", "le", 3)', label: "Inequality chain" },
    ],
  },
];

export const computePresets: PresetGroup[] = [
  {
    presets: [{ code: "", label: "Nothing (clear)" }],
  },
  {
    label: "Simplify",
    presets: [
      { code: "simplifyArithmetic(input)", label: "Simplify arithmetic" },
      { code: "combineLikeTerms(input)", label: "Combine like terms" },
      { code: "expand(input)", label: "Expand" },
      { code: 'collect(input, "x")', label: "Collect x" },
      { code: "factor(input)", label: "Factor" },
      { code: "cancel(input)", label: "Cancel" },
    ],
  },
  {
    label: "Solve",
    presets: [
      { code: 'solveFor(input, "x")', label: "Solve for x" },
      { code: 'solveSet(input, "x")', label: "Solution set in x" },
      { code: "holds(input, { x: 2 })", label: "Test with x = 2" },
    ],
  },
  {
    label: "Domain",
    presets: [
      { code: 'restrictions(input, {}, "x")', label: "Restrictions" },
      { code: 'domain(input, {}, "x")', label: "Domain" },
      {
        code: 'specialPoints(input, {}, "x", -10, 10).points',
        label: "Holes, poles and edges",
      },
    ],
  },
  {
    label: "Calculus",
    presets: [
      { code: 'differentiate(input, "x")', label: "Differentiate" },
      { code: 'integrate(input, "x")', label: "Integrate" },
      { code: 'findLimit(input, "x", 0)', label: "Limit as x → 0" },
    ],
  },
  {
    label: "Evaluate",
    presets: [
      { code: "evaluateExact(input, { x: 2 })", label: "Exactly, at x = 2" },
      { code: "evaluateFloat(input, { x: 2 })", label: "As a float, at x = 2" },
    ],
  },
];
