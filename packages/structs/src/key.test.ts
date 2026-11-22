import { describe, expect, test } from "vitest";
import {
  add,
  decimal,
  fraction,
  integer,
  keyOf,
  multiply,
  power,
  symbol,
  symbolKey,
  type Node,
} from "./index.js";

describe("keyOf", () => {
  test("equal structures give equal keys", () => {
    const x = symbol("x");
    expect(keyOf(add(power(x, 2), 1))).toBe(
      keyOf(add(power(symbol("x"), 2), 1)),
    );
  });

  test("different structures give different keys", () => {
    const x = symbol("x");
    expect(keyOf(add(x, 1))).not.toBe(keyOf(add(1, x)));
    expect(keyOf(multiply(x, 2))).not.toBe(keyOf(add(x, 2)));
    expect(keyOf(symbol("x", 1))).not.toBe(keyOf(symbol("x", 2)));
  });

  test("style is ignored, as `equals` ignores it", () => {
    expect(keyOf(decimal("0.5"))).toBe(keyOf(fraction(1, 2)));
    expect(keyOf(decimal("0.50"))).toBe(keyOf(decimal("0.5")));
  });

  test("key order in objects doesn't matter", () => {
    const a = { kind: "symbol", name: "x", subscript: integer(1) } as Node;
    const b = { subscript: integer(1), name: "x", kind: "symbol" } as Node;
    expect(keyOf(a)).toBe(keyOf(b));
  });

  test("an undefined field is the same as a missing one", () => {
    const a = { kind: "symbol", name: "x", subscript: undefined } as Node;
    expect(keyOf(a)).toBe(keyOf(symbol("x")));
  });
});

describe("symbolKey", () => {
  test("a plain symbol is keyed by its name", () => {
    expect(symbolKey(symbol("x"))).toBe("x");
    expect(symbolKey(symbol("speed"))).toBe("speed");
  });

  test("a subscript follows an underscore", () => {
    expect(symbolKey(symbol("x", 1))).toBe("x_1");
    expect(symbolKey(symbol("a", symbol("n")))).toBe("a_n");
  });
});
