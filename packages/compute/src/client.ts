/**
 * Runs Bamboo's math functions in the background, so a slow calculation doesn't
 * freeze your page. Start with {@link computeClient}. It works together with
 * `serveCompute` from `@bamboo-math/compute/worker`, which goes in a file of
 * its own.
 *
 * If your calculations are quick, or you're not in a browser, use
 * `@bamboo-math/compute` directly instead.
 *
 * @packageDocumentation
 */

export {
  computeClient,
  ComputeWorkerError,
  type Compiled,
  type ComputeClient,
  type ComputeClientOptions,
  type Remote,
  type WorkerLike,
} from "./worker/client.js";
