import {
  add,
  eq,
  integer,
  multiply,
  power,
  subtract,
  toDebugString,
  type Node,
} from "@math-libraries/structs";
import { describe, expect, expectTypeOf, test } from "vitest";
import {
  applyRule,
  applyUntilDone,
  defineRule,
  describeStep,
  describeStepText,
  factor,
  findMatches,
  simplifyArithmetic,
  type Computation,
  type Step,
  type StepOf,
} from "./index.js";
import { expectValidTrace } from "./testing.js";

// Rules here are defined exactly as an app would define them.

/** `a - a → 0` for any `a`, written by an app. */
const subtractSelf = defineRule({
  id: "app.subtractSelf",
  validity: "valid",
  match(node) {
    if (node.kind !== "apply" || node.operator !== "subtract") return undefined;
    const [a, b] = node.args;
    return toDebugString(a!) === toDebugString(b!) ? { term: a! } : undefined;
  },
  rewrite: () => ({
    result: integer(0),
    highlights: [
      {
        before: [
          ["args", 0],
          ["args", 1],
        ],
        after: [[]],
        role: "same",
      },
    ],
  }),
  describe: ({ term }) => [
    "Anything minus itself is 0: ",
    { math: subtract(term, term) },
  ],
});

/** `x^n → x · x^(n-1)`, which keeps matching until the exponent is 1. */
const peelPower = defineRule({
  id: "app.peelPower",
  validity: "valid",
  match(node) {
    if (node.kind !== "apply" || node.operator !== "power") return undefined;
    const exponent = node.args[1]!;
    if (exponent.kind !== "rational" || Number(exponent.numerator) < 2)
      return undefined;
    return { exponent: Number(exponent.numerator) };
  },
  rewrite: (node, { exponent }) => ({
    result: multiply.dot(
      (node as { args: readonly Node[] }).args[0]!,
      exponent === 2
        ? (node as { args: readonly Node[] }).args[0]!
        : power((node as { args: readonly Node[] }).args[0]!, exponent - 1),
    ),
  }),
  describe: ({ exponent }) => [`Peel one factor off a power of ${exponent}`],
});

/** Swaps the sides of a sum forever. */
const swap = defineRule({
  id: "app.swap",
  validity: "valid",
  match: (node) =>
    node.kind === "apply" && node.operator === "add" && node.args.length === 2
      ? {}
      : undefined,
  rewrite: (node) => ({
    result: add(...[...(node as { args: readonly Node[] }).args].reverse()),
  }),
  describe: () => ["Swap"],
});

/** Wraps `a - a` as a substep, to check that substeps are lifted. */
const wrapper = defineRule({
  id: "app.wrapper",
  validity: "valid",
  match: (node) =>
    node.kind === "apply" && node.operator === "multiply" ? {} : undefined,
  rewrite(node) {
    const inner = applyRule(node, subtractSelf);
    return { result: inner.result, substeps: inner.steps };
  },
  describe: () => ["Simplify inside"],
});

const text = (node: Node) => toDebugString(node);

describe("applyRule", () => {
  const node = eq(add(subtract("x", "x"), subtract("y", "y")), 0);

  test("rewrites every match in one bottom-up pass", () => {
    const computation = applyRule(node, subtractSelf);
    expectValidTrace(computation, node);
    expect(text(computation.result)).toBe("0 + 0 = 0");
    expect(computation.steps.map((s) => s.at)).toEqual([
      ["operands", 0, "args", 0],
      ["operands", 0, "args", 1],
    ]);
  });

  test("prefixes highlight paths with the step's path", () => {
    const [step] = applyRule(node, subtractSelf).steps;
    expect(step!.highlights).toEqual([
      {
        before: [
          ["operands", 0, "args", 0, "args", 0],
          ["operands", 0, "args", 0, "args", 1],
        ],
        after: [["operands", 0, "args", 0]],
        role: "same",
      },
    ]);
  });

  test("with `at`, rewrites exactly that node", () => {
    const computation = applyRule(node, subtractSelf, {
      at: ["operands", 0, "args", 1],
    });
    expectValidTrace(computation, node);
    expect(text(computation.result)).toBe("x - x + 0 = 0");
  });

  test("with `at`, throws if no rule matches there", () => {
    expect(() =>
      applyRule(node, subtractSelf, { at: ["operands", 1] }),
    ).toThrow(/No rule \(app.subtractSelf\) matches/);
  });

  test("tries several rules in order", () => {
    const computation = applyRule(subtract(power("x", 2), power("x", 2)), [
      peelPower,
      subtractSelf,
    ]);
    expectValidTrace(computation);
    expect(computation.steps.map((s) => s.rule)).toEqual([
      "app.peelPower",
      "app.peelPower",
      "app.subtractSelf",
    ]);
  });

  test("lifts substeps into whole-root snapshots", () => {
    const tree = eq(multiply(subtract("x", "x"), 2), 0);
    const computation = applyRule(tree, wrapper);
    expectValidTrace(computation, tree);
    const [step] = computation.steps;
    expect(step!.at).toEqual(["operands", 0]);
    expect(step!.substeps![0]!.at).toEqual(["operands", 0, "args", 0]);
    expect(text(step!.substeps![0]!.before)).toBe(text(tree));
  });
});

describe("applyUntilDone", () => {
  test("repeats passes until nothing matches", () => {
    const node = power("x", 4);
    const computation = applyUntilDone(node, peelPower);
    expectValidTrace(computation, node);
    expect(text(computation.result)).toBe("x · x · x · x");
    expect(computation.steps).toHaveLength(3);
  });

  test("throws at the step limit for rules that loop", () => {
    expect(() => applyUntilDone(add("a", "b"), swap, { maxSteps: 10 })).toThrow(
      /10 steps/,
    );
  });
});

describe("findMatches", () => {
  test("lists whole-root paths and changes nothing", () => {
    const node = eq(
      add(subtract("x", "x"), subtract("x", "y")),
      subtract(1, 1),
    );
    const before = JSON.stringify(node);
    expect(findMatches(node, subtractSelf)).toEqual([
      ["operands", 0, "args", 0],
      ["operands", 1],
    ]);
    expect(JSON.stringify(node)).toBe(before);
  });

  test("accepts several rules", () => {
    const node = add(subtract("x", "x"), power("y", 2));
    expect(findMatches(node, [subtractSelf, peelPower])).toEqual([
      ["args", 0],
      ["args", 1],
    ]);
  });
});

describe("describing steps", () => {
  const [step] = applyRule(subtract("x", "x"), subtractSelf).steps;

  test("custom steps are described with `rules`", () => {
    expect(describeStep(step!, { rules: [subtractSelf] })).toEqual([
      "Anything minus itself is 0: ",
      { math: subtract("x", "x") },
    ]);
    expect(describeStepText(step!, { rules: [subtractSelf] })).toBe(
      "Anything minus itself is 0: x - x",
    );
  });

  test("a mixed trace of built-in and custom steps describes uniformly", () => {
    const node = add(subtract("x", "x"), multiply(2, 3));
    const custom = applyRule(node, subtractSelf);
    const builtin = simplifyArithmetic(custom.result);
    const steps = [...custom.steps, ...builtin.steps];
    expect(
      steps.map((s) => describeStepText(s, { rules: [subtractSelf] })),
    ).toEqual([
      "Anything minus itself is 0: x - x",
      "Multiply the numbers: 2 × 3 = 6",
      "Adding or subtracting 0 changes nothing",
    ]);
  });

  test("an unknown rule id throws", () => {
    expect(() => describeStep(step!)).toThrow(
      /No rule has the id "app.subtractSelf"/,
    );
  });

  test("a custom rule with a built-in id is rejected", () => {
    const impostor = defineRule({ ...subtractSelf, id: "factor.gcf" });
    expect(() => describeStep(step!, { rules: [impostor] })).toThrow(
      /id of a built-in rule/,
    );
  });
});

describe("types", () => {
  test("custom steps are typed by their rule", () => {
    const computation = applyRule(subtract("x", "x"), [
      subtractSelf,
      peelPower,
    ]);
    expectTypeOf(computation).toEqualTypeOf<
      Computation<StepOf<typeof subtractSelf> | StepOf<typeof peelPower>>
    >();
    const step = computation.steps[0]!;
    if (step.rule === "app.subtractSelf")
      expectTypeOf(step.details).toEqualTypeOf<{ term: Node }>();
    if (step.rule === "app.peelPower")
      expectTypeOf(step.details).toEqualTypeOf<{ exponent: number }>();
  });

  test("built-in steps narrow by rule id", () => {
    const step = factor(subtract(power("x", 2), 9)).steps[0]!;
    expectTypeOf(step).toEqualTypeOf<Step>();
    if (step.rule === "factor.differenceOfSquares") {
      expectTypeOf(step.details).toEqualTypeOf<{ a: Node; b: Node }>();
    }
    if (step.rule === "factor.gcf")
      expectTypeOf(step.details).toEqualTypeOf<{ gcf: Node }>();
  });

  test("factor's custom methods join the step type", () => {
    const computation = factor(add("x", 1), { methods: [subtractSelf] });
    expectTypeOf(computation.steps[0]!).toEqualTypeOf<
      Step | StepOf<typeof subtractSelf>
    >();
  });
});
