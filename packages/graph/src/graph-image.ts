// Makes a finished image of a graph, as an SVG and its alt text.
import type { Scope } from "@bamboo-math/compute";
import { readStrand } from "@bamboo-math/input";
import {
  defaultGrammar,
  resolveGrammar,
  writeStrand,
  type Strand,
  type StructsParseResult,
} from "@bamboo-math/strands";
import { symbolKey, type Node } from "@bamboo-math/structs";
import { colorName, colorValue, graphColors } from "./colors.js";
import { describeLine, describePlane, type Subject } from "./describe.js";
import {
  drawLine,
  lineHeight,
  lineMargin,
  lineSet,
  type LineSet,
} from "./number-line.js";
import { exactStep, readText, valueOf, type GraphNumber } from "./numbers.js";
import { drawPlane, margins, type PlaneStyle } from "./plane.js";
import { plotRow, type Plot, type Range, type Window } from "./plot.js";
import { rowContext, rowMeaning, rowScope, type Message } from "./rows.js";
import { image, type Box } from "./svg.js";
import { comfortableStep, ticksOf, type Ticks } from "./ticks.js";

/**
 * Math to graph: plain text, such as
 * `"y = x^2"`, or a struct.
 */
export type GraphMath = string | Node;

/** A row of a graph, with how it looks. */
export interface GraphRow {
  /** What the row says, such as `"y = x^2"`. */
  readonly math: GraphMath;
  /**
   * `#rrggbb`, or a name in {@link graphColors}
   * such as `"blue"`. Rows without one take those in turn.
   */
  readonly color?: string;
  /**
   * The name written beside it when rows are labeled.
   * It's `f` for `f(x) = …` unless given, and otherwise A, B, C and so on.
   */
  readonly label?: string;
}

/** What {@link graphImage} makes an image of. */
export interface GraphImageOptions {
  /**
   * What to graph. Rows are read together, so one
   * can define what another uses, as `a = 2` does for `y = a x`.
   */
  readonly rows: readonly (GraphMath | GraphRow)[];
  /**
   * 2 for the plane, or 1 for a number line, which
   * shows the solutions of rows in x. 2 unless given.
   */
  readonly dimension?: 1 | 2;
  /** The ends of the x-axis. −10 to 10 unless given. */
  readonly x?: readonly [from: GraphNumber, to: GraphNumber];
  /** The ends of the y-axis. −10 to 10 unless given. */
  readonly y?: readonly [from: GraphNumber, to: GraphNumber];
  /**
   * The space between grid lines along x. One written
   * as text with π or a fraction, as `"pi/2"` is, has its numbers written so
   * too. Chosen to suit the window unless given.
   */
  readonly xStep?: GraphNumber;
  /** The space between grid lines along y, as `xStep` is. */
  readonly yStep?: GraphNumber;
  /** The image's width in pixels, from 120 to 2000. 480 unless given. */
  readonly width?: number;
  /**
   * The image's height in pixels, from 120 to 2000, for
   * the plane. Unless given, a unit is as long up as across, except in a
   * window so tall or wide that the graph would be a sliver.
   */
  readonly height?: number;
  /** Whether to draw grid lines. `true` unless given. */
  readonly grid?: boolean;
  /** Whether to number the axes. `true` unless given. */
  readonly numbers?: boolean;
  /**
   * The names at the ends of the axes, `false` for
   * none. `["x", "y"]` unless given.
   */
  readonly axisNames?: readonly [x: string, y: string] | false;
  /**
   * Whether to use color. Without it, everything is
   * black and gray, to print or photocopy. `true` unless given.
   */
  readonly color?: boolean;
  /**
   * Whether to write each row's name beside it. Unless
   * given, they're written when there's no color to tell rows apart by.
   */
  readonly labels?: boolean;
  /**
   * Whether the alt text says each row's equation. It
   * doesn't unless asked, since that can give away the answer to a question
   * about the graph.
   */
  readonly altEquations?: boolean;
  /**
   * Alt text of your own, in place of the text
   * written for the image.
   */
  readonly alt?: string;
}

/** Why a row, or part of it, isn't in an image. */
export interface GraphProblem {
  /** Which row, counting from 0. */
  readonly row: number;
  /** What's wrong, in a sentence to show to whoever wrote the row. */
  readonly message: string;
}

/** An image of a graph, from {@link graphImage}. */
export interface GraphImage {
  /**
   * The image, as a whole SVG document. Its text is
   * drawn as outlines, so it needs no fonts, and the alt text is in it.
   */
  readonly svg: string;
  /** What the image shows, in words. */
  readonly alt: string;
  /** The image's width in pixels. */
  readonly width: number;
  /** The image's height in pixels. */
  readonly height: number;
  /**
   * What couldn't be graphed. The image shows the rest,
   * so check that this is empty before using one nobody will look at.
   */
  readonly problems: readonly GraphProblem[];
}

const { writers } = resolveGrammar([defaultGrammar()]);

interface ReadRow {
  readonly parsed: StructsParseResult | undefined;
  readonly strand: () => Strand | undefined;
  readonly color: string;
  readonly label: string | undefined;
  readonly problem?: string;
}

/** Reads each row's math, and gives it its color. */
function readRows(rows: GraphImageOptions["rows"]): ReadRow[] {
  return rows.map((row, i) => {
    const given = typeof row === "object" && "math" in row ? row : undefined;
    const math = given ? given.math : (row as GraphMath);
    const color = given?.color
      ? colorValue(given.color)
      : graphColors[i % graphColors.length]!.value;
    const style = { color, label: given?.label };
    if (typeof math !== "string") {
      const written = () => {
        const { result, issues } = writeStrand(math, writers, rowContext);
        return issues.length === 0 ? result : undefined;
      };
      const parsed = { result: math, issues: [], fragments: [] };
      return {
        ...style,
        parsed: parsed as unknown as StructsParseResult,
        strand: written,
      };
    }
    const { strand, parsed, unread } = readText(math);
    return {
      ...style,
      parsed,
      strand: () => strand,
      ...(unread && { problem: `“${math}” couldn't be read as math.` }),
    };
  });
}

/** The name of the function a row defines, as `f` in `f(x) = x²`. */
function definedName(node: Node | undefined): string | undefined {
  if (node?.kind !== "relation") return undefined;
  const [left] = node.operands;
  return left?.kind === "call" && left.function.kind === "symbol"
    ? symbolKey(left.function)
    : undefined;
}

function rangeOf(
  given: readonly [GraphNumber, GraphNumber] | undefined,
  axis: "x" | "y",
): Range {
  if (!given) return [-10, 10];
  const from = valueOf(given[0], `The ${axis}-axis's start`);
  const to = valueOf(given[1], `The ${axis}-axis's end`);
  if (from >= to) {
    throw new RangeError(`The ${axis}-axis's end must be after its start.`);
  }
  // Closer together, neighboring numbers are too few to draw between.
  if (to - from < 1e-9 * Math.max(Math.abs(from), Math.abs(to), 1e-3)) {
    throw new RangeError(`The ${axis}-axis is too short to draw.`);
  }
  return [from, to];
}

function sizeOf(given: number | undefined, usual: number, what: string) {
  if (given === undefined) return usual;
  if (!(given >= 120 && given <= 2000)) {
    throw new RangeError(`The ${what} must be from 120 to 2000 pixels.`);
  }
  return given;
}

function axisTicks(
  range: Range,
  scale: number,
  given: GraphNumber | undefined,
  axis: "x" | "y",
): Ticks {
  if (given === undefined) return ticksOf(range, comfortableStep(scale), {});
  const step = valueOf(given, `The ${axis}-axis's step`);
  if (step <= 0)
    throw new RangeError(`The ${axis}-axis's step must be over 0.`);
  return ticksOf(range, step, { given: true, exact: exactStep(given, step) });
}

/**
 * How tall the window is drawn for its width: with units as long up as across,
 * within reason. Where they're so different that they must measure different
 * things, as in y = 100x, it's the usual shape of a graph in a book.
 */
function shapeOf(x: Range, y: Range): number {
  const ratio = (y[1] - y[0]) / (x[1] - x[0]);
  if (ratio > 3 || ratio < 0.17) return 0.75;
  return Math.min(Math.max(ratio, 0.35), 1.5);
}

/** What an image says about a message written for an interactive graph. */
function problemOf({ text, needs }: Message, dimension: 1 | 2): string {
  if (needs === undefined) return text;
  if (needs === 1) return "This can only be drawn on a number line.";
  return dimension === 1
    ? "This can't be drawn on a number line."
    : "This needs three dimensions, which images can't show yet.";
}

/**
 * Makes a finished image of a graph, ready for a
 * worksheet, a test or a web page: an SVG, and alt text that says what it
 * shows. It needs no DOM, so it runs on a server too.
 *
 * Rows can be equations, inequalities, functions, points, and definitions the
 * others use, as in a graphing calculator. Curves stop exactly at the edges
 * of the window, with open circles at holes and dashed lines at asymptotes.
 *
 * It does its math before it returns, which can be slow for some. Run it in a
 * worker when the math comes from someone else.
 *
 * @throws {RangeError} If an option makes no sense, such as a window that
 * ends before it starts. Math that can't be graphed doesn't throw: it's in
 * `problems`.
 *
 * @example
 * ```ts
 * import { graphImage } from "@bamboo-math/graph";
 *
 * const { svg, alt } = graphImage({
 *   rows: ["y = x^2 - 4x + 3"],
 *   x: [-3, 7],
 *   y: [-3, 7],
 * });
 * // alt → "Graph on a coordinate plane, with the x-axis from −3 to 7 and the
 * //   y-axis from −3 to 7. From the top edge at about x = −0.8, the curve
 * //   falls to a low point at (2, −1), then rises to …"
 * ```
 */
export function graphImage(options: GraphImageOptions): GraphImage {
  const { dimension = 2, color = true, grid = true, numbers = true } = options;
  const { axisNames = ["x", "y"], altEquations = false } = options;
  const rows = readRows(options.rows);
  const { scope, repeated } = rowScope(
    rows.map(({ parsed }) => parsed?.result),
  );
  const width = sizeOf(options.width, 480, "width");
  const x = rangeOf(options.x, "x");

  const problems: GraphProblem[] = [];
  const read = rows.map((row, i) => {
    if (row.problem !== undefined) {
      problems.push({ row: i, message: row.problem });
      return { row, meaning: {} };
    }
    const meaning = rowMeaning(row.parsed, scope, repeated, dimension);
    const { message } = meaning;
    if (message?.warning) {
      problems.push({ row: i, message: problemOf(message, dimension) });
    } else if (dimension === 2 && meaning.region?.dense) {
      const text = "Its solutions are dense, so images can't shade them yet.";
      problems.push({ row: i, message: text });
    }
    return { row, meaning };
  });
  const shown = read.filter(({ meaning }) =>
    dimension === 1
      ? meaning.line !== undefined
      : meaning.curves || meaning.region || meaning.points,
  );
  const labeled = options.labels ?? (!color && shown.length > 1);
  let letters = 0;
  const named = shown.map(({ row, meaning }) => {
    const label =
      row.label ??
      definedName(row.parsed?.result) ??
      String.fromCharCode(65 + (letters++ % 26));
    return { row, meaning, label };
  });
  const inkOf = (row: ReadRow) => (color ? row.color : "#000000");
  /** What each row is called in the alt text. */
  const subjectOf = (
    { row, label }: (typeof named)[number],
    i: number,
    kind: string,
  ): Subject => {
    const strand = altEquations ? row.strand() : undefined;
    const colored = color ? colorName(row.color) : undefined;
    const several = named.length > 1;
    return {
      name: labeled
        ? `${kind} ${label}`
        : several
          ? `${kind} ${i + 1}${colored ? `, in ${colored},` : ""}`
          : undefined,
      equation: strand && readStrand(strand, { structsContext: rowContext }),
    };
  };
  const finish = (height: number, described: string, drawing: string[]) => {
    const alt = options.alt ?? described;
    const svg = image(width, height, alt, drawing);
    return { svg, alt, width, height, problems };
  };

  if (dimension === 1) {
    const scale = (width - 2 * lineMargin) / (x[1] - x[0]);
    const ticks = axisTicks(x, scale, options.xStep, "x");
    const sets = named.map((each): LineSet =>
      lineSet(each.meaning.line!, scope, x, 1 / scale),
    );
    const drawn = named.map(({ row, label }, i) => ({
      set: sets[i]!,
      color: inkOf(row),
      ...(labeled && { label }),
    }));
    const name = axisNames ? axisNames[0] : undefined;
    const alt = describeLine(
      named.map((each, i) => ({
        set: sets[i]!,
        subject: subjectOf(each, i, "set"),
      })),
      x,
      ticks,
    );
    return finish(
      lineHeight(drawn, ticks),
      alt,
      drawLine(drawn, x, ticks, { numbers, name }, width),
    );
  }

  const y = rangeOf(options.y, "y");
  const style: PlaneStyle = { grid, numbers, names: axisNames || undefined };
  const layOut = (margin: Box) => {
    const across = width - margin.left - margin.right;
    const beside = margin.top + margin.bottom;
    const height = sizeOf(
      options.height,
      Math.round(across * shapeOf(x, y) + beside),
      "height",
    );
    const up = height - beside;
    const scale = [across / (x[1] - x[0]), up / (y[1] - y[0])] as const;
    const ticks = {
      x: axisTicks(x, scale[0], options.xStep, "x"),
      y: axisTicks(y, scale[1], options.yStep, "y"),
    };
    return { margin, across, up, height, scale, ticks };
  };
  // The numbers' size decides the space around the window, and the other way
  // around, so it's laid out roughly first.
  const rough = layOut(margins({ x, y }, style));
  const layout = layOut(margins({ x, y }, style, rough));
  const { margin, across, up, height, scale, ticks } = layout;
  const window: Window = { x, y, scale };
  const plots = named.map(({ meaning }): Plot =>
    plotRow(meaning as Parameters<typeof plotRow>[0], scope as Scope, window),
  );
  const alt = describePlane(
    named.map((each, i) => {
      const { region, points } = plots[i]!;
      const kind = region ? "region" : points.length > 0 ? "set" : "curve";
      return { plot: plots[i]!, subject: subjectOf(each, i, kind) };
    }),
    window,
    ticks,
    axisNames || ["x", "y"],
  );
  const drawing = drawPlane(
    named.map(({ row, label }, i) => ({
      plot: plots[i]!,
      color: inkOf(row),
      ...(labeled && { label }),
    })),
    window,
    ticks,
    style,
    { margin, width: across, height: up },
  );
  return finish(height, alt, drawing);
}
