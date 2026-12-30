// The home page's third demo: an input, and below it, the graph of what's in
// it. This part runs on the server, so the page opens with its first graph
// drawn, and without the code that draws it.

import { plainText } from "@bamboo-math/plain-text";

import { graphOf } from "./graph.ts";
import { LiveGraph } from "./LiveGraph.tsx";

const firstMath = plainText().read("y = x/3 + 2sin(x)").result ?? [];
const firstGraph = graphOf(firstMath)!;

export function GraphDemo() {
  return <LiveGraph graph={firstGraph} math={firstMath} />;
}
