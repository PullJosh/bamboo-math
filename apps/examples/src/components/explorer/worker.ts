// Works out the explorer's sections off the main thread, so typing never
// waits on them. Each section is sent as soon as it's ready; the page drops
// any for an entry that's since changed.
import type { Node } from "@math-libraries/structs";
import { stepsFor, type Section } from "./diagnose";

export interface Request {
  readonly id: number;
  readonly node: Node;
}

export type Response =
  | { readonly id: number; readonly section: Section }
  | { readonly id: number; readonly done: true; readonly ms: number };

self.onmessage = ({ data }: MessageEvent<Request>) => {
  const { id, node } = data;
  const start = performance.now();
  for (const step of stepsFor(node)) {
    let section: Section | undefined;
    try {
      section = step();
    } catch (error) {
      // A step that throws (differentiating a factorial, say) is left out,
      // and logged so it can be reported to the package it came from.
      console.warn(error);
    }
    if (section) self.postMessage({ id, section } satisfies Response);
  }
  const ms = performance.now() - start;
  self.postMessage({ id, done: true, ms } satisfies Response);
};
