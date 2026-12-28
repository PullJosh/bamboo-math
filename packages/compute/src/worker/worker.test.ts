import {
  call,
  constants,
  divide,
  integral,
  power,
  symbol,
} from "@bamboo-math/structs";
import { afterEach, describe, expect, test } from "vitest";
import {
  computeClient,
  ComputeWorkerError,
  type WorkerLike,
} from "../client.js";
import { serveCompute } from "../worker.js";
import type { Port } from "./protocol.js";

/** A pair of linked ports, which structured-clone what's sent, as workers do. */
interface Channel {
  readonly port1: Port & { close(): void };
  readonly port2: Port & { close(): void };
}
const { MessageChannel } = globalThis as unknown as {
  MessageChannel: new () => Channel;
};

/**
 * A worker's outside, sending each message with `send`, and passing on
 * what's given to `receive` and `crash` to its listeners.
 */
class FakeWorker implements WorkerLike {
  private readonly listeners = {
    message: [] as ((event: { readonly data: unknown }) => void)[],
    error: [] as ((event: unknown) => void)[],
  };

  constructor(
    private readonly send: (message: unknown) => void = () => {},
    readonly terminate: () => void = () => {},
  ) {}

  postMessage(message: unknown): void {
    this.send(message);
  }

  addEventListener(
    type: "message" | "error",
    listener: (event: { readonly data: unknown }) => void,
  ): void {
    if (type === "message") this.listeners.message.push(listener);
    else this.listeners.error.push(listener as (event: unknown) => void);
  }

  receive(data: unknown): void {
    for (const listener of this.listeners.message) listener({ data });
  }

  crash(): void {
    for (const listener of this.listeners.error) listener(new Error("crashed"));
  }
}

/**
 * A worker serving compute in this thread, over a channel, which sends on
 * only the requests `passes` lets through, as a stuck worker would.
 */
function inThread(passes: (request: number) => boolean = () => true) {
  const { port1, port2 } = new MessageChannel();
  serveCompute(port2);
  let requests = 0;
  const worker = new FakeWorker(
    (message) => {
      if (passes(++requests)) port1.postMessage(message);
    },
    () => {
      port1.close();
      port2.close();
    },
  );
  port1.onmessage = ({ data }) => worker.receive(data);
  return worker;
}

/** A worker that takes requests and never answers, as one stuck would. */
const stuck = () => new FakeWorker();

const clients: { terminate(): void }[] = [];
const client = (...args: Parameters<typeof computeClient>) => {
  const made = computeClient(...args);
  clients.push(made);
  return made;
};
afterEach(() => {
  for (const made of clients.splice(0)) made.terminate();
});

const x = symbol("x");
const t = symbol("t");

describe("computeClient", () => {
  test("calls a function, with its value as it would give it", async () => {
    const compute = client(inThread);
    expect(await compute.evaluateFloat(power(x, 2), { x: 3 })).toBe(9);
    const found = await compute.denseBranches(power(-2, x), {}, "x");
    expect(found && "branches" in found && found.branches).toHaveLength(2);
  });

  test("keeps a compiled function in the worker", async () => {
    const compute = client(inThread);
    const f = await compute.compileFloat(power(x, 2), {}, "x");
    expect(await f(3)).toBe(9);
    expect(await f.each([[1], [2], [-4]])).toEqual([1, 4, 16]);
    const sample = await compute.compileCurve(divide(1, x), {}, "x");
    const { pieces, asymptotes } = await sample({ x: [-1, 1] }, 0.01);
    expect(pieces).toHaveLength(2);
    expect(asymptotes).toEqual([0]);
  });

  test("a surface's arrays come back as they are", async () => {
    const compute = client(inThread);
    const sample = await compute.compileSurface(power(x, 2), {}, ["x", "y"]);
    const { positions, normals, triangles } = await sample(
      { x: [0, 1], y: [0, 1] },
      1,
    );
    expect(positions).toEqual(
      new Float64Array([0, 0, 0, 1, 0, 1, 1, 1, 1, 0, 1, 0]),
    );
    expect(normals).toBeInstanceOf(Float32Array);
    expect(triangles).toEqual(new Uint32Array([0, 1, 3, 1, 2, 3]));
  });

  test("a compiled function remembers its work between calls", async () => {
    const compute = client(inThread);
    const body = call.bare(constants.sin, power(t, 2));
    const f = await compute.compileFloat(integral(body, t, 0, "x"), {}, "x");
    await f(300);
    const started = Date.now();
    await f.each([[299], [298], [297]]);
    expect(Date.now() - started).toBeLessThan(50);
  });

  test("a call that throws fails, and the worker carries on", async () => {
    const compute = client(inThread);
    const unknown = compute as unknown as Record<
      string,
      (...args: unknown[]) => Promise<unknown>
    >;
    await expect(unknown.noSuchFunction!()).rejects.toMatchObject({
      kind: "failed",
    });
    expect(await compute.evaluateFloat(power(x, 2), { x: 2 })).toBe(4);
  });

  test("arguments that can't be sent fail the call alone", async () => {
    const compute = client(inThread);
    const f = await compute.compileFloat(x, {}, "x");
    const unsendable = (() => 1) as unknown as number;
    await expect(f(unsendable)).rejects.toBeInstanceOf(ComputeWorkerError);
    expect(await f(5)).toBe(5);
  });

  test("a disposed function's calls fail", async () => {
    const compute = client(inThread);
    const f = await compute.compileFloat(x, {}, "x");
    f.dispose();
    await expect(f(1)).rejects.toMatchObject({ kind: "disposed" });
  });

  test("a call past the deadline stops its worker; a new one makes its functions again", async () => {
    let made = 0;
    // The first worker made gets stuck on its second request.
    const create = () => {
      const first = ++made === 1;
      return inThread((request) => !first || request === 1);
    };
    const compute = client(create, { workers: 1, deadline: 50 });
    const f = await compute.compileFloat(power(x, 2), {}, "x");
    await expect(f(3)).rejects.toMatchObject({ kind: "timedOut" });
    expect(made).toBe(2);
    expect(await f(4)).toBe(16);
  });

  test("a worker that fails is replaced", async () => {
    const workers: FakeWorker[] = [];
    const compute = client(
      () => {
        const worker = workers.length === 0 ? stuck() : inThread();
        workers.push(worker);
        return worker;
      },
      { workers: 1 },
    );
    const pending = compute.evaluateFloat(x, { x: 1 });
    workers[0]!.crash();
    await expect(pending).rejects.toMatchObject({ kind: "failed" });
    expect(await compute.evaluateFloat(x, { x: 7 })).toBe(7);
  });

  test("work is shared between workers", async () => {
    let made = 0;
    const compute = client(
      () => {
        made++;
        return inThread();
      },
      { workers: 3 },
    );
    await Promise.all([1, 2, 3].map((v) => compute.evaluateFloat(x, { x: v })));
    expect(made).toBe(3);
  });

  test("terminating fails what's waiting, and later calls", async () => {
    const compute = computeClient(stuck);
    const pending = compute.evaluateFloat(x, { x: 1 });
    compute.terminate();
    await expect(pending).rejects.toMatchObject({ kind: "terminated" });
    await expect(compute.evaluateFloat(x, { x: 1 })).rejects.toMatchObject({
      kind: "terminated",
    });
  });

  test("awaiting the client gives the client", async () => {
    const compute = client(inThread);
    expect(await compute).toBe(compute);
  });
});
