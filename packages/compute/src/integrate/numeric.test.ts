import { describe, expect, test } from "vitest";
import {
  cells,
  improperQuadrature,
  quadrature,
  quadratureBetween,
} from "./numeric.js";

const gaussian = (t: number) => Math.exp(-t * t);

describe("quadrature", () => {
  test.each<[string, (t: number) => number, number, number, number]>([
    ["a polynomial", (t) => t * t, 0, 3, 9],
    ["sin, over a period and a half", Math.sin, 0, 3 * Math.PI, 2],
    ["backwards", (t) => t, 2, 0, -2],
    [
      "sin(t²), which wiggles faster and faster",
      (t) => Math.sin(t * t),
      0,
      10,
      0.583670899929,
    ],
    ["sin t / t, from its hole", (t) => Math.sin(t) / t, 0, 1, 0.946083070367],
  ])("%s", (_, g, a, b, expected) => {
    expect(quadrature(g, a, b)!).toBeCloseTo(expected, 9);
  });

  test("nothing where the integrand has no value", () => {
    expect(quadrature(Math.sqrt, -1, 1)).toBeUndefined();
  });
});

describe("quadratureBetween", () => {
  test("an infinite bound", () => {
    expect(quadratureBetween(gaussian, 0, Infinity)!).toBeCloseTo(
      Math.sqrt(Math.PI) / 2,
      9,
    );
  });
});

describe("improperQuadrature", () => {
  test.each<[string, (t: number) => number, number, number, number]>([
    ["1/√t, which runs off at 0", (t) => 1 / Math.sqrt(t), 0, 4, 4],
    ["ln t, which runs off at 0", Math.log, 0, 1, -1],
    [
      "1/√(1 − t²), which runs off at both ends",
      (t) => 1 / Math.sqrt(1 - t * t),
      -1,
      1,
      Math.PI,
    ],
    [
      "the Gaussian, over the whole line",
      gaussian,
      -Infinity,
      Infinity,
      Math.sqrt(Math.PI),
    ],
    ["the Gaussian, from −∞", gaussian, -Infinity, 0, Math.sqrt(Math.PI) / 2],
    ["the Gaussian, to −∞", gaussian, 0, -Infinity, -Math.sqrt(Math.PI) / 2],
    ["Γ(5)", (t) => t ** 4 * Math.exp(-t), 0, Infinity, 24],
    [
      "Γ(½), which runs off at 0 too",
      (t) => Math.exp(-t) / Math.sqrt(t),
      0,
      Infinity,
      Math.sqrt(Math.PI),
    ],
    ["1/(1 + t²)", (t) => 1 / (1 + t * t), 0, Infinity, Math.PI / 2],
    ["1/t², from 1", (t) => 1 / (t * t), 1, Infinity, 1],
  ])("%s", (_, g, a, b, expected) => {
    expect(improperQuadrature(g, a, b)! / expected).toBeCloseTo(1, 7);
  });

  test.each<[string, (t: number) => number, number, number]>([
    ["1/t, which diverges at 0", (t) => 1 / t, 0, 1],
    ["1/t², which diverges at 0", (t) => 1 / (t * t), 0, 1],
    ["1/t, which diverges at ∞", (t) => 1 / t, 1, Infinity],
    ["t², which diverges at ∞", (t) => t * t, 0, Infinity],
    ["1, which diverges at −∞", () => 1, -Infinity, 0],
  ])("nothing for %s", (_, g, a, b) => {
    expect(improperQuadrature(g, a, b)).toBeUndefined();
  });
});

describe("cells", () => {
  const integral = cells(
    (from, to) => quadrature(Math.cos, from, to) ?? "noValue",
  );

  test.each<[number, number]>([
    [0, 0.1],
    [0, 20],
    [-20, 0],
    [-1000, 1000],
    [7.3, -400.6],
  ])("∫ cos from %s to %s", (a, b) => {
    expect(integral(a, b)).toBeCloseTo(Math.sin(b) - Math.sin(a), 9);
  });

  test("an interval it can't integrate whole has no value", () => {
    const stretch = (from: number, to: number) =>
      to - from > 1e5 ? ("noValue" as const) : to - from;
    const whole = cells(stretch);
    expect(whole(0, 1e6)).toBe("noValue");
    expect(whole(0, 10)).toBeCloseTo(10, 12);
  });
});
