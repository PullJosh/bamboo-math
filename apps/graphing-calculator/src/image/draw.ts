// Asks the worker for images, one at a time.
import type { DrawReply, DrawRequest } from "./image.worker";

/** How long an image can take, in milliseconds. */
const deadline = 5000;

interface Waiting {
  readonly request: DrawRequest;
  readonly settle: (reply: DrawReply | undefined) => void;
}

export interface ImageDrawer {
  /**
   * Draws an image. Undefined if another was asked for before this one was
   * begun, since only the latest is wanted.
   */
  draw(request: DrawRequest): Promise<DrawReply | undefined>;
  close(): void;
}

export function imageDrawer(): ImageDrawer {
  let worker: Worker | undefined;
  let running: Waiting | undefined;
  let next: Waiting | undefined;
  let timer: ReturnType<typeof setTimeout> | undefined;

  const stop = () => {
    clearTimeout(timer);
    worker?.terminate();
    worker = undefined;
  };
  const finish = (reply: DrawReply | undefined) => {
    clearTimeout(timer);
    running?.settle(reply);
    running = next;
    next = undefined;
    if (running) start(running);
  };
  const fail = (error: string) => {
    stop();
    finish({ error });
  };
  const start = ({ request }: Waiting) => {
    if (!worker) {
      worker = new Worker(new URL("./image.worker.ts", import.meta.url), {
        type: "module",
      });
      worker.onmessage = (event: MessageEvent<DrawReply>) => finish(event.data);
      worker.onerror = () => fail("This image couldn't be drawn.");
    }
    timer = setTimeout(
      () => fail("This graph takes too long to draw."),
      deadline,
    );
    worker.postMessage(request);
  };

  return {
    draw: (request) =>
      new Promise((settle) => {
        if (running) {
          next?.settle(undefined);
          next = { request, settle };
        } else start((running = { request, settle }));
      }),
    close() {
      stop();
      running?.settle(undefined);
      next?.settle(undefined);
      running = next = undefined;
    },
  };
}
