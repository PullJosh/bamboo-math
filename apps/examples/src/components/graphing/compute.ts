// The graph's math runs in web workers, so a slow curve never freezes the
// page, and one that runs on too long is stopped.
import {
  computeClient,
  type ComputeClient,
} from "@math-libraries/compute/client";

let client: ComputeClient | undefined;

/** The graph's compute client, started the first time it's needed. */
export function graphCompute(): ComputeClient {
  client ??= computeClient(
    () =>
      new Worker(new URL("./compute.worker.ts", import.meta.url), {
        type: "module",
      }),
    {
      workers: Math.max(1, Math.min(4, navigator.hardwareConcurrency - 1)),
      deadline: 3000,
    },
  );
  return client;
}
