import { describe, expect, test } from "vitest";
import {
  abs,
  add,
  apply,
  call,
  constants,
  divide,
  identical,
  multiply,
  negate,
  power,
  root,
  toDebugString,
  withStyle,
  type Apply,
  type Node,
} from "./index.js";

// Structs ADR 0002: `Apply` is a union keyed by operator id, and each
// operator carries its own style type.

describe("each operator's style", () => {
  test("a product records its sign", () => {
    expect(multiply.times(2, 3).style).toEqual({ sign: "times" });
    expect(multiply.dot(2, 3).style).toEqual({ sign: "dot" });
    expect(multiply.implicit(2, "x").style).toEqual({ sign: "implicit" });
  });

  test("a quotient records its notation, and a fraction bar is the default", () => {
    expect(divide.obelus(6, 3).style).toEqual({ notation: "obelus" });
    expect(divide.slash(6, 3).style).toEqual({ notation: "slash" });
    expect(identical(divide.fraction("x", 2), divide("x", 2))).toBe(true);
  });

  test("a power on a function's name records onFunction", () => {
    const written = power.onFunction(call.bare(constants.sin, "x"), 2);
    expect(written.style).toEqual({ onFunction: true });
  });

  test("an absolute value written as a function records it", () => {
    expect(abs.function("x").style).toEqual({ notation: "function" });
    expect(toDebugString(abs.function("x"))).toBe(toDebugString(abs("x")));
  });
});

describe("narrowing on the operator", () => {
  test("gives that operator's style type", () => {
    const node = multiply.dot(2, "x") as Node;
    if (node.kind !== "apply") throw new Error("not an apply");
    switch (node.operator) {
      case "multiply": {
        const sign: "implicit" | "times" | "dot" | undefined = node.style?.sign;
        expect(sign).toBe("dot");
        break;
      }
      case "divide": {
        const notation: "slash" | "obelus" | undefined = node.style?.notation;
        expect(notation).toBe(undefined);
        break;
      }
      case "power": {
        const onFunction: true | undefined = node.style?.onFunction;
        expect(onFunction).toBe(undefined);
        break;
      }
      case "root": {
        const showIndex: true | undefined = node.style?.showIndex;
        expect(showIndex).toBe(undefined);
        break;
      }
      case "negate": {
        const afterPlus: true | undefined = node.style?.afterPlus;
        expect(afterPlus).toBe(undefined);
        break;
      }
      case "and": {
        const notation: "words" | undefined = node.style?.notation;
        expect(notation).toBe(undefined);
        break;
      }
    }
  });

  test("builders give the operator's own node type", () => {
    const product: Apply<"multiply"> = multiply(2, "x");
    const quotient: Apply<"divide"> = divide(1, 2);
    expect(product.operator).toBe("multiply");
    expect(quotient.operator).toBe("divide");
  });
});

describe("a style that means nothing on its node", () => {
  test("doesn't typecheck", () => {
    // @ts-expect-error A sum has no multiplication sign.
    apply("add", [1, 2], { sign: "dot" });
    // @ts-expect-error A sum has no multiplication sign.
    withStyle(add(1, 2), { sign: "dot" });
    // @ts-expect-error onFunction is only for powers.
    withStyle(negate(1), { onFunction: true });
    // @ts-expect-error A root's index is shown, not its notation.
    withStyle(root("x", 3), { notation: "obelus" });
    // @ts-expect-error An operator a context adds is only grouped.
    apply("choose", ["n", "k"], { sign: "dot" });
  });

  test("no field names a default", () => {
    // @ts-expect-error A fraction bar is the default, so it has no name.
    withStyle(divide(1, 2), { notation: "fraction" });
    // @ts-expect-error onFunction is only ever true.
    withStyle(power("x", 2), { onFunction: false });
  });

  test("an operator a context adds is grouped only", () => {
    const choose = apply("choose", ["n", "k"], { grouped: ["round"] });
    expect(choose.style).toEqual({ grouped: ["round"] });
  });
});
