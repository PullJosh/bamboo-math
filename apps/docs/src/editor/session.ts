// The editor at work: it keeps the draft, has the language worker check it
// as it's written, and has the runner run it once it parses. Code runs in a
// worker of its own, so code that never finishes is stopped after a moment
// rather than freezing the page.

import type { Draft, Problem } from "../components/example-code.ts";
import type {
  Checked,
  Completion,
  Description,
  Diagnostic,
  Hover,
  Reply,
  Request,
  SignatureHelp,
} from "./language.worker.ts";
import type { RunReply, RunRequest, Shown } from "./runner.worker.ts";

/** What the previews show. */
export interface Previews {
  compute?: Shown;
  problems: Problem[];
  /**
   * Why the previews are older than the code, if they are: it has a syntax
   * error, or it's being checked or run.
   */
  stale?: "checking" | "loading" | "running" | "syntax";
  struct?: Shown;
}

export interface SessionEvents {
  /** TypeScript's diagnostics for the draft it was given. */
  diagnosed(draft: Draft, diagnostics: Record<keyof Draft, Diagnostic[]>): void;
  previewed(previews: Previews): void;
}

/** How long code may run before it's stopped. */
const timeLimit = 3000;
/** How long typing must pause before the draft is checked again. */
const pause = 200;

type Ask = Request extends infer R
  ? R extends Request
    ? Omit<R, "draft" | "id">
    : never
  : never;

export class Session {
  #draft: Draft;
  #events: SessionEvents;
  #language: Worker;
  #runner!: Worker;
  #pending = new Map<number, (reply: Reply) => void>();
  #nextId = 0;
  #runId = 0;
  #typing: ReturnType<typeof setTimeout> | undefined;
  #limit: ReturnType<typeof setTimeout> | undefined;
  #previews: Previews = { problems: [], stale: "loading" };

  constructor(draft: Draft, events: SessionEvents) {
    this.#draft = draft;
    this.#events = events;
    this.#language = new Worker(
      new URL("./language.worker.ts", import.meta.url),
      { type: "module" },
    );
    this.#language.onmessage = ({ data }: MessageEvent<Reply>) => {
      this.#pending.get(data.id)?.(data);
      this.#pending.delete(data.id);
    };
    this.#startRunner();
    void this.#check();
  }

  get draft(): Draft {
    return this.#draft;
  }

  /** Takes the draft as it's now written, and checks it after a pause. */
  write(draft: Draft) {
    this.#draft = draft;
    clearTimeout(this.#typing);
    this.#typing = setTimeout(() => void this.#check(), pause);
  }

  complete(part: keyof Draft, pos: number): Promise<Completion[]> {
    return this.#ask<Completion[]>({ part, pos, type: "complete" });
  }

  describe(
    part: keyof Draft,
    pos: number,
    name: string,
  ): Promise<Description | undefined> {
    return this.#ask({ name, part, pos, type: "describe" });
  }

  hover(part: keyof Draft, pos: number): Promise<Hover | undefined> {
    return this.#ask({ part, pos, type: "hover" });
  }

  signature(
    part: keyof Draft,
    pos: number,
  ): Promise<SignatureHelp | undefined> {
    return this.#ask({ part, pos, type: "signature" });
  }

  dispose() {
    clearTimeout(this.#typing);
    clearTimeout(this.#limit);
    this.#language.terminate();
    this.#runner.terminate();
  }

  #ask<T>(ask: Ask): Promise<T> {
    const id = ++this.#nextId;
    const request = { ...ask, draft: this.#draft, id } as Request;
    return new Promise((resolve, reject) => {
      this.#pending.set(id, (reply) =>
        reply.error === undefined
          ? resolve(reply.result as T)
          : reject(new Error(reply.error)),
      );
      this.#language.postMessage(request);
    });
  }

  #show(previews: Partial<Previews>) {
    this.#previews = { ...this.#previews, ...previews };
    this.#events.previewed(this.#previews);
  }

  async #check() {
    const draft = this.#draft;
    if (this.#previews.stale !== "loading") this.#show({ stale: "checking" });
    const checked = await this.#ask<Checked>({ type: "check" });
    // A newer draft is on its way.
    if (draft !== this.#draft) return;
    this.#events.diagnosed(draft, checked.diagnostics);
    if (!checked.program) {
      this.#show({ stale: "syntax" });
      return;
    }
    this.#run(checked.program.body, checked.program.problems);
  }

  #startRunner() {
    this.#runner = new Worker(new URL("./runner.worker.ts", import.meta.url), {
      type: "module",
    });
    this.#runner.onmessage = ({ data }: MessageEvent<RunReply>) => {
      // Only the latest run's result is shown.
      if (data.id !== this.#runId) return;
      if (data.early) {
        this.#show({ struct: data.struct });
        return;
      }
      clearTimeout(this.#limit);
      this.#show({
        compute: data.compute,
        stale: undefined,
        struct: data.struct,
      });
    };
  }

  #run(body: string, problems: Problem[]) {
    const request: RunRequest = { body, id: ++this.#runId };
    clearTimeout(this.#limit);
    this.#show({ problems, stale: "running" });
    this.#runner.postMessage(request);
    this.#limit = setTimeout(() => {
      // A worker can't be interrupted, only replaced.
      this.#runner.terminate();
      this.#startRunner();
      const stopped: Shown = {
        display: {
          kind: "error",
          label: "Stopped",
          message: `This ran for more than ${timeLimit / 1000} seconds. It may never finish.`,
          name: "",
        },
      };
      // The struct, if it was built, came back before the computation ran.
      this.#show({ compute: stopped, stale: undefined });
    }, timeLimit);
  }
}
