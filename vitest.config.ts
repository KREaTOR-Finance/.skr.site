import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";

// The site's TypeScript tests. SeekerScan's parser tests use node:test and run separately (npm run test:seekerscan).
export default defineConfig({
  resolve: { alias: { "@": fileURLToPath(new URL(".", import.meta.url)) } },
  esbuild: { jsx: "automatic" },
  test: { include: ["tests/**/*.test.ts"] },
});
