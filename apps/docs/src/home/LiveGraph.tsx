"use client";

// An input with the graph of what's in it below, redrawn as the user types
// (GraphDemo.tsx).

import type { Strand } from "@bamboo-math/strands";

import { MathInput } from "@bamboo-math/input-react";
import { useEffect, useRef, useState } from "react";

import type { Graph } from "./graph.ts";

import { Grapher } from "./grapher.ts";

interface Shown {
  graph: Graph;
  message?: string;
  /** Whether the graph is of earlier math, as this has none. */
  stale: boolean;
}

export function LiveGraph(props: {
  /** The graph of the math it starts with. */
  graph: Graph;
  math: Strand;
}) {
  const [shown, setShown] = useState<Shown>({
    graph: props.graph,
    stale: false,
  });
  const grapher = useRef<Grapher>(undefined);
  useEffect(() => {
    const own = new Grapher((drawn) =>
      setShown((last) => {
        if ("graph" in drawn) {
          const { graph } = drawn;
          return { graph, message: graph.problem, stale: false };
        }
        const slow = drawn.trouble === "slow";
        return {
          graph: last.graph,
          message: slow ? "This takes too long to graph." : undefined,
          stale: true,
        };
      }),
    );
    grapher.current = own;
    return () => own.dispose();
  }, []);
  const { graph, message, stale } = shown;
  return (
    <div className="ml-home-graph">
      <MathInput
        aria-label="Math to graph"
        className="ml-home-input ml-home-input-small"
        defaultValue={props.math}
        element="div"
        font="stix-two"
        onChange={(state) => grapher.current?.draw(state.root)}
      />
      <div className="ml-home-graph-figure" data-stale={stale || undefined}>
        <img
          alt={graph.alt}
          height={graph.height}
          src={`data:image/svg+xml,${encodeURIComponent(graph.svg)}`}
          width={graph.width}
        />
        <p className="ml-home-graph-message" role="status">
          {message}
        </p>
      </div>
    </div>
  );
}
