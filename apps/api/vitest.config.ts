import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    environment: "node",
    // Integration tests share one test database, so run files serially.
    // Race tests still create independent Prisma clients (see src/prisma.ts).
    fileParallelism: false,
    // Database state changes every run; never reuse the prior run's ordering cache.
    cache: false,
    passWithNoTests: true,
    coverage: {
      provider: "v8",
      include: ["src/**/*.ts"],
      exclude: ["src/**/*.test.ts", "src/**/*.spec.ts", "src/test/**"],
      reporter: ["text", "html", "lcov"],
    },
  },
});
