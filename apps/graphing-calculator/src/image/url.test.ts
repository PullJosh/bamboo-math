import { graphColors } from "@bamboo-math/graph";
import { describe, expect, test } from "vitest";
import {
  imageFromQuery,
  readImageQuery,
  writeImageQuery,
  type LinkOptions,
} from "./url";

const mathOf = (query: string) =>
  readImageQuery(query).options.rows.map(
    (row) => (row as { math: string }).math,
  );

test.each([
  // As someone types one.
  ["?eq=y=x^2+1", ["y=x^2+1"]],
  ["?eq=y=x%20+%201", ["y=x + 1"]],
  ["?eq=y<2&eq=x>1", ["y<2", "x>1"]],
  // As a browser's address bar makes it.
  ["?eq=y%3C2x+1", ["y<2x+1"]],
  // As code writes one, where a space is + and a plus is %2B.
  ["?eq=y+%3D+x%2B1", ["y = x+1"]],
  [`?${new URLSearchParams({ eq: "y = f(x + 1)" })}`, ["y = f(x + 1)"]],
  [`?eq=${encodeURIComponent("y = x + 1")}`, ["y = x + 1"]],
])("the math in %s is %j", (query, expected) => {
  expect(mathOf(query)).toEqual(expected);
});

test("every parameter is read", () => {
  expect(
    readImageQuery(
      "eq=y=x&eq=y<2&x=-2pi,2pi&y=-3,3&xstep=pi/2&ystep=1&width=300&height=200" +
        "&grid=0&numbers=0&names=t,h&color=0&colors=blue,0a0B0c&labels=f&equations=1&scale=3",
    ),
  ).toEqual({
    options: {
      rows: [
        { math: "y=x", color: "blue", label: "f" },
        { math: "y<2", color: "#0a0B0c", label: undefined },
      ],
      x: ["-2pi", "2pi"],
      y: ["-3", "3"],
      xStep: "pi/2",
      yStep: "1",
      width: 300,
      height: 200,
      grid: false,
      numbers: false,
      axisNames: ["t", "h"],
      color: false,
      labels: true,
      altEquations: true,
    },
    scale: 3,
  });
});

test.each([
  ["", /nothing to graph/],
  ["eq=y=x&foo=1", /“foo” isn't something/],
  ["eq=y=x&x=1", /x must be two values/],
  ["eq=y=x&x=5,1", /end must be after/],
  ["eq=y=x&x=0,1&x=0,2", /x is given twice/],
  ["eq=y=x&width=big", /width must be a number/],
  ["eq=y=x&width=9999", /from 120 to 2000/],
  ["eq=y=x&scale=100", /scale must be from 1 to 4/],
  ["eq=y=x&grid=yes", /grid must be 0 or 1/],
  ["eq=y=x&dimension=3", /dimension must be 1 or 2/],
  ["eq=y=x&colors=red,blue", /more colors than/],
  ["eq=y=x&colors=beige", /“beige” isn't/],
  ["eq=%zz", /isn't encoded properly/],
  ["eq=y=b x", /eq=y=b x: b isn't defined/],
  ["eq=y=", /couldn't be read as math/],
  [`eq=${"x".repeat(501)}`, /at most 500 characters/],
  ["eq=x&".repeat(21), /at most 20 of eq/],
])("an address is refused for what's wrong with it: %s", (query, message) => {
  expect(() => imageFromQuery(query)).toThrow(message);
  expect(() => imageFromQuery(query)).toThrow(
    expect.objectContaining({ name: "BadImageUrl" }),
  );
});

describe("an address the editor writes", () => {
  const usual = graphColors.map(({ value }) => value);
  const [red, blue] = usual as [string, string];
  const row = (math: string, color = red) => ({ math, color });

  test.each<[LinkOptions, string]>([
    [
      { rows: [row("y=x^2+1")], x: ["-5", "5"], y: ["-5", "5"], width: 480 },
      "eq=y=x%5E2%2B1&x=-5,5&y=-5,5",
    ],
    [
      { rows: [row("y=(x)/2")], xStep: "pi/2", grid: false, color: false },
      "eq=y=%28x%29/2&xstep=pi/2&grid=0&color=0",
    ],
    [
      { rows: [row("y=x", blue), row("y<2", "#0a0b0c")], width: 360 },
      "eq=y=x&eq=y%3C2&width=360&colors=2d70b3,0a0b0c",
    ],
    [
      { rows: [row("x>1")], dimension: 1, x: ["0", "3"], y: ["0", "1"] },
      "eq=x%3E1&dimension=1&x=0,3",
    ],
  ])("%# leaves out what's usual", (options, expected) => {
    expect(writeImageQuery(options, usual)).toBe(expected);
  });

  test("is read as it was meant", () => {
    const options = {
      rows: [row("y = a x + (1/2)", blue), row("a = 50% & 'b'")],
      x: ["-2pi", "2pi"],
      y: ["-1", "1"],
      axisNames: false,
      altEquations: true,
    } as const;
    expect(readImageQuery(writeImageQuery(options, usual))).toEqual({
      options,
      scale: 2,
    });
  });
});

/**
 * Links are kept in documents, so what one gives must never change. If this
 * fails, the change breaks links people have: see the top of `url.ts`.
 */
test("a link gives the same image it always has", () => {
  const { image, scale } = imageFromQuery("eq=y=x&eq=y<x^2");
  expect({ ...image, svg: undefined, scale }).toEqual({
    alt: "Graph on a coordinate plane, with the x-axis from −10 to 10 and the y-axis from −10 to 10. From (−10, −10), curve 1, in red, rises in a straight line to (10, 10). It passes through the origin. Region 2, in blue, is shaded below a dashed curve. From the top edge at about x = −3.2, it falls to a low point at (0, 0), then rises to the top edge at about x = 3.2.",
    width: 480,
    height: 478,
    problems: [],
    scale: 2,
    svg: undefined,
  });
});
