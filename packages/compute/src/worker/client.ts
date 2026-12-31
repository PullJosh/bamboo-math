// The client's side: compute's functions, called in web workers. Only
// compute's types are imported, so a page that does its math through the
// client doesn't load compute's code itself.
import type * as Compute from "../index.js";
import type { Reply, Request } from "./protocol.js";

/**
 * Lists the parts of a web worker that {@link computeClient} uses. A browser's
 * own `Worker` has all of them, so you only need this type if you're supplying
 * something else in its place, such as a fake worker in a test.
 */
export interface WorkerLike {
  /**
   * Sends a request to the worker.
   *
   * @param message - The request. Pass it on unchanged.
   */
  postMessage(message: unknown): void;
  /** Stops the worker immediately, even in the middle of a calculation. */
  terminate(): void;
  /**
   * Registers a function to call with each reply from the worker.
   *
   * @param type - The event to listen for.
   * @param listener - Called with an event whose `data` is the reply.
   */
  addEventListener(
    type: "message",
    listener: (event: { readonly data: unknown }) => void,
  ): void;
  /**
   * Registers a function to call if the worker crashes or fails to load.
   *
   * @param type - The event to listen for.
   * @param listener - Called when it happens. The client then replaces the
   *   worker.
   */
  addEventListener(type: "error", listener: (event: unknown) => void): void;
}

/**
 * These options set how many workers {@link computeClient} uses and how long a
 * calculation may take. The defaults suit most pages.
 */
export interface ComputeClientOptions {
  /**
   * The most workers to run at once. With more than one, a quick calculation
   * doesn't have to wait for a slow one to finish. They're started only when
   * they're needed.
   *
   * @defaultValue `2`
   */
  readonly workers?: number;
  /**
   * How long one calculation may take, in milliseconds. After that it's
   * stopped, and its promise rejects with a {@link ComputeWorkerError} whose
   * `kind` is `"timedOut"`. Time spent waiting for a free worker doesn't count.
   *
   * @defaultValue `3000`
   */
  readonly deadline?: number;
}

/**
 * A calculation run through {@link computeClient} fails with this error when it
 * can't give you a result. Catch it to show a message or try something else.
 * Its `kind` says what happened:
 *
 * - `timedOut`: the calculation took longer than the `deadline` option allows,
 *   so it was stopped.
 * - `failed`: the function threw an error, or the worker crashed. `message` has
 *   the details.
 * - `disposed`: you called `dispose()` on a function from the client before
 *   this call to it ran.
 * - `terminated`: the client was shut down with `terminate()`.
 *
 * @example
 * ```ts
 * import {
 *   ComputeWorkerError,
 *   type ComputeClient,
 * } from "@bamboo-math/compute/client";
 * import type { Node } from "@bamboo-math/structs";
 *
 * async function factorOrGiveUp(compute: ComputeClient, node: Node) {
 *   try {
 *     return await compute.factor(node);
 *   } catch (error) {
 *     if (error instanceof ComputeWorkerError && error.kind === "timedOut") {
 *       return node; // It took too long, so leave it as it was.
 *     }
 *     throw error;
 *   }
 * }
 * ```
 */
export class ComputeWorkerError extends Error {
  /**
   * Creates an error. The client does this for you, so you'd only need it in a
   * test.
   *
   * @param kind - What went wrong.
   * @param message - A description for developers.
   */
  constructor(
    readonly kind: "timedOut" | "failed" | "disposed" | "terminated",
    message: string,
  ) {
    super(message);
    this.name = "ComputeWorkerError";
  }
}

/** Any function. */
type Fn = (...args: never[]) => unknown;

/**
 * A `Compiled` function runs in a web worker, and you call it from your page.
 * You get one from {@link computeClient} when you call something that returns a
 * function, such as `compileFloat` or `compileCurve`.
 *
 * Call it as you would the original, but `await` the result:
 *
 * ```ts
 * import type { ComputeClient } from "@bamboo-math/compute/client";
 * import { power } from "@bamboo-math/structs";
 *
 * async function squares(compute: ComputeClient) {
 *   const f = await compute.compileFloat(power("x", 2), {}, "x");
 *   await f(3); // → 9
 *   await f.each([[1], [2], [3]]); // → [1, 4, 9]
 *   f.dispose();
 * }
 * ```
 *
 * If its worker has to be replaced, the function is created again in the new
 * one the next time you call it, so you can keep using it.
 *
 * @typeParam F - The type of the original function, such as
 *   `(value: number) => number`.
 */
export interface Compiled<F extends Fn> {
  (...args: Parameters<F>): Promise<ReturnType<F>>;
  /**
   * Calls the function many times in a single trip to the worker. That's much
   * faster than awaiting each call, so use it when you need values at many
   * points. All the calls together count as one calculation against the
   * deadline.
   *
   * @param calls - The arguments for each call, as a list of lists. For a
   *   function of one variable, that's `[[1], [2], [3]]`.
   * @returns The results, in the same order.
   */
  each(calls: readonly Parameters<F>[]): Promise<ReturnType<F>[]>;
  /**
   * Lets the worker free the memory the function uses. Call it when you've
   * finished with the function. Calls that haven't started yet fail, and so
   * does any call after this.
   */
  dispose(): void;
}

/** A value from a worker: a function comes back {@link Compiled}. */
type Returned<R> = R extends Fn ? Compiled<R> : R;

/**
 * Describes how a function's type changes when it's called through
 * {@link computeClient}. It takes the same arguments, but returns a promise. If
 * the original returns a function, the promise gives you a {@link Compiled}
 * one.
 *
 * You won't usually need to name this type. It's what gives each function on a
 * {@link ComputeClient} its type.
 *
 * @typeParam F - The type of the original function, such as `typeof expand`. If
 *   it can be called in two ways, as `compileFloat` can, both are kept.
 */
export type Remote<F> = F extends {
  (...args: infer A1): infer R1;
  (...args: infer A2): infer R2;
}
  ? {
      (...args: A1): Promise<Returned<R1>>;
      (...args: A2): Promise<Returned<R2>>;
    }
  : never;

/** The names of compute's exported functions. */
type FunctionName = {
  [K in keyof typeof Compute]: (typeof Compute)[K] extends Fn ? K : never;
}[keyof typeof Compute];

/**
 * A `ComputeClient` runs math functions in the background, so they don't freeze
 * your page. You get one from {@link computeClient}. It has every function in
 * `@bamboo-math/compute`, with the same names and arguments. The only
 * difference is that each returns a promise, so `expand(node)` becomes
 * `await compute.expand(node)`.
 *
 * Functions that return another function, such as `compileFloat`, give you a
 * {@link Compiled} function, which you also `await`.
 *
 * It also has a `terminate()` method, which stops everything. Call it when you
 * no longer need the client. Any calls that haven't finished, and any you make
 * afterwards, fail with a {@link ComputeWorkerError}.
 */
export type ComputeClient = {
  readonly [K in FunctionName]: Remote<(typeof Compute)[K]>;
} & {
  /**
   * Stops all the workers. Calls that haven't finished fail with a
   * {@link ComputeWorkerError} whose `kind` is `"terminated"`, and so does any
   * call after this.
   */
  terminate(): void;
};

/** A function kept in a worker, as the client knows it. */
interface Handle {
  readonly id: number;
  /** The call that made it, to make it again in a new worker. */
  readonly name: string;
  readonly args: readonly unknown[];
  readonly slot: Slot;
  /** Whether the slot's current worker has it. */
  live: boolean;
  disposed: boolean;
}

/** A request waiting for its worker, and what to do with its reply. */
interface Job {
  readonly request: (id: number) => Request;
  readonly handle?: Handle;
  readonly resolve: (reply: Extract<Reply, { ok: true }>) => void;
  readonly reject: (error: ComputeWorkerError) => void;
}

/** One worker, its requests in order, and the functions it keeps. */
interface Slot {
  worker: WorkerLike;
  readonly queue: Job[];
  running?: { readonly job: Job; readonly id: number; readonly timer: unknown };
  readonly handles: Set<Handle>;
}

/** Timers, which every JavaScript host has, though ES2022's types don't. */
const timers = globalThis as unknown as {
  setTimeout(run: () => void, ms: number): unknown;
  clearTimeout(timer: unknown): void;
};

/**
 * Runs Bamboo's math functions in the background, so a slow calculation doesn't
 * freeze your page. It also stops any calculation that takes too long.
 *
 * The client it returns has the same functions as `@bamboo-math/compute`,
 * called with the same arguments, but each returns a promise. If your page only
 * does quick math, you don't need this: call the functions directly.
 *
 * The work happens in web workers, which are scripts the browser runs
 * separately from the page. Setting one up takes a small file of your own that
 * calls `serveCompute`:
 *
 * ```ts
 * // compute.worker.ts
 * import { serveCompute } from "@bamboo-math/compute/worker";
 *
 * serveCompute();
 * ```
 *
 * Then pass `computeClient` a function that starts that file as a worker, as in
 * the example below. Create one client and share it across your page.
 *
 * When a calculation passes the deadline, 3 seconds by default, its promise
 * rejects with a {@link ComputeWorkerError}, and a new worker takes the place
 * of the stopped one. The client then keeps working as before.
 *
 * Functions such as `compileCurve` return another function. That function stays
 * in the worker, where it can reuse what it has already worked out, and you
 * call it from the page with `await`. Call its `dispose()` when you've finished
 * with it. See {@link Compiled}.
 *
 * @param create - A function that starts a worker and returns it. It's called
 *   when the first calculation needs a worker, again if more are needed at the
 *   same time, and whenever a stopped worker has to be replaced. So it must
 *   make a new worker each time.
 * @param options - How many workers to use, and how long a calculation may
 *   take.
 *
 * @example
 * ```ts
 * import { computeClient } from "@bamboo-math/compute/client";
 * import { add, power } from "@bamboo-math/structs";
 *
 * const compute = computeClient(
 *   () =>
 *     new Worker(new URL("./compute.worker.ts", import.meta.url), {
 *       type: "module",
 *     }),
 * );
 *
 * // (x + 1)³
 * await compute.expand(power(add("x", 1), 3)); // → x³ + 3x² + 3x + 1
 *
 * // Sample the curve y = x², to draw it
 * const sample = await compute.compileCurve(power("x", 2), {}, "x");
 * const { pieces } = await sample({ x: [-10, 10] }, 0.01);
 * sample.dispose();
 * ```
 */
export function computeClient(
  create: () => WorkerLike,
  options: ComputeClientOptions = {},
): ComputeClient {
  const most = Math.max(1, options.workers ?? 2);
  const deadline = options.deadline ?? 3000;
  const slots: Slot[] = [];
  let nextId = 0;
  let terminated = false;

  const start = (slot: Slot) => {
    const worker = create();
    worker.addEventListener("message", ({ data }) => {
      if (slot.worker === worker) answer(slot, data as Reply);
    });
    worker.addEventListener("error", () => {
      if (slot.worker === worker) fail(slot, "failed", "The worker failed.");
    });
    slot.worker = worker;
  };

  /** A new worker in `slot`'s place, the running job failed with `kind`. */
  const fail = (slot: Slot, kind: "timedOut" | "failed", message: string) => {
    const running = slot.running;
    slot.running = undefined;
    if (running) timers.clearTimeout(running.timer);
    slot.worker.terminate();
    for (const handle of slot.handles) handle.live = false;
    start(slot);
    running?.job.reject(new ComputeWorkerError(kind, message));
    pump(slot);
  };

  const answer = (slot: Slot, reply: Reply) => {
    const running = slot.running;
    if (!running || reply.id !== running.id) return;
    timers.clearTimeout(running.timer);
    slot.running = undefined;
    if (reply.ok) running.job.resolve(reply);
    else running.job.reject(new ComputeWorkerError("failed", reply.message));
    pump(slot);
  };

  /** Sends `slot`'s next request, if it isn't busy. */
  const pump = (slot: Slot): void => {
    if (slot.running || terminated) return;
    const job = slot.queue.shift();
    if (!job) return;
    const handle = job.handle;
    if (handle?.disposed) {
      job.reject(new ComputeWorkerError("disposed", "It was disposed of."));
      return pump(slot);
    }
    if (handle && !handle.live) {
      // Made again in this worker first, as it was made in the last.
      slot.queue.unshift(job);
      slot.queue.unshift({
        request: (id) => ({
          kind: "call",
          id,
          name: handle.name,
          args: handle.args,
          keep: handle.id,
        }),
        resolve: () => {
          handle.live = true;
        },
        reject: (error) => {
          slot.queue.splice(slot.queue.indexOf(job), 1);
          job.reject(error);
        },
      });
      return pump(slot);
    }
    const id = nextId++;
    try {
      slot.worker.postMessage(job.request(id));
    } catch (error) {
      // Arguments that can't be sent between threads.
      job.reject(
        new ComputeWorkerError(
          "failed",
          error instanceof Error ? error.message : String(error),
        ),
      );
      return pump(slot);
    }
    const timer = timers.setTimeout(
      () => fail(slot, "timedOut", `It took longer than ${deadline} ms.`),
      deadline,
    );
    slot.running = { job, id, timer };
  };

  const enqueue = (
    slot: Slot,
    request: (id: number) => Request,
    handle?: Handle,
  ) =>
    new Promise<Extract<Reply, { ok: true }>>((resolve, reject) => {
      if (terminated) {
        reject(new ComputeWorkerError("terminated", "It was terminated."));
        return;
      }
      slot.queue.push({ request, handle, resolve, reject });
      pump(slot);
    });

  /** The slot with the least to do, started if there's room for another. */
  const leastBusy = (): Slot => {
    const load = (slot: Slot) => slot.queue.length + (slot.running ? 1 : 0);
    const idle = slots.find((slot) => load(slot) === 0);
    if (idle) return idle;
    if (slots.length < most) {
      const slot: Slot = {
        worker: undefined as unknown as WorkerLike,
        queue: [],
        handles: new Set(),
      };
      start(slot);
      slots.push(slot);
      return slot;
    }
    return slots.reduce((a, b) => (load(b) < load(a) ? b : a));
  };

  const compiled = (handle: Handle): Compiled<Fn> => {
    const call = async (...args: unknown[]) => {
      const reply = await enqueue(
        handle.slot,
        (id) => ({ kind: "apply", id, handle: handle.id, args }),
        handle,
      );
      return reply.value;
    };
    const each = async (calls: readonly (readonly unknown[])[]) => {
      const reply = await enqueue(
        handle.slot,
        (id) => ({ kind: "each", id, handle: handle.id, args: calls }),
        handle,
      );
      return reply.value as unknown[];
    };
    const dispose = () => {
      if (handle.disposed) return;
      handle.disposed = true;
      handle.slot.handles.delete(handle);
      if (handle.live && !terminated) {
        handle.slot.worker.postMessage({ kind: "dispose", handle: handle.id });
      }
    };
    return Object.assign(call, { each, dispose }) as unknown as Compiled<Fn>;
  };

  const callRemotely = async (name: string, args: unknown[]) => {
    const slot = leastBusy();
    const keep = nextId++;
    const reply = await enqueue(slot, (id) => ({
      kind: "call",
      id,
      name,
      args,
      keep,
    }));
    if (!reply.kept) return reply.value;
    const handle: Handle = {
      id: keep,
      name,
      args,
      slot,
      live: true,
      disposed: false,
    };
    slot.handles.add(handle);
    return compiled(handle);
  };

  const terminate = () => {
    if (terminated) return;
    terminated = true;
    const error = new ComputeWorkerError("terminated", "It was terminated.");
    for (const slot of slots) {
      if (slot.running) {
        timers.clearTimeout(slot.running.timer);
        slot.running.job.reject(error);
        slot.running = undefined;
      }
      for (const job of slot.queue.splice(0)) job.reject(error);
      slot.worker.terminate();
    }
  };

  return new Proxy({} as ComputeClient, {
    get: (_, name) => {
      if (name === "terminate") return terminate;
      // Not a promise, so `await client` gives the client.
      if (typeof name !== "string" || name === "then") return undefined;
      return (...args: unknown[]) => callRemotely(name, args);
    },
  });
}
