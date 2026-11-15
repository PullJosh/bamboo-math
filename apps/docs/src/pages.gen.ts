// deno-fmt-ignore-file
// biome-ignore format: generated types do not need formatting
// prettier-ignore
import type { PathsForPages } from 'waku/router'

// prettier-ignore
type Page =
  | { path: '/computation/answer-checking'; render: 'static' }
  | { path: '/computation/compute'; render: 'static' }
  | { path: '/computation'; render: 'static' }
  | { path: '/example-apps/graph-api'; render: 'static' }
  | { path: '/example-apps/graphing-calculator'; render: 'static' }
  | { path: '/example-apps'; render: 'static' }
  | { path: '/graphing/graph-data'; render: 'static' }
  | { path: '/graphing/graph'; render: 'static' }
  | { path: '/graphing'; render: 'static' }
  | { path: '/'; render: 'static' }
  | { path: '/representations'; render: 'static' }
  | { path: '/representations/latex'; render: 'static' }
  | { path: '/representations/plain-text'; render: 'static' }
  | { path: '/representations/strands'; render: 'static' }
  | { path: '/representations/structs'; render: 'static' }
  | { path: '/typing'; render: 'static' }
  | { path: '/typing/input/getting-started'; render: 'static' }
  | { path: '/typing/input'; render: 'static' }
  | { path: '/typing/input/plugins/built-in-plugins'; render: 'static' }
  | { path: '/typing/input/plugins/custom-plugins'; render: 'static' }
  | { path: '/typing/input/plugins'; render: 'static' }

// prettier-ignore
declare module 'waku/router' {
  interface RouteConfig {
    paths: PathsForPages<Page>
  }
  interface CreatePagesConfig {
    pages: Page
  }
}
