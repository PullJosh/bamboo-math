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
  | { path: '/shared'; render: 'static' }
  | { path: '/shared/structs'; render: 'static' }
  | { path: '/typing'; render: 'static' }
  | { path: '/typing/input/getting-started'; render: 'static' }
  | { path: '/typing/input'; render: 'static' }
  | { path: '/typing/latex'; render: 'static' }
  | { path: '/typing/plain-text'; render: 'static' }

// prettier-ignore
declare module 'waku/router' {
  interface RouteConfig {
    paths: PathsForPages<Page>
  }
  interface CreatePagesConfig {
    pages: Page
  }
}
