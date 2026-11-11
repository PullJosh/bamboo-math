import type { Node } from "@math-libraries/structs";
import { run, type Outcome } from "./run.js";
import type { Shown } from "./values.js";

// Runs the editor's code away from the page, so code that never finishes
// can be stopped without freezing it. Results come back as copies, so
// anything that can't be copied, such as a compiled function, is described
// instead.

/** A request to run `code` with `input` built first, if there is one. */
export interface RunRequest {
  id: number;
  input: string;
  code: string;
}

/** What the input and the code each gave. */
export interface RunReply {
  id: number;
  input: Shown | undefined;
  output: Shown | undefined;
}

/** `value` with anything a worker can't send, such as a function, described. */
function sendable(value: unknown, seen = new Set<unknown>()): unknown {
  if (typeof value === "function") {
    return `[function ${value.name || "(anonymous)"}]`;
  }
  if (typeof value !== "object" || value === null || seen.has(value)) {
    return value;
  }
  seen.add(value);
  if (Array.isArray(value)) return value.map((v) => sendable(v, seen));
  return Object.fromEntries(
    Object.entries(value).map(([key, v]) => [key, sendable(v, seen)]),
  );
}

function shownOf(outcome: Outcome, same?: boolean): Shown {
  if (!outcome.ok) {
    return {
      ok: false,
      error: { name: outcome.error.name, message: outcome.error.message },
    };
  }
  const { value } = outcome;
  if (typeof value === "function") {
    const described = `A function${value.name ? `, ${value.name},` : ""} taking ${value.length || "any number of"} input${value.length === 1 ? "" : "s"}. Call it in the code to see its values.`;
    return { ok: true, value: undefined, same, described };
  }
  return { ok: true, value: sendable(value), same };
}

/**
 * The worker's global, typed by hand: the webworker library's types would
 * apply to the whole project and change the page's own DOM types.
 */
const worker = self as unknown as {
  onmessage: ((event: MessageEvent<RunRequest>) => void) | null;
  postMessage(reply: RunReply): void;
};

worker.onmessage = ({ data }) => {
  const { id, input, code } = data;
  const built = input.trim() ? run(input) : undefined;
  if (built && !built.ok) {
    const reply: RunReply = { id, input: shownOf(built), output: undefined };
    worker.postMessage(reply);
    return;
  }
  const value = built?.ok ? (built.value as Node) : undefined;
  const output = code.trim() ? run(code, value) : undefined;
  const same = output?.ok ? output.value === value : undefined;
  const reply: RunReply = {
    id,
    input: built && shownOf(built),
    output: output && shownOf(output, same),
  };
  worker.postMessage(reply);
};
