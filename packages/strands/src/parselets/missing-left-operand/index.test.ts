import { describe, expect, test } from "vitest";
import { integer, type Node } from "@math-libraries/structs";
import { parseStructs } from "../../index.js";
import { chars } from "../../fixtures/index.js";
import { defaultGrammarParselets } from "../../fixtures/default-grammar-parselets.js";

// Operators with nothing on their left (#155), through `parseStructs`.

const parsed = (text: string) =>
  parseStructs(chars(text), defaultGrammarParselets, {});

/** The range from gap `start` to gap `end` of the root strand. */
const range = (start: number, end: number) => ({
  start: { path: [], gap: start },
  end: { path: [], gap: end },
});

describe("an operator with nothing on its left", () => {
  test.each<[string, ReturnType<typeof range>, Node, ReturnType<typeof range>]>(
    [
      ["×3", range(0, 1), integer(3), range(1, 2)],
      ["*3", range(0, 1), integer(3), range(1, 2)],
      ["+3", range(0, 1), integer(3), range(1, 2)],
      ["·3", range(0, 1), integer(3), range(1, 2)],
      ["÷3", range(0, 1), integer(3), range(1, 2)],
    ],
  )(
    "in %s, the operator is missing its left operand",
    (text, issueRange, fragment, fragmentRange) => {
      const { result, issues, fragments } = parsed(text);
      expect(result).toBeUndefined();
      expect(issues).toEqual([{ kind: "missingOperand", range: issueRange }]);
      expect(fragments).toEqual([{ result: fragment, range: fragmentRange }]);
    },
  );
});
