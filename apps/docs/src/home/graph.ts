// Draws the graph demo's graph: once on the server, for the page to open with,
// and then in the demo's worker (graph.worker.ts) as the user types.

import { graphImage, rowContext } from "@bamboo-math/graph";
import { parseStructs, type Strand } from "@bamboo-math/strands";

import { grammar } from "./grammar.ts";

/** A graph, ready to show. */
export interface Graph {
  alt: string;
  height: number;
  /** Why it isn't all there, if it isn't. */
  problem?: string;
  svg: string;
  width: number;
}

/** The graph of what's typed, or nothing if it doesn't parse. */
export function graphOf(strand: Strand): Graph | undefined {
  const { result } = parseStructs(strand, grammar.parselets, rowContext);
  // An empty input has an empty graph.
  if (!result && strand.length > 0) return undefined;
  const { problems, ...image } = graphImage({
    rows: result ? [result] : [],
    width: 440,
    x: [-10, 10],
    y: [-5, 5],
  });
  const [problem] = problems;
  return problem ? { ...image, problem: problem.message } : image;
}
