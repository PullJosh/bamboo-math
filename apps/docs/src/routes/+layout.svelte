<script lang="ts">
  import "../app.css";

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
          <li><a href="/">Welcome</a></li>
        </ul>

        <h2 class="font-bold">Typing</h2>
        <ul class="mb-4">
          <li><a href="#">Input</a></li>
          <li><a href="#">Plain Text</a></li>
          <li><a href="#">LaTeX</a></li>
        </ul>

        <h2 class="font-bold">Graphing</h2>
        <ul class="mb-4">
          <li><a href="#">Graph</a></li>
          <li><a href="#">Graph Data</a></li>
        </ul>

        <h2 class="font-bold">Computation</h2>
        <ul class="mb-4">
          <li><a href="#">Answer Checking</a></li>
          <li><a href="#">Compute</a></li>
        </ul>

        <h2 class="font-bold">Shared</h2>
        <ul class="mb-4">
          <li><a href="#">Structs</a></li>
        </ul>

        <h2 class="font-bold">Example Apps</h2>
        <ul class="mb-4">
          <li><a href="#">Graphing Calculator</a></li>
          <li><a href="#">Graph API</a></li>
        </ul>
      </nav>
    </aside>
    <main class="flex-1 overflow-hidden">
      {@render children()}
    </main>
  </div>
</div>
