import { defineConfig } from "vitest/config";

// The site's TypeScript tests. SeekerScan's parser tests use node:test and run separately (npm run test:seekerscan).
export default defineConfig({
  test: { include: ["tests/**/*.test.ts"] },
});
