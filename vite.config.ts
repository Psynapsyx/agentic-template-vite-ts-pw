/// <reference types="vitest/config" />
// Vite config. The `test` block configures Vitest, which reads this same file.
import { defineConfig } from 'vite';
// The app version comes from package.json at build time, so the page can never
// show a stale, hand-typed number. release-please owns the value in package.json.
import packageJson from './package.json' with { type: 'json' };
// The short commit SHA identifies each deployed build, since several builds can
// share one release version. It's null outside a git checkout.
import { shortCommitSha } from './git-commit.ts';

export default defineConfig({
  // GitHub Pages serves the site from https://<owner>.github.io/<repo>/, so
  // asset URLs need this prefix. It applies to dev and preview too, so every
  // environment serves the app at the same path. The repo name is taken from
  // `name` in package.json, which must match it (an unscoped name, no "@x/").
  base: `/${packageJson.name}/`,
  // Compile-time constants: Vite replaces each identifier with the given code.
  // Values must be JSON-encoded so they land in the bundle as string literals.
  // Types live in src/vite-env.d.ts.
  define: {
    __APP_VERSION__: JSON.stringify(packageJson.version),
    __APP_COMMIT__: JSON.stringify(shortCommitSha()),
  },
  test: {
    environment: 'node',
    include: ['src/**/*.test.ts', 'scripts/**/*.test.ts'],
    coverage: {
      provider: 'v8',
      reporter: ['text', 'text-summary', 'html'],
      include: ['src/**/*.ts', 'scripts/**/*.ts'],
      exclude: [
        '**/*.test.ts',
        '**/*.d.ts',
        // The DOM entry point is covered by the Playwright tests in e2e/, not by unit tests.
        'src/main.ts',
      ],
      // `npm run test:coverage` fails if any metric drops below these.
      // Raise them as the project grows; see "Coverage" in the README.
      thresholds: {
        lines: 90,
        functions: 90,
        statements: 90,
        branches: 85,
      },
    },
  },
});
