// Draws the graph demo's graphs away from the page, since some take a while.

import type { Strand } from "@bamboo-math/strands";

import { type Graph, graphOf } from "./graph.ts";

/**
 * The worker's global, typed by hand: the webworker library's types would
 * apply to the whole project and change the page's own DOM types.
 */
const worker = self as unknown as {
  onmessage: ((event: MessageEvent<Strand>) => void) | null;
  postMessage(graph: Graph | undefined): void;
};

worker.onmessage = ({ data }) => worker.postMessage(graphOf(data));
