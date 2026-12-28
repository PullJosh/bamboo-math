import { expect, test } from "vitest";
import { tidyView } from "./window";

test.each([
  [20, 14, ["-10", "10"], ["-7", "7"]],
  [15.88, 17.2, ["-8", "8"], ["-9", "9"]],
  [37, 25, ["-18", "18"], ["-12", "12"]],
  [0.37, 0.25, ["-0.18", "0.18"], ["-0.12", "0.12"]],
])("a view %d by %d has its ends on grid lines", (across, up, x, y) => {
  const half = (n: number) => [-n / 2, n / 2] as const;
  expect(tidyView({ x: half(across), y: half(up) })).toEqual({ x, y });
});
