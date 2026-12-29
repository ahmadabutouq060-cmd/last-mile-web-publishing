import { defineConfig } from "vitest/config";
import react from "@vitejs/plugin-react";
import path from "node:path";

export default defineConfig({
  plugins: [react()],
  test: {
    environment: "jsdom",
    globals: true,
    setupFiles: ["./src/test/setup.ts"],
    globalSetup: ["./src/test/pglite-global-setup.ts"],
    include: ["src/**/*.{test,spec}.{ts,tsx}"],
    // Starting PGlite is CPU-heavy and can take far longer than the 10s default on a busy machine.
    hookTimeout: 120_000,
  },
  resolve: {
    alias: { "@": path.resolve(__dirname, "./src") },
  },
});
