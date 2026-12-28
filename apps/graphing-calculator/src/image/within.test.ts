import { expect, test } from "vitest";
import { TookTooLong, within } from "./within";

test("gives what the work gives, or throws what it throws", () => {
  expect(within(1000, () => 7)).toBe(7);
  expect(() =>
    within(1000, () => {
      throw new RangeError("no");
    }),
  ).toThrow(RangeError);
});

test("stops work that never ends", () => {
  const forever = () => {
    for (let i = 0; ; i++) if (i < 0) return i;
  };
  expect(() => within(20, forever)).toThrow(TookTooLong);
});
