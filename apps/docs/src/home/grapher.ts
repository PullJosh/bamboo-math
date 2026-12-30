import type { Strand } from "@bamboo-math/strands";

import type { Graph } from "./graph.ts";

/** How long a graph may take before it's given up on. */
const timeLimit = 3000;

/** What came of drawing a graph. */
export type Drawn =
  { graph: Graph } | { trouble: "slow" } | { trouble: "unparsed" };

/**
 * Draws graphs in a worker, one at a time. What's typed while it's busy waits
 * its turn, and only the latest is kept, so graphs keep up with the typing
 * however long they take.
 */
export class Grapher {
  #busy = false;
  #limit: ReturnType<typeof setTimeout> | undefined;
  #next: Strand | undefined;
  #onDrawn: (drawn: Drawn) => void;
  #worker: undefined | Worker;

  constructor(onDrawn: (drawn: Drawn) => void) {
    this.#onDrawn = onDrawn;
  }

  draw(strand: Strand) {
    this.#next = strand;
    if (!this.#busy) this.#drawNext();
  }

  dispose() {
    clearTimeout(this.#limit);
    this.#worker?.terminate();
    this.#worker = undefined;
    this.#busy = false;
    this.#next = undefined;
  }

  #drawNext() {
    const strand = this.#next;
    if (!strand) return;
    this.#next = undefined;
    this.#busy = true;
    // It isn't loaded until there's something to draw.
    this.#worker ??= this.#start();
    this.#worker.postMessage(strand);
    this.#limit = setTimeout(() => {
      // A worker can't be interrupted, only replaced.
      this.#worker?.terminate();
      this.#worker = undefined;
      this.#finish({ trouble: "slow" });
    }, timeLimit);
  }

  #finish(drawn: Drawn) {
    clearTimeout(this.#limit);
    this.#busy = false;
    this.#onDrawn(drawn);
    this.#drawNext();
  }

  #start() {
    const worker = new Worker(new URL("./graph.worker.ts", import.meta.url), {
      type: "module",
    });
    worker.onmessage = ({ data }: MessageEvent<Graph | undefined>) =>
      this.#finish(data ? { graph: data } : { trouble: "unparsed" });
    return worker;
  }
}
