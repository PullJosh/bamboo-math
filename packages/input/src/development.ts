// Whether the input runs in development, for warnings meant only for the
// developer. Bundlers replace `process.env.NODE_ENV` with the mode they
// build for, in development as well as production (Vite and webpack do, and
// esbuild with `define`), so a production build has no warnings. Without a
// bundler there's no `process`, and the input counts as in production.

declare const process: { env: { NODE_ENV?: string } };

/** Whether this is a development build: one not built for production. */
export const development: boolean = (() => {
  try {
    return process.env.NODE_ENV !== "production";
  } catch {
    return false;
  }
})();
