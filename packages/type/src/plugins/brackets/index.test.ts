import { describe, expect, test } from "vitest";
import { grouped, integer, interval, tuple } from "@math-libraries/structs";
import {
  brackets,
  defaults,
  parseStructs,
  resolvePlugins,
  type InputConfig,
  type Strand,
} from "../../index.js";
import { chars } from "../../fixtures/index.js";

// The `brackets` plugin's options and requirements.

describe("brackets options", () => {
  /** The contents parsed with a config's parselets. */
  const parse = (config: InputConfig, contents: Strand) =>
    parseStructs(contents, config.parselets!, {}).result;

  test("brackets({ roundPair }) chooses what (a, b) is", () => {
    const config = resolvePlugins([
      defaults({ brackets: { roundPair: "interval" } }),
    ]);
    expect(parse(config, chars("(1,2)"))).toEqual(
      interval("(", integer(1), integer(2), ")"),
    );
    expect(parse(resolvePlugins([defaults()]), chars("(1,2)"))).toEqual(
      grouped(tuple(integer(1), integer(2))),
    );
  });
});

describe("requirements", () => {
  test("brackets can be used on their own", () => {
    expect(() => resolvePlugins([brackets()])).not.toThrow();
  });
});
