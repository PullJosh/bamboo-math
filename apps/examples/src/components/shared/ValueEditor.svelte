<script lang="ts">
  // A strand or struct typed two ways, in two tabs that stay in step: as
  // TypeScript with the package's helpers, and as JSON. The TypeScript is
  // what runs. When it builds a value, the JSON is written from it; when
  // the JSON is edited into a value, the TypeScript is written from it, with
  // helpers wherever they rebuild it exactly.
  import { onDestroy, untrack } from "svelte";
  import {
    runCode,
    strandsJsonLanguage,
    strandsLanguage,
    structsJsonLanguage,
    structsLanguage,
    valueProblem,
    type CodeData,
    type CodeResult,
  } from "./code";
  import CodeEditor from "./CodeEditor.svelte";
  import { printStrand, printStruct } from "./print-code";
  import type { Strand } from "@math-libraries/strands";
  import type { Node } from "@math-libraries/structs";

  interface Props {
    kind: "strand" | "struct";
    /** A name for the editors' virtual files, unique on the page. */
    file: string;
    data: CodeData;
    onchange: (patch: Partial<CodeData>) => void;
    /** Called with what the TypeScript gives each time it runs. */
    onresult: (result: CodeResult) => void;
  }

  let { kind, file, data, onchange, onresult }: Props = $props();

  const languages = $derived(
    kind === "struct"
      ? { code: structsLanguage, json: structsJsonLanguage }
      : { code: strandsLanguage, json: strandsJsonLanguage },
  );
  const tab = $derived(data.tab ?? "typescript");

  /** Why the JSON typed doesn't make a value, if it doesn't. */
  let jsonProblem = $state<string>();
  /** Whether the TypeScript last ran without building a value. */
  let codeFailed = $state(false);

  // The TypeScript runs a moment after it stops changing.
  let ran: string | undefined;
  let timer: ReturnType<typeof setTimeout> | undefined;
  $effect(() => {
    const code = data.code;
    const language = languages.code;
    if (ran === code) return;
    const first = ran === undefined;
    ran = code;
    clearTimeout(timer);
    timer = setTimeout(
      async () => {
        const result = await runCode(language, code);
        if (ran !== code) return;
        onresult(result);
        const built =
          "value" in result && !valueProblem[kind](result.value)
            ? result.value
            : undefined;
        codeFailed = built === undefined;
        if (built !== undefined && untrack(() => data.jsonFor) !== code) {
          jsonProblem = undefined;
          onchange({ json: JSON.stringify(built, null, 2), jsonFor: code });
        }
      },
      first ? 0 : 200,
    );
  });
  onDestroy(() => clearTimeout(timer));

  function editJson(text: string) {
    let value: unknown;
    try {
      value = JSON.parse(text);
    } catch (error) {
      jsonProblem = error instanceof Error ? error.message : String(error);
      onchange({ json: text });
      return;
    }
    const problem = valueProblem[kind](value);
    if (problem) {
      jsonProblem = problem;
      onchange({ json: text });
      return;
    }
    let code: string;
    try {
      code =
        kind === "struct"
          ? printStruct(value as Node)
          : printStrand(value as Strand);
    } catch {
      // JSON is TypeScript too.
      code = text;
    }
    jsonProblem = undefined;
    onchange({ json: text, code, jsonFor: code });
  }

  const stale = $derived(codeFailed && data.jsonFor !== data.code);
</script>

<div class="value-editor">
  <div class="code-tabs" role="tablist" aria-label="Code as">
    <button
      role="tab"
      aria-selected={tab === "typescript"}
      onclick={() => onchange({ tab: "typescript" })}>TypeScript</button
    >
    <button
      role="tab"
      aria-selected={tab === "json"}
      onclick={() => onchange({ tab: "json" })}>JSON</button
    >
    {#if tab === "json" && jsonProblem}
      <span class="code-tabs-note problem" title={jsonProblem}
        >Not used: {jsonProblem}</span
      >
    {:else if tab === "json" && stale}
      <span class="code-tabs-note"
        >Out of step: the TypeScript doesn't build a {kind}</span
      >
    {:else if tab === "typescript" && jsonProblem}
      <span class="code-tabs-note">From the last JSON that read</span>
    {/if}
  </div>
  {#if tab === "typescript"}
    <CodeEditor
      file="{file}.ts"
      language={languages.code}
      code={data.code}
      onchange={(code) => onchange({ code })}
    />
  {:else}
    <CodeEditor
      file="{file}.json.ts"
      language={languages.json}
      code={data.json ?? ""}
      onchange={editJson}
    />
  {/if}
</div>
