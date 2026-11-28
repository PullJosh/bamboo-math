import { expect, test } from "vitest";
import * as structs from "./index.js";
import {
  constants,
  divide,
  equals,
  identical,
  rational,
  withStyle,
} from "./index.js";

// Issue #223 decided which names the entry keeps. Types are checked below
// with `@ts-expect-error`, since only values exist at run time.
test("the entry exports exactly the values it keeps", () => {
  expect(Object.keys(structs).sort()).toEqual(
    [
      "abs",
      "add",
      "and",
      "apply",
      "approximate",
      "bindingAt",
      "call",
      "canonicalShape",
      "chain",
      "children",
      "constants",
      "contextKey",
      "decimal",
      "defaultFunctions",
      "derivative",
      "divide",
      "emptySet",
      "eq",
      "equals",
      "factorial",
      "finiteSet",
      "fraction",
      "freeSymbols",
      "functionDerivative",
      "functionsOf",
      "ge",
      "grouped",
      "gt",
      "identical",
      "integer",
      "intersection",
      "interval",
      "isCondition",
      "isKnownFunction",
      "isLetterConstant",
      "keyOf",
      "knownFunctions",
      "lambda",
      "le",
      "limit",
      "logBase",
      "lt",
      "mapNodes",
      "matrix",
      "mixed",
      "multiply",
      "ne",
      "negate",
      "nodeAt",
      "not",
      "operatorDefinition",
      "or",
      "percent",
      "plusMinus",
      "power",
      "rational",
      "rationalParts",
      "replaceAt",
      "root",
      "scientific",
      "setBuilder",
      "setDifference",
      "sign",
      "spellRational",
      "spellSumTerm",
      "sqrt",
      "substitute",
      "substituteAll",
      "subtract",
      "symbol",
      "symbolKey",
      "system",
      "toDebugString",
      "toNode",
      "tuple",
      "union",
      "validate",
      "vector",
      "visit",
      "withStyle",
    ].sort(),
  );
});

// Each line names a type that went private; it must not resolve.
export type Private = [
  // @ts-expect-error StyleOf is private: read a style off the node.
  structs.StyleOf<structs.Rational>,
  // @ts-expect-error ApplyStyles is private.
  structs.ApplyStyles,
  // @ts-expect-error RationalNotation is private.
  structs.RationalNotation,
  // @ts-expect-error InverseTrigName is private.
  structs.InverseTrigName,
  // @ts-expect-error RationalStyle is private.
  structs.RationalStyle,
  // @ts-expect-error ApproximateStyle is private.
  structs.ApproximateStyle,
  // @ts-expect-error InverseTrigStyle is private.
  structs.InverseTrigStyle,
  // @ts-expect-error ApplyStyle is private.
  structs.ApplyStyle,
  // @ts-expect-error ContextApplyStyle is private.
  structs.ContextApplyStyle,
  // @ts-expect-error MultiplyStyle is private.
  structs.MultiplyStyle,
  // @ts-expect-error DivideStyle is private.
  structs.DivideStyle,
  // @ts-expect-error PowerStyle is private.
  structs.PowerStyle,
  // @ts-expect-error RootStyle is private.
  structs.RootStyle,
  // @ts-expect-error AbsStyle is private.
  structs.AbsStyle,
  // @ts-expect-error NegateStyle is private.
  structs.NegateStyle,
  // @ts-expect-error LogicStyle is private.
  structs.LogicStyle,
  // @ts-expect-error FiniteSetStyle is private.
  structs.FiniteSetStyle,
  // @ts-expect-error IntervalStyle is private.
  structs.IntervalStyle,
  // @ts-expect-error SetBuilderStyle is private.
  structs.SetBuilderStyle,
  // @ts-expect-error CallStyle is private.
  structs.CallStyle,
  // @ts-expect-error DerivativeStyle is private.
  structs.DerivativeStyle,
  // @ts-expect-error FunctionDerivativeStyle is private.
  structs.FunctionDerivativeStyle,
  // @ts-expect-error VectorStyle is private.
  structs.VectorStyle,
  // @ts-expect-error MatrixStyle is private.
  structs.MatrixStyle,
  // @ts-expect-error TupleStyle is private.
  structs.TupleStyle,
  // @ts-expect-error RuleSite is private.
  structs.RuleSite,
  // @ts-expect-error KnownConstant is private.
  structs.KnownConstant,
  // @ts-expect-error ConstantCategory is private.
  structs.ConstantCategory,
  // @ts-expect-error Arity is private.
  structs.Arity,
  // @ts-expect-error IntegerLike is private.
  structs.IntegerLike,
  // @ts-expect-error Replacement is private.
  structs.Replacement,
  // @ts-expect-error VariableDeclaration is private.
  structs.VariableDeclaration,
  // @ts-expect-error OperatorDefinition is private.
  structs.OperatorDefinition,
];

// A style the node's type allows, read off the node rather than named.
export const product: structs.Apply<"multiply">["style"] = { sign: "dot" };

test("a rational with a style is rational with bigints, then withStyle", () => {
  expect(
    withStyle(rational(-6n, 4n), { notation: "fraction", scale: "2" }),
  ).toEqual({
    kind: "rational",
    numerator: "-3",
    denominator: "2",
    style: { notation: "fraction", scale: "2" },
  });
});

test("a styled constant is constants.name, then withStyle", () => {
  const inverse = withStyle(constants.arcsin, { notation: "inverse" });
  expect(inverse).toEqual({
    kind: "constant",
    name: "arcsin",
    style: { notation: "inverse" },
  });
  expect(equals(inverse, constants.arcsin)).toBe(true);
  expect(identical(inverse, constants.arcsin)).toBe(false);
});

test("divide is the quotient with a fraction bar", () => {
  expect(divide("x", 2)).toEqual({
    kind: "apply",
    operator: "divide",
    args: [
      { kind: "symbol", name: "x" },
      { kind: "rational", numerator: "2", denominator: "1" },
    ],
  });
  expect("fraction" in divide).toBe(false);
});
