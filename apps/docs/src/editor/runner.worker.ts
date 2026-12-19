// Runs the editor's program away from the page, so code that never finishes
// can be stopped without freezing it, and works out what each part gave as
// the examples show it.

import * as compute from "@bamboo-math/compute";
import * as structs from "@bamboo-math/structs";

import type { Out } from "../components/example-code.ts";
import type { Display } from "../components/example-display.ts";

import {
  formatJson,
  showsJson,
  strandsWriter,
  toDisplay,
} from "../components/example-values.ts";

export interface RunRequest {
  body: string;
  id: number;
}

/** What a part gave, as its preview shows it. */
export interface Shown {
  display: Display;
  /** The value's JSON, as formatJson writes it, where it adds to the display. */
  json?: string;
}

export interface RunReply {
  id: number;
  /**
   * Whether this is the struct alone, sent once it's built and before the
   * computation runs, in case the computation never finishes.
   */
  early?: boolean;
  /** What the computation gave, if it ran to its last expression or threw. */
  compute?: Shown;
  /** The struct, if the struct's code built one or threw. */
  struct?: Shown;
}

const scope: Record<string, unknown> = { ...structs };
for (const [name, value] of Object.entries(compute)) {
  if (name in scope) throw new Error(`structs and compute both export ${name}`);
  scope[name] = value;
}
const writer = strandsWriter();

const errorOf = (error: unknown): Shown => ({
  display:
    error instanceof Error
      ? { kind: "error", message: error.message, name: error.name }
      : { kind: "error", message: String(error), name: "" },
});

/** A value as a preview shows it. */
function shownOf(
  value: unknown,
  context: unknown,
  same: boolean,
  write: Awaited<typeof writer>,
): Shown {
  try {
    const display: Display = same
      ? { kind: "same" }
      : toDisplay(value, write, context);
    return showsJson(value, display)
      ? { display, json: formatJson(value) }
      : { display };
  } catch (error) {
    return errorOf(error);
  }
}

/**
 * The worker's global, typed by hand: the webworker library's types would
 * apply to the whole project and change the page's own DOM types.
 */
const worker = self as unknown as {
  onmessage: ((event: MessageEvent<RunRequest>) => void) | null;
  postMessage(reply: RunReply): void;
};

/** What the struct's code gave, if it gave anything. */
function structOf(out: Out, write: Awaited<typeof writer>) {
  if (out.threw && out.stage === "struct") return errorOf(out.error);
  if ("input" in out) return shownOf(out.input, out.context, false, write);
  return undefined;
}

worker.onmessage = async ({ data: { body, id } }) => {
  const write = await writer;
  // Sent at once: the computation may never finish.
  const report = (out: Out) => {
    worker.postMessage({
      early: true,
      id,
      struct: structOf(out, write),
    });
  };
  let out: Out;
  try {
    out = new Function(...Object.keys(scope), "__report", body)(
      ...Object.values(scope),
      report,
    ) as Out;
  } catch (error) {
    worker.postMessage({ compute: errorOf(error), id });
    return;
  }
  const struct = structOf(out, write);
  const reply: RunReply = { id };
  if (struct) reply.struct = struct;
  if (out.threw && out.stage === "compute") {
    reply.compute = errorOf(out.error);
  } else if (out.hasValue) {
    const same = out.value === out.input && write.isNode(out.input);
    reply.compute = shownOf(out.value, out.context, same, write);
  }
  worker.postMessage(reply);
};
