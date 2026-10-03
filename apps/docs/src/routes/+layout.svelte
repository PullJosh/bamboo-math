<script lang="ts">
  import "../app.css";
  import NavLink from "#lib/components/NavLink.svelte";

  let { children } = $props();
</script>

<div class="flex min-h-screen flex-col">
  <header class="border-b px-8 py-4">
    <nav>
      <a href="/">Home</a>
    </nav>
  </header>

  <div class="flex flex-1">
    <aside class="border-r">
      <nav>
        <ul class="mb-4">
          <li><NavLink href="/">Welcome</NavLink></li>
        </ul>

        <h2 class="font-bold">Typing</h2>
        <ul class="mb-4">
          <li><NavLink href="/typing/input">Input</NavLink></li>
          <li><NavLink href="/typing/plain-text">Plain Text</NavLink></li>
          <li><NavLink href="/typing/latex">LaTeX</NavLink></li>
        </ul>

        <h2 class="font-bold">Graphing</h2>
        <ul class="mb-4">
          <li><NavLink href="/graphing/graph">Graph</NavLink></li>
          <li><NavLink href="/graphing/graph-data">Graph Data</NavLink></li>
        </ul>

        <h2 class="font-bold">Computation</h2>
        <ul class="mb-4">
          <li><NavLink href="/computation/compute">Compute</NavLink></li>
          <li>
            <NavLink href="/computation/answer-checking"
              >Answer Checking</NavLink
            >
          </li>
        </ul>

        <h2 class="font-bold">Shared</h2>
        <ul class="mb-4">
          <li><NavLink href="/shared/structs">Structs</NavLink></li>
        </ul>

        <h2 class="font-bold">Example Apps</h2>
        <ul class="mb-4">
          <li>
            <NavLink href="/example-apps/graphing-calculator"
              >Graphing Calculator</NavLink
            >
          </li>
          <li><NavLink href="/example-apps/graph-api">Graph API</NavLink></li>
        </ul>
      </nav>
    </aside>
    <main
      class="flex-1 [&>h1]:mb-4 [&>h1]:text-2xl [&>h1]:font-bold [&>h2]:mb-4 [&>h2]:text-xl [&>h2]:font-bold [&>h3]:mb-4 [&>h3]:text-lg [&>h3]:font-bold [&>ul]:list-disc [&>ul]:pl-8"
    >
      {@render children()}
    </main>
  </div>
</div>
