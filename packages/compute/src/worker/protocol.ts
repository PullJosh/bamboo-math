// The messages between a compute client and the worker serving it. Every
// request but `dispose` gets one reply with its id.

/** A request from a client to a worker. */
export type Request =
  | {
      /** Calls compute's export `name`; a function it returns is kept as `keep`. */
      readonly kind: "call";
      readonly id: number;
      readonly name: string;
      readonly args: readonly unknown[];
      readonly keep: number;
    }
  | {
      /** Calls the kept function `handle` once. */
      readonly kind: "apply";
      readonly id: number;
      readonly handle: number;
      readonly args: readonly unknown[];
    }
  | {
      /** Calls the kept function `handle` once for each list of arguments. */
      readonly kind: "each";
      readonly id: number;
      readonly handle: number;
      readonly args: readonly (readonly unknown[])[];
    }
  | {
      /** Forgets the kept function `handle`. */
      readonly kind: "dispose";
      readonly handle: number;
    };

/** A worker's reply to a request. */
export type Reply =
  | {
      readonly id: number;
      readonly ok: true;
      readonly value: unknown;
      /** Whether the call returned a function, which the worker kept. */
      readonly kept: boolean;
    }
  | {
      readonly id: number;
      readonly ok: false;
      readonly message: string;
    };

/**
 * A `Port` sends and receives messages. {@link serveCompute} uses one to talk
 * to the page. Inside a web worker, the worker itself is one, and that's the
 * default. You'd only need this type to run `serveCompute` somewhere else, such
 * as over a `MessageChannel` in a test.
 */
export interface Port {
  /**
   * Sends a message to the other end.
   *
   * @param message - The reply to a calculation.
   */
  postMessage(message: unknown): void;
  /**
   * The function called with each message that arrives. `serveCompute` sets
   * this, replacing any function you've put here.
   */
  onmessage: ((event: { readonly data: unknown }) => void) | null;
}
