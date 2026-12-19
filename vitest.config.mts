import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";

export default defineConfig({
  resolve: {
    // Same alias as tsconfig "paths", so route handlers can be tested as-is.
    alias: { "@": fileURLToPath(new URL(".", import.meta.url)) },
  },
});
