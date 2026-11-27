// The canvas's side of its TypeScript worker: one worker for every code box,
// started the first time it's needed.
import type {
  CompletionEntry,
  Details,
  Diagnostic,
  QuickInfo,
  Request,
  Response,
  SignatureHelp,
} from "./protocol";

type Body = Request extends infer R
  ? R extends Request
    ? Omit<R, "id">
    : never
  : never;

let worker: Worker | undefined;
let nextId = 0;
const pending = new Map<number, (result: unknown) => void>();

function send<T>(body: Body): Promise<T> {
  if (!worker) {
    worker = new Worker(new URL("./worker.ts", import.meta.url), {
      type: "module",
    });
    worker.onmessage = ({ data }: MessageEvent<Response>) => {
      pending.get(data.id)?.(data.result);
      pending.delete(data.id);
    };
  }
  const id = nextId++;
  return new Promise((resolve) => {
    pending.set(id, resolve as (result: unknown) => void);
    worker!.postMessage({ ...body, id } as Request);
  });
}

/** The scope a code box's code runs in, and the type it should have. */
export interface CodeScope {
  /** Declarations put before the code, ending in `(`. */
  readonly prefix: string;
  /** What closes the prefix: `)`. */
  readonly suffix: string;
}

export const typescript = {
  update: (file: string, scope: CodeScope, code: string) =>
    send<null>({ type: "update", file, code, ...scope }),
  remove: (file: string) => send<null>({ type: "remove", file }),
  transpile: (code: string) => send<string>({ type: "transpile", code }),
  diagnostics: (file: string) =>
    send<Diagnostic[] | null>({ type: "diagnostics", file }),
  completions: (file: string, offset: number) =>
    send<CompletionEntry[] | null>({ type: "completions", file, offset }),
  details: (file: string, offset: number, entry: CompletionEntry) =>
    send<Details | null>({
      type: "details",
      file,
      offset,
      name: entry.name,
      source: entry.source,
      data: entry.data,
    }),
  quickInfo: (file: string, offset: number) =>
    send<QuickInfo | null>({ type: "quickInfo", file, offset }),
  signatureHelp: (file: string, offset: number) =>
    send<SignatureHelp | null>({ type: "signatureHelp", file, offset }),
};
