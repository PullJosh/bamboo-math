import { describe, expect, test } from "vitest";
import {
  abs,
  add,
  call,
  constant,
  divide,
  eq,
  fraction,
  grouped,
  integer,
  multiply,
  negate,
  plusMinus,
  power,
  root,
  sqrt,
  subtract,
  symbol,
  system,
  validate,
  type Context,
  type Node,
} from "@math-libraries/structs";
import {
  defaultGrammar,
  parseStructs,
  resolveGrammar,
  type PathStep,
  type StructsFragment,
  type StructsIssue,
} from "@math-libraries/strands";
import { examples } from "./fixtures/index.js";

// Every example strand parses (#161): the realistic strands in the example
// fixtures, end to end through `parseStructs` with the default parselets.
// Expected structs are written by hand from #150's mappings. Examples using a
// bead with no struct yet (a sum, an integral, a limit, a piecewise function)
// or a fixture bead type with no parselet (accents, prescripts, the tuple
// bead, long division) are expected to give issues and fragments instead.

/** The range from gap `start` to gap `end` of the strand at `path`. */
const range = (start: number, end: number, path: PathStep[] = []) => ({
  start: { path, gap: start },
  end: { path, gap: end },
});

const issue = (
  kind: StructsIssue["kind"],
  start: number,
  end: number,
  path?: PathStep[],
): StructsIssue => ({ kind, range: range(start, end, path) });

/** An `unsupported` issue for one bead of type `beadType`. */
const unsupported = (
  beadType: string,
  start: number,
  end: number,
): StructsIssue => ({ ...issue("unsupported", start, end), beadType });

const fragment = (
  result: Node,
  start: number,
  end: number,
): StructsFragment => ({ result, range: range(start, end) });

type Expected =
  | { result: Node; context?: Context }
  | {
      issues: StructsIssue[];
      fragments: StructsFragment[];
      context?: Context;
    };

const [a, b, c, d, f, i, n, v, w, x, y] = [..."abcdfinvwxy"].map((name) =>
  symbol(name),
);
const two = integer(2);

const expectations: Record<string, Expected> = {
  "Quadratic formula": {
    result: eq(
      x,
      divide.fraction(
        plusMinus(
          negate(b),
          sqrt(subtract(power(b, two), multiply.implicit(integer(4), a, c))),
        ),
        multiply.implicit(two, a),
      ),
    ),
  },
  Sum: {
    // `i` is the sum's index, declared as a variable so it isn't the
    // imaginary unit.
    context: { variables: [{ symbol: i }] },
    issues: [unsupported("sum", 0, 1)],
    fragments: [
      fragment(
        eq(
          power(i, two),
          divide.fraction(
            multiply.implicit(
              n,
              grouped(add(n, integer(1))),
              grouped(add(multiply.implicit(two, n), integer(1))),
            ),
            integer(6),
          ),
        ),
        1,
        5,
      ),
    ],
  },
  Integral: {
    issues: [unsupported("integral", 0, 1)],
    fragments: [
      fragment(
        eq(multiply.implicit(power(x, two), d, x), fraction(1, 3)),
        1,
        7,
      ),
    ],
  },
  Limit: {
    issues: [unsupported("limit", 0, 1)],
    fragments: [
      fragment(
        eq(divide.fraction(call.bare(constant("sin"), x), x), integer(1)),
        1,
        4,
      ),
    ],
  },
  Matrix: {
    // The empty entry at row 1, column 2 is the only problem.
    issues: [
      issue("empty", 0, 0, [
        { bead: 2, array: "cells", row: 1, col: 2, slot: "entry" },
      ]),
    ],
    fragments: [fragment(symbol("A"), 0, 1)],
  },
  Piecewise: {
    issues: [unsupported("piecewise", 4, 5)],
    fragments: [fragment(abs(x), 0, 3)],
  },
  "Piecewise with an optional condition": {
    // No grammar piece claims the fixture's piecewise bead type, so the bead
    // is unsupported, which is why nothing parses after the `=`.
    context: { functions: [{ name: "f", parenthesesRequired: true }] },
    issues: [unsupported("piecewiseOptionalCond", 5, 6)],
    fragments: [fragment(call(f, x), 0, 4)],
  },
  "System of equations": {
    result: system(
      eq(add(multiply.implicit(two, x), y), integer(5)),
      eq(subtract(x, y), integer(1)),
    ),
  },
  Accents: {
    // No grammar piece claims the accent bead type, so each is unsupported,
    // and the operators between them have nothing on their left.
    issues: [
      unsupported("accent", 0, 1),
      issue("missingOperand", 1, 2),
      unsupported("accent", 2, 3),
      issue("missingOperand", 3, 4),
      unsupported("accent", 4, 5),
    ],
    fragments: [],
  },
  "Subscripts and superscripts": {
    // The script bead after `w` has neither script. `i` in `z_i` is an
    // index, declared as a variable so it isn't the imaginary unit.
    context: { variables: [{ symbol: i }] },
    issues: [issue("unexpected", 10, 11)],
    fragments: [
      fragment(
        add(
          power(x, two),
          symbol("y", integer(1)),
          power(symbol("z", i), two),
          w,
        ),
        0,
        10,
      ),
    ],
  },
  Prescripts: {
    // The prescript beads are unsupported: no grammar piece claims them.
    issues: [
      unsupported("prescript", 0, 1),
      issue("unexpected", 1, 2),
      unsupported("prescript", 2, 3),
    ],
    fragments: [],
  },
  Tuple: {
    // The tuple bead is unsupported: no grammar piece claims it.
    issues: [unsupported("tuple", 2, 3)],
    fragments: [fragment(v, 0, 1)],
  },
  "Long division": {
    issues: [unsupported("longDivision", 0, 1)],
    fragments: [],
  },
  Nested: {
    result: power(
      constant("e"),
      negate(
        divide.fraction(
          power(x, two),
          root(multiply.implicit(two, constant("pi")), integer(3)),
        ),
      ),
    ),
  },
  "Empty input": {
    issues: [issue("empty", 0, 0)],
    fragments: [],
  },
};

// Parsed with the parselets of `defaultGrammar()`.
const { parselets } = resolveGrammar([defaultGrammar()]);

describe("every example strand parses", () => {
  test("every example has an expected parse", () => {
    expect(Object.keys(expectations).sort()).toEqual(
      examples.map(({ name }) => name).sort(),
    );
  });

  test.each(examples)("$name", ({ name, root: strand }) => {
    const expected = expectations[name]!;
    const parsed = parseStructs(strand, parselets, expected.context ?? {});
    // Parse results are valid by construction (structs ADR 0003).
    for (const node of [
      ...(parsed.result ? [parsed.result] : []),
      ...parsed.fragments.map(({ result }) => result),
    ]) {
      expect(validate(node, expected.context)).toEqual([]);
    }
    if ("result" in expected) {
      expect(parsed.result).toEqual(expected.result);
      expect(parsed.issues).toEqual([]);
      expect(parsed.fragments).toEqual([]);
    } else {
      expect(parsed.result).toBeUndefined();
      expect(parsed.issues).toEqual(expected.issues);
      expect(parsed.fragments).toEqual(expected.fragments);
    }
  });
});
