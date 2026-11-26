<script lang="ts">
  // A code box's editor: TypeScript, with the box's package in scope.
  import { EditorState } from "@codemirror/state";
  import { EditorView } from "@codemirror/view";
  import { onMount } from "svelte";
  import type { CodeLanguage } from "./code";
  import { typescript } from "./typescript/client";
  import { codeExtensions } from "./typescript/extensions";

  interface Props {
    /** A name for the editor's virtual file, unique on the canvas. */
    file: string;
    language: CodeLanguage;
    code: string;
    onchange: (code: string) => void;
  }

  let { file, language, code, onchange }: Props = $props();

  let parent: HTMLDivElement;
  let view: EditorView | undefined;

  onMount(() => {
    view = new EditorView({
      parent,
      state: EditorState.create({
        doc: code,
        extensions: codeExtensions(file, language, (next) => onchange(next)),
      }),
    });
    void typescript.update(file, language.scope, code);
    return () => {
      view?.destroy();
      void typescript.remove(file);
    };
  });

  // Code changed from outside the editor, as when the canvas is reset.
  $effect(() => {
    const next = code;
    if (view && next !== view.state.doc.toString()) {
      view.dispatch({
        changes: { from: 0, to: view.state.doc.length, insert: next },
      });
    }
  });
</script>

<div class="editor" bind:this={parent}></div>

<style>
  .editor {
    min-width: 0;
    cursor: text;
  }
</style>
