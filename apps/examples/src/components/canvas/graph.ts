// The canvas's boxes and wires, and the outputs they give. Boxes and wires
// are plain data, replaced rather than changed, so an output is worked out
// again only when its box or one of its inputs changes.
import type { CodeResult } from "./code";
import {
  kinds,
  valueTypeNames,
  type BoxData,
  type KindName,
  type Output,
} from "./kinds";

export interface Box {
  readonly id: string;
  readonly kind: KindName;
  readonly data: BoxData;
}

/** A wire from a box's output into one of another box's inputs. */
export interface Wire {
  readonly from: string;
  readonly to: string;
  readonly input: number;
}

export interface Point {
  readonly x: number;
  readonly y: number;
}

export interface Graph {
  readonly boxes: readonly Box[];
  readonly wires: readonly Wire[];
  readonly positions: Readonly<Record<string, Point>>;
}

export const newId = () => Math.random().toString(36).slice(2, 10);

export const wireKey = (wire: Wire) => `${wire.from}->${wire.to}:${wire.input}`;

/** Whether `to`'s output reaches `from`, so a wire from `from` to `to` would loop. */
export function wouldLoop(
  wires: readonly Wire[],
  from: string,
  to: string,
): boolean {
  const seen = new Set<string>();
  const reaches = (id: string): boolean => {
    if (id === from) return true;
    if (seen.has(id)) return false;
    seen.add(id);
    return wires.some((wire) => wire.from === id && reaches(wire.to));
  };
  return reaches(to);
}

interface Cached {
  readonly box: Box;
  readonly inputs: readonly unknown[];
  readonly code: CodeResult | undefined;
  readonly output: Output;
}

/**
 * Works out every box's output. `cache` keeps each box's last output, reused
 * while the box and its inputs are the same objects.
 */
export function evaluate(
  boxes: readonly Box[],
  wires: readonly Wire[],
  codeResults: Readonly<Record<string, CodeResult>>,
  cache: Map<string, Cached>,
): Record<string, Output> {
  const byId = new Map(boxes.map((box) => [box.id, box]));
  const outputs: Record<string, Output> = {};
  const working = new Set<string>();

  const outputOf = (box: Box): Output => {
    if (outputs[box.id]) return outputs[box.id]!;
    if (working.has(box.id)) return { error: "The wires loop." };
    working.add(box.id);
    const kind = kinds[box.kind];
    const inputs = kind.inputs.map((type, index): Output => {
      const wire = wires.find((w) => w.to === box.id && w.input === index);
      const source = wire && byId.get(wire.from);
      if (!source) return { waiting: `Connect a ${valueTypeNames[type]}.` };
      const output = outputOf(source);
      return output.value === undefined
        ? { waiting: `Waiting for ${kinds[source.kind].title}.` }
        : output;
    });
    const values = inputs.map((input) => input.value);
    const code = codeResults[box.id];
    const cached = cache.get(box.id);
    let output: Output;
    if (
      cached &&
      cached.box === box &&
      cached.code === code &&
      cached.inputs.length === values.length &&
      cached.inputs.every((value, i) => value === values[i])
    ) {
      output = cached.output;
    } else {
      output = compute(box, inputs, code);
      cache.set(box.id, { box, inputs: values, code, output });
    }
    working.delete(box.id);
    outputs[box.id] = output;
    return output;
  };

  for (const box of boxes) outputOf(box);
  for (const id of cache.keys()) if (!byId.has(id)) cache.delete(id);
  return outputs;
}

function compute(
  box: Box,
  inputs: readonly Output[],
  code: CodeResult | undefined,
): Output {
  const kind = kinds[box.kind];
  if (!kind.compute) {
    if (!code) return { waiting: "Running…" };
    if ("empty" in code) return { waiting: "Type an expression." };
    return code;
  }
  const waiting = inputs.find((input) => input.value === undefined);
  if (waiting) return { waiting: waiting.waiting };
  try {
    return kind.compute(
      inputs.map((input) => input.value),
      box.data,
    );
  } catch (error) {
    return { error: error instanceof Error ? error.message : String(error) };
  }
}

/** The graph a new canvas starts with: each conversion, wired up. */
export function starterGraph(): Graph {
  const strand = "strand";
  const box = (id: string, kind: KindName, data?: BoxData): Box => ({
    id,
    kind,
    data: data ?? kinds[kind].initialData(),
  });
  return {
    boxes: [
      box(strand, "strandCode", {
        code: [
          "[",
          "  bead(fraction, {}, {",
          '    numerator: chars("x+1"),',
          '    denominator: chars("2"),',
          "  }),",
          '  ...chars("=y"),',
          "]",
        ].join("\n"),
      }),
      box("parse", "parseStructs"),
      box("debug", "debugString"),
      box("plain", "plainText"),
      box("latex", "latex"),
      box("readLatex", "readLatex"),
      box("struct", "structCode", {
        code: 'eq(power("x", 2), add(multiply(3, "x"), -2))',
      }),
      box("structDebug", "debugString"),
    ],
    wires: [
      { from: strand, to: "parse", input: 0 },
      { from: "parse", to: "debug", input: 0 },
      { from: strand, to: "plain", input: 0 },
      { from: strand, to: "latex", input: 0 },
      { from: "latex", to: "readLatex", input: 0 },
      { from: "struct", to: "structDebug", input: 0 },
    ],
    positions: {
      [strand]: { x: 240, y: 48 },
      parse: { x: 712, y: 48 },
      debug: { x: 1112, y: 48 },
      plain: { x: 712, y: 400 },
      latex: { x: 712, y: 540 },
      readLatex: { x: 1112, y: 540 },
      struct: { x: 240, y: 760 },
      structDebug: { x: 712, y: 760 },
    },
  };
}

const storageKey = "math-libraries:canvas";

export function loadGraph(): (Graph & { view?: View }) | undefined {
  try {
    const saved = localStorage.getItem(storageKey);
    if (!saved) return undefined;
    const graph = JSON.parse(saved) as Graph & { view?: View };
    // Boxes of a kind that's since gone are dropped.
    const boxes = graph.boxes.filter((box) => box.kind in kinds);
    const ids = new Set(boxes.map((box) => box.id));
    return {
      ...graph,
      boxes,
      wires: graph.wires.filter((w) => ids.has(w.from) && ids.has(w.to)),
    };
  } catch {
    return undefined;
  }
}

export function saveGraph(graph: Graph & { view: View }): void {
  try {
    localStorage.setItem(storageKey, JSON.stringify(graph));
  } catch {
    // Without storage the canvas still works; it just isn't kept.
  }
}

/** Where the canvas is looking: screen = world × zoom + offset. */
export interface View {
  readonly x: number;
  readonly y: number;
  readonly zoom: number;
}
