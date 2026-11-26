// Messages between the canvas and its TypeScript worker. Offsets are in the
// code box's own code, without the prefix the worker adds.

export type Request = { readonly id: number } & (
  | {
      readonly type: "update";
      readonly file: string;
      readonly prefix: string;
      readonly code: string;
      readonly suffix: string;
    }
  | { readonly type: "remove"; readonly file: string }
  | { readonly type: "transpile"; readonly code: string }
  | { readonly type: "diagnostics"; readonly file: string }
  | {
      readonly type: "completions" | "quickInfo" | "signatureHelp";
      readonly file: string;
      readonly offset: number;
    }
  | {
      readonly type: "details";
      readonly file: string;
      readonly offset: number;
      readonly name: string;
      readonly source: string | undefined;
      readonly data: unknown;
    }
);

export interface Response {
  readonly id: number;
  readonly result: unknown;
}

export interface Diagnostic {
  readonly from: number;
  readonly to: number;
  readonly message: string;
  readonly severity: "error" | "warning";
}

export interface CompletionEntry {
  readonly name: string;
  readonly kind: string;
  readonly sortText: string;
  readonly insertText: string | undefined;
  readonly source: string | undefined;
  readonly data: unknown;
  readonly replacement: { from: number; to: number } | undefined;
}

export interface Details {
  readonly signature: string;
  readonly documentation: string;
}

export interface QuickInfo extends Details {
  readonly from: number;
  readonly to: number;
}

export interface SignatureHelp {
  readonly prefix: string;
  readonly parameters: readonly string[];
  readonly separator: string;
  readonly suffix: string;
  readonly active: number;
  readonly documentation: string;
  readonly overloads: number;
}
