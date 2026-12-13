// The client's side: compute's functions, called in web workers. Only
// compute's types are imported, so a page that does its math through the
// client doesn't load compute's code itself.
import type * as Compute from "../index.js";
import type { Reply, Request } from "./protocol.js";

/**
 * What {@link computeClient} needs of a worker: a
 * browser `Worker` has all of it.
 */
export interface WorkerLike {
  postMessage(message: unknown): void;
  terminate(): void;
  addEventListener(
    type: "message",
    listener: (event: { readonly data: unknown }) => void,
  ): void;
  addEventListener(type: "error", listener: (event: unknown) => void): void;
}

/** Options for {@link computeClient}. */
export interface ComputeClientOptions {
  /** How many workers to share the work between, at most. 2 unless given. */
  readonly workers?: number;
  /**
   * How long one request may run, in milliseconds, before its worker is
   * stopped and another started in its place. 3000 unless given.
   */
  readonly deadline?: number;
}

/**
 * Why a call through a {@link computeClient} gave
 * no value: it ran past the deadline (`timedOut`), it threw or its worker
 * failed (`failed`), its compiled function was disposed of first
 * (`disposed`), or the client was terminated (`terminated`).
 */
export class ComputeWorkerError extends Error {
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
 * A function compute returned, kept in a worker,
 * as `compileCurve` returns a sampler: called as it is, with a promise of
 * its value. `each` calls it once for each list of arguments in one
 * message, for work done at many points, such as each pixel of a graph.
 * `dispose` lets the worker forget it.
 */
export interface Compiled<F extends Fn> {
  (...args: Parameters<F>): Promise<ReturnType<F>>;
  each(calls: readonly Parameters<F>[]): Promise<ReturnType<F>[]>;
  dispose(): void;
}

/** A value from a worker: a function comes back {@link Compiled}. */
type Returned<R> = R extends Fn ? Compiled<R> : R;

/**
 * Compute's export `F`, called in a worker, keeping both signatures of a
 * function with two, as `compileFloat` has.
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
 * Compute's functions, each called in a worker,
 * from {@link computeClient}: the same names and arguments, each giving a
 * promise of its value, or a {@link Compiled} function where it returns a
 * function.
 */
export type ComputeClient = {
  readonly [K in FunctionName]: Remote<(typeof Compute)[K]>;
} & {
  /** Stops every worker, failing every call not yet answered. */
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
 * Compute, run in web workers, so that slow math
 * never holds up the page, and math that runs on too long is stopped.
 * `create` makes a worker whose module calls `serveCompute` from `@math-libraries/compute/worker`; it's
 * called again whenever a worker has to be replaced.
 *
 * Each worker answers one request at a time, and a request that runs past
 * `deadline` stops its worker: the call fails with a
 * {@link ComputeWorkerError} of kind `timedOut`, a new worker takes its
 * place, and the functions the old one kept are made again there, when
 * they're next called. Work is shared between up to `workers` workers; a
 * compiled function stays with the worker that made it, which remembers
 * what it has worked out.
 *
 * @example
 * ```ts
 * import { computeClient } from "@math-libraries/compute/client";
 * import { power } from "@math-libraries/structs";
 *
 * const compute = computeClient(
 *   () => new Worker(new URL("./compute.worker.ts", import.meta.url), { type: "module" }),
 * );
 * const sample = await compute.compileCurve(power("x", 2), {}, "x");
 * const { pieces } = await sample(-10, 10, 0.01);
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
