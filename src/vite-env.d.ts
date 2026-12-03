// Types for compile-time constants injected by `define` in vite.config.ts.

/** The app version from package.json, e.g. "0.1.0". */
declare const __APP_VERSION__: string;

/** The short SHA of the commit that was built, e.g. "a1b2c3d", or null if git was unavailable. */
declare const __APP_COMMIT__: string | null;
