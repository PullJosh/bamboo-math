// Whether the input runs in development, for warnings meant only for the
// developer. Bundlers replace `process.env.NODE_ENV` with the mode they
// build in, in development as well as production (Vite and webpack do, and
// esbuild with `define`), as React relies on, so a production build has no
// warnings. Where nothing sets it, as without a bundler, it's taken to be
// development, as the React adapter takes it.

declare const process: { env: { NODE_ENV?: string } };

/** Whether this isn't a production build. */
export const development: boolean = (() => {
  try {
    return process.env.NODE_ENV !== "production";
  } catch {
    return true;
  }
})();
