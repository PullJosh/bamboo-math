import * as compute from "../index.js";
import type { Port, Reply, Request } from "./protocol.js";

/**
 * Makes a web worker ready to do math for your page. Call it once, in the
 * worker's own file, and use {@link computeClient} on the page to send it
 * calculations.
 *
 * A web worker is a script the browser runs separately from the page, so a slow
 * calculation in it doesn't freeze anything. The file usually needs nothing but
 * the two lines below. {@link computeClient} shows how to start it.
 *
 * @param port - Where to receive requests and send replies. Leave it out in a
 *   web worker. It's there for tests, and for running this somewhere other than
 *   a worker.
 *
 * @example
 * ```ts
 * // compute.worker.ts
 * import { serveCompute } from "@bamboo-math/compute/worker";
 *
 * serveCompute();
 * ```
 */
export function serveCompute(port: Port = globalThis as unknown as Port): void {
  const exports = compute as unknown as Readonly<
    Record<string, ((...args: unknown[]) => unknown) | undefined>
  >;
  const kept = new Map<number, (...args: unknown[]) => unknown>();
  const keptFunction = (handle: number) => {
    const found = kept.get(handle);
    if (!found) throw new Error(`No function is kept as ${handle}.`);
    return found;
  };
  const run = (request: Exclude<Request, { kind: "dispose" }>) => {
    switch (request.kind) {
      case "call": {
        const fn = exports[request.name];
        if (typeof fn !== "function") {
          throw new Error(`Compute has no function ${request.name}.`);
        }
        const value = fn(...request.args);
        if (typeof value !== "function") return { value, kept: false };
        kept.set(request.keep, value as (...args: unknown[]) => unknown);
        return { value: undefined, kept: true };
      }
      case "apply":
        return {
          value: keptFunction(request.handle)(...request.args),
          kept: false,
        };
      case "each": {
        const fn = keptFunction(request.handle);
        return { value: request.args.map((args) => fn(...args)), kept: false };
      }
    }
  };
  port.onmessage = ({ data }) => {
    const request = data as Request;
    if (request.kind === "dispose") {
      kept.delete(request.handle);
      return;
    }
    const failed = (error: unknown): Reply => ({
      id: request.id,
      ok: false,
      message: error instanceof Error ? error.message : String(error),
    });
    let reply: Reply;
    try {
      reply = { id: request.id, ok: true, ...run(request) };
    } catch (error) {
      reply = failed(error);
    }
    try {
      port.postMessage(reply);
    } catch (error) {
      // A value that can't be sent between threads.
      port.postMessage(failed(error));
    }
  };
}
