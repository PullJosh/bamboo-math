import { add, eq, power } from "@bamboo-math/structs";
import { describe, expect, test } from "vitest";
import { graphImage, type GraphImageOptions } from "./index.js";

/** An image of rows in a window `size` from the middle each way. */
const imageOf = (
  rows: GraphImageOptions["rows"],
  size = 5,
  options: Partial<GraphImageOptions> = {},
) => graphImage({ rows, x: [-size, size], y: [-size, size], ...options });

/** The alt text without its first sentence, which describes the axes. */
const shows = (...args: Parameters<typeof imageOf>) =>
  imageOf(...args).alt.replace(/^.*?\. /, "");

describe("alt text says what can be seen", () => {
  test.each([
    [
      "y = x^2 - 4",
      "From the top edge at x = −3, the curve falls to a low point at (0, −4), then rises to the top edge at x = 3. It crosses the x-axis at −2 and 2, and the y-axis at −4.",
    ],
    [
      "y = 2x + 1",
      "From the bottom edge at x = −3, the line rises to the top edge at x = 2. It crosses the x-axis at −0.5, and the y-axis at 1.",
    ],
    ["y = 3", "The line is horizontal, at y = 3."],
    // Too dense to see, so what it covers is drawn, and said.
    [
      "y = cos(100000x)",
      "From x = −5 to x = 5, the curve goes back and forth too closely to see, filling the space between y = −1 and y = 1.",
    ],
    [
      "x = 2sin(100000y)",
      "From y = −5 to y = 5, the curve goes back and forth too closely to see, filling the space between x = −2 and x = 2.",
    ],
    [
      "y = x*cos(100000x)",
      "From x = −5 to x = 5, the curve goes back and forth too closely to see, covering at most from y = −5 to y = 5.",
    ],
    [
      "y < cos(100000x)",
      "The region is shaded. From x = −5 to x = 5, its boundary goes back and forth too closely to see, filling the space between y = −1 and y = 1.",
    ],
    [
      "sin(1000(x^2 + y^2)) = cos(1000x y)",
      "Lines of the curve too close together to see fill all of the space from x = −5 to x = 5 and from y = −5 to y = 5.",
    ],
    [
      "sin(1000(x^2 + y^2)) < cos(1000x y)",
      "The region is shaded. Lines of its boundary too close together to see fill all of the space from x = −5 to x = 5 and from y = −5 to y = 5.",
    ],
    ["x = -2", "The line is vertical, at x = −2."],
    [
      "y = -x",
      "From (−5, 5), the line falls to (5, −5). It passes through the origin.",
    ],
    [
      "x^2 + y^2 = 9",
      "The curve is a circle centered at (0, 0) with radius 3. It crosses the x-axis at −3 and 3, and the y-axis at −3 and 3.",
    ],
    // These can't be solved for x or y, or not without losing solutions.
    [
      "x^4 + y^4 = x^2 + y^2 + 12",
      "The curve is a closed loop from about x = −2 to about x = 2 and from about y = −2 to about y = 2. It crosses the x-axis at −2 and 2, and the y-axis at −2 and 2.",
    ],
    [
      "x^6 + x^2 + y^4 = 8y",
      "The curve is a closed loop from about x = −1.3 to about x = 1.3 and from y = 0 to y = 2. It crosses the y-axis at 0 and 2. It touches the x-axis at 0.",
    ],
    ["cos(x) = x", "The line is vertical, at about x = 0.7."],
    [
      "y = {(x, if x >= 0),(-x, if x < 0):}",
      "From (−5, 5), the curve falls to a low point at (0, 0), then rises to (5, 5). It crosses the y-axis at 0. It touches the x-axis at 0.",
    ],
    [
      "y = {(1, if x > 0),(0, otherwise):}",
      "The curve has 2 separate parts. From the left edge at y = 0, one part runs level in a straight line to (0, 0). From (0, 1), one part runs level in a straight line to the right edge at y = 1. There is an open circle at (0, 1). There is a closed dot at (0, 0).",
    ],
    [
      "y = {(x + 1, if -2 <= x < 1):}",
      "From (−2, −1), the line rises to (1, 2). It crosses the x-axis at −1, and the y-axis at 1. There is an open circle at (1, 2). There is a closed dot at (−2, −1).",
    ],
    [
      "y = {(x + 3, if x < -1),(2, if -1 <= x <= 1),(3 - x, if x > 1):}",
      "From the left edge at y = −2, the curve rises to (−1, 2), then runs level to (1, 2), then falls to the right edge at y = −2. It crosses the x-axis at −3 and 3, and the y-axis at 2.",
    ],
    [
      "y <= {(x, if x > 0),(2, otherwise):}",
      "The region is shaded, with a solid boundary in 2 parts. From the left edge at y = 2, one part runs level in a straight line to (0, 2). From (0, 0), one part rises in a straight line to (5, 5). There are closed dots at (0, 0) and (0, 2).",
    ],
    [
      "y < sqrt(x)",
      "The region is shaded below a dashed curve. From (0, 0), it rises to the right edge at about y = 2.2. There is an open circle at (0, 0).",
    ],
    [
      "x y = 0",
      "The curve has 2 separate parts. From the bottom edge at x = 0, one part goes up in a straight line to the top edge at x = 0. From the left edge at y = 0, one part runs level in a straight line to the right edge at y = 0. The curve passes through the origin.",
    ],
    [
      "y = 1/x",
      "The curve has 2 separate parts. From the left edge at about y = −0.2, one part falls to the bottom edge at about x = −0.2. From the top edge at about x = 0.2, one part falls to the right edge at about y = 0.2. A dashed vertical line marks an asymptote at x = 0.",
    ],
    [
      "y = (x^2 - x)/(x - 1)",
      "From (−5, −5), the line rises to (5, 5). It passes through the origin. There is an open circle at (1, 1).",
    ],
    [
      "y = (x - 1)^2",
      "From the top edge at about x = −1.2, the curve falls to a low point at (1, 0), then rises to the top edge at about x = 3.2. It crosses the y-axis at 1. It touches the x-axis at 1.",
    ],
    ["y = 20", "The curve is not in view."],
    ["(1, 2), (3, -4)", "There are points at (1, 2) and (3, −4)."],
    [
      "x^2 + y^2 < 9",
      "The region is shaded inside a dashed circle centered at (0, 0) with radius 3.",
    ],
    [
      "x^2 + y^2 >= 9",
      "The region is shaded outside a solid circle centered at (0, 0) with radius 3.",
    ],
    ["y <= 2", "The region is shaded below a solid horizontal line at y = 2."],
    [
      "x > 1",
      "The region is shaded to the right of a dashed vertical line at x = 1.",
    ],
    [
      "y > x + 1",
      "The region is shaded above a dashed line. From the left edge at y = −4, it rises in a straight line to the top edge at x = 4.",
    ],
    // The densest take CI longer than the usual 5 seconds.
  ])("%s", { timeout: 60_000 }, (row, expected) => {
    const { problems } = imageOf([row]);
    expect(problems).toEqual([]);
    expect(shows([row])).toBe(expected);
  });

  test("on an axis with its own numbers", () => {
    const { alt } = graphImage({
      rows: ["y = sin(x)"],
      x: ["-pi", "pi"],
      y: [-2, 2],
      xStep: "pi/2",
    });
    expect(alt).toBe(
      "Graph on a coordinate plane, with the x-axis from −π to π and the y-axis from −2 to 2. From the left edge at y = 0, the curve falls to a low point at (−π/2, −1), then rises to a high point at (π/2, 1), then falls to the right edge at y = 0. It passes through the origin.",
    );
  });

  test("never the equation, unless it's asked for", () => {
    expect(shows(["y = 3x"])).not.toContain("3 x");
    expect(shows(["y = 3x"], 5, { altEquations: true })).toMatch(
      /^The line shows y equals 3 x\. From .*, it rises/,
    );
    // A struct is read the same as text.
    const circle = eq(add(power("x", 2), power("y", 2)), 9);
    expect(shows([circle], 5, { altEquations: true })).toMatch(
      /^The curve shows x squared plus y squared equals 9\. It is a circle/,
    );
  });

  test("telling rows apart as the image does", () => {
    const rows = ["f(x) = x", "y = -1", "y = 2"];
    expect(shows(rows)).toMatch(
      /curve 1, in red, rises.*Curve 2, in blue, is horizontal.*Curve 3, in green, is/,
    );
    expect(shows(rows, 5, { color: false })).toMatch(
      /curve f rises.*Curve A is horizontal.*Curve B is horizontal/,
    );
  });

  test("with the axes' names", () => {
    const { alt } = imageOf(["y = 3"], 5, { axisNames: ["t", "h"] });
    expect(alt).toContain("the t-axis from −5 to 5 and the h-axis");
    expect(alt).toContain("at h = 3.");
  });
});

describe("a number line", () => {
  test.each([
    [
      "x > 2",
      "It is shaded from an open circle at 2 to the right, with an arrow.",
    ],
    [
      "x <= -1",
      "It is shaded from a closed dot at −1 to the left, with an arrow.",
    ],
    [
      "-1 < x <= 3",
      "It is shaded from an open circle at −1 to a closed dot at 3.",
    ],
    ["x^2 = 4", "It is marked with closed dots at −2 and 2."],
    ["x > 9", "It is not in view."],
    ["cos(x) = x", "It is marked with a closed dot at about 0.7."],
    [
      "sin(x) > 0",
      "It is shaded from an open circle at about −3.1 to the left, with an arrow, and shaded from an open circle at 0 to an open circle at about 3.1.",
    ],
    ["{1, 2, 3}", "It is marked with closed dots at 1, 2 and 3."],
    [
      "{(x, if x > 0),(2, otherwise):} < 1",
      "It is shaded from an open circle at 0 to an open circle at 1.",
    ],
    [
      "sin(1000x) = 0",
      "It is marked with dots too close together to tell apart from −5 to 5.",
    ],
    [
      "(-1)^x > 0",
      "It is lightly shaded from −5 to 5, where only some of the numbers are in it.",
    ],
  ])("%s", (row, expected) => {
    expect(shows([row], 5, { dimension: 1 })).toBe(expected);
  });
});

describe("the SVG", () => {
  const { svg, width, height, alt } = imageOf(["y < x^2", "(1, 2)"]);

  test("is a whole image with its alt text in it", () => {
    expect(svg).toMatch(/^<svg xmlns="http:\/\/www\.w3\.org\/2000\/svg"/);
    expect(svg).toContain(`width="${width}" height="${height}"`);
    expect(svg).toContain(`role="img" aria-label="${alt}"`);
  });

  test("can have alt text of its own", () => {
    const image = imageOf(["y = x"], 5, { alt: 'Sam\'s "line"' });
    expect(image.alt).toBe('Sam\'s "line"');
    expect(image.svg).toContain('aria-label="Sam\'s &quot;line&quot;"');
  });

  test("needs nothing from the page it's in, and leaves nothing there", () => {
    expect(svg).not.toMatch(/<text|<style|<image|\bid=|url\(|href/);
    expect(svg).not.toMatch(/NaN|Infinity|undefined/);
  });

  test("has nothing outside it that a name could have put there", () => {
    const named = imageOf(["y = x"], 5, { axisNames: ["<x", "y&"] });
    expect(named.svg).toContain("the &lt;x-axis");
    expect(named.svg).not.toContain("<x");
  });

  test("is black and gray without color", () => {
    const rows = [{ math: "y = x", color: "red" }, "y < 2"];
    const colors = imageOf(rows, 5, { color: false }).svg.matchAll(
      /#([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})/g,
    );
    for (const [, red, green, blue] of colors) {
      const levels = [red, green, blue].map((level) => parseInt(level!, 16));
      expect(Math.max(...levels) - Math.min(...levels)).toBeLessThan(16);
    }
  });

  test("fills a region as one shape, with no seams", () => {
    expect(imageOf(["y < x"]).svg.match(/fill-opacity/g)).toHaveLength(1);
  });
});

describe("size", () => {
  test("a unit is as long up as across", () => {
    const { width, height } = imageOf(["y = x"]);
    expect(width).toBe(480);
    // The space around the window is about the same each way.
    expect(Math.abs(width - height)).toBeLessThan(6);
  });

  test("unless the axes measure different things", () => {
    const { height } = imageOf(["y = 100x"], 5, { y: [0, 1000] });
    expect(height).toBeLessThan(420);
  });

  test("can be given", () => {
    const { width, height } = imageOf(["y = x"], 5, {
      width: 300,
      height: 200,
    });
    expect([width, height]).toEqual([300, 200]);
  });
});

describe("rows", () => {
  test("use what others define", () => {
    expect(shows(["a = 2", "y = a"])).toBe("The line is horizontal, at y = 2.");
  });

  test.each([
    ["y =", "“y =” couldn't be read as math."],
    ["z = x + y", "This needs three dimensions, which images can't show yet."],
    ["y = b x", "b isn't defined."],
    ["y < (-2)^x", "Its solutions are dense, so images can't shade them yet."],
  ])("that can't be graphed are problems: %s", (row, message) => {
    expect(imageOf(["y = x", row]).problems).toEqual([{ row: 1, message }]);
  });

  test("that need two dimensions can't be on a number line", () => {
    expect(imageOf(["y = x"], 5, { dimension: 1 }).problems).toEqual([
      { row: 0, message: "This can't be drawn on a number line." },
    ]);
  });
});

test.each<[string, Partial<GraphImageOptions>, RegExp]>([
  ["a window that ends before it starts", { x: [3, 1] }, /must be after/],
  ["a window with no end", { x: [0, Infinity] }, /isn't a number/],
  ["a window's end that isn't one", { x: [0, "cat"] }, /isn't a number/],
  ["a window's end left out", { x: [0, ""] }, /end needs a number/],
  ["a step of nothing", { xStep: 0 }, /must be over 0/],
  ["a huge image", { width: 1e6 }, /from 120 to 2000/],
  ["a name it can't draw", { axisNames: ["☃", "y"] }, /can't draw .*☃/],
  ["an unknown color", { rows: [{ math: "x", color: "teal" }] }, /#rrggbb/],
])("%s throws", (_, options, message) => {
  expect(() => imageOf(["y = x"], 5, options)).toThrow(message);
});

test("a curve too dense to see is filled, and the same at any size", () => {
  for (const size of [5, 6.3, 50]) {
    const { svg } = imageOf(["y = cos(100000x)"], size, {
      rows: ["y = cos(100000x)"],
    });
    const paths = [...svg.matchAll(/<path d="([^"]*)Z" fill="#c74440"\/>/g)];
    expect(paths).toHaveLength(1);
    // A rectangle, with nothing else to its outline.
    expect(paths[0]![1]!.match(/[ML]/g)).toHaveLength(4);
  }
});
