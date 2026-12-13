import { describe, expect, test } from "vitest";
import {
  add,
  constants,
  grouped,
  decimal,
  fraction,
  integer,
  contextKey,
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

  test("a tree whose part was keyed before keys as a fresh one does", () => {
    const part = add(power(symbol("x"), 2), 1);
    keyOf(part);
    expect(keyOf(multiply(part, part))).toBe(
      keyOf(
        multiply(add(power(symbol("x"), 2), 1), add(power(symbol("x"), 2), 1)),
      ),
    );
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

describe("contextKey", () => {
  const f = { name: "f", parenthesesRequired: true };

  test("contexts that say the same things give equal keys", () => {
    expect(
      contextKey({ variables: [{ symbol: symbol("x") }], functions: [f] }),
    ).toBe(
      contextKey({
        functions: [{ ...f }],
        variables: [{ symbol: symbol("x") }],
      }),
    );
    expect(contextKey({ indexed: undefined })).toBe(contextKey({}));
  });

  test("contexts that say different things give different keys", () => {
    expect(contextKey({ functions: [f] })).not.toBe(
      contextKey({ functions: [{ ...f, parenthesesRequired: false }] }),
    );
    expect(contextKey({ constants: [] })).not.toBe(contextKey({}));
    expect(contextKey({ indexed: ["x"] })).not.toBe(contextKey({}));
  });

  test("leaves out the style of the nodes in it", () => {
    const domain = constants.reals;
    expect(
      contextKey({ variables: [{ symbol: grouped(symbol("x")), domain }] }),
    ).toBe(contextKey({ variables: [{ symbol: symbol("x"), domain }] }));
  });

  // Only nodes have style: anything else named `style` is what it says.
  test("keeps a field named style that isn't a node's", () => {
    const style = {
      id: "style",
      arity: { min: 1, max: 1 },
      commutative: false,
      associative: false,
    };
    expect(contextKey({ operators: { style } })).not.toBe(
      contextKey({ operators: {} }),
    );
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
