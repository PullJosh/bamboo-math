import { bead, chars, fraction } from "@bamboo-math/strands";
import type { Bead, FormatNames, Strand } from "@bamboo-math/strands";
import { describe, expect, test } from "vitest";
import { latex } from "../index.js";

/** A strand of beads, with each string's characters as char beads. */
export const strand = (...parts: (string | Bead)[]): Strand =>
  parts.flatMap((part) => (typeof part === "string" ? chars(part) : [part]));

export const frac = (numerator: string, denominator: string) =>
  bead(
    fraction,
    {},
    { numerator: chars(numerator), denominator: chars(denominator) },
  );

/** Beads that are written as this LaTeX, which reads back as them. */
export type RoundTrip = [name: string, latex: string, beads: Strand];

/** LaTeX that reads as these beads, but isn't how they're written. */
export type Reading = [latex: string, beads: Strand];

/** LaTeX that doesn't read, and the kind of its first issue. */
export type Unread = [latex: string, kind: string];

/** Tests one piece of LaTeX, as part of all the default ones. */
export function testPiece(tables: {
  roundTrips: RoundTrip[];
  reads?: Reading[];
  unread?: Unread[];
  names?: Partial<FormatNames>;
}): void {
  const format = latex();
  const { names = {} } = tables;

  describe("writes beads that read back", () => {
    test.each(tables.roundTrips)("%s", (_, text, beads) => {
      expect(format.write(beads, { names })).toEqual({
        result: text,
        issues: [],
      });
      expect(format.read(text).result).toEqual(beads);
    });
  });

  if (tables.reads) {
    test.each(tables.reads)("reads %s", (text, beads) => {
      expect(format.read(text)).toMatchObject({ result: beads, issues: [] });
    });
  }

  if (tables.unread) {
    test.each(tables.unread)("%s is %s", (text, kind) => {
      const { result, issues } = format.read(text);
      expect(result).toBeUndefined();
      expect(issues[0]?.kind).toBe(kind);
      const recovered = format.read(text, { recover: true });
      expect(recovered.issues).toEqual(issues);
      expect(recovered.result).toBeInstanceOf(Array);
    });
  }
}
