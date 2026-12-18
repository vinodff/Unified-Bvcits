import { defineConfig } from "vitest/config";
import { fileURLToPath } from "node:url";

// Mirrors the "@/*" -> "./src/*" alias from tsconfig.json so tests can use the same
// import specifiers as application code.
export default defineConfig({
  resolve: {
    alias: {
      "@": fileURLToPath(new URL("./src", import.meta.url)),
    },
  },
  test: {
    environment: "node",
    include: ["src/**/*.test.ts"],
    // PGlite boots a WASM Postgres per test file; give slow machines headroom.
    testTimeout: 30_000,
    hookTimeout: 60_000,
    coverage: {
      provider: "v8",
      // Coverage gate for the Phase-2 CampusBridge backend: `npm run cb:test`.
      include: ["src/backend/campusbridge/**/*.ts", "src/shared/campusbridge/**/*.ts", "src/app/api/cb/**/*.ts"],
      exclude: ["**/__tests__/**", "**/*.test.ts"],
      reporter: ["text-summary", "text", "html", "json-summary"],
      reportsDirectory: "coverage/campusbridge",
      thresholds: { lines: 60, statements: 60, functions: 60, branches: 50 },
    },
  },
});
