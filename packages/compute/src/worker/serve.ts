import * as compute from "../index.js";
import type { Port, Reply, Request } from "./protocol.js";

/**
 * Serves compute to a {@link computeClient} from
 * inside a web worker: call it once in the worker's module, and the worker
 * runs whatever compute function the client asks for. A function that
 * returns a function, as `compileCurve` does, keeps the returned function
 * in the worker, with whatever it has worked out and remembered, and the
 * client calls it there.
 *
 * `port` is where requests come from and replies go: the worker's own
 * global scope unless given, as it is in tests.
 *
 * @example
 * ```ts
 * // compute.worker.ts
 * import { serveCompute } from "@math-libraries/compute/worker";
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
