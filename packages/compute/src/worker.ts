/**
 * Holds the other half of `@bamboo-math/compute/client`: the part that runs in
 * the background and does the math. Call {@link serveCompute} in your web
 * worker's file, and `computeClient` on your page.
 *
 * @packageDocumentation
 */

export { serveCompute } from "./worker/serve.js";
export type { Port } from "./worker/protocol.js";
