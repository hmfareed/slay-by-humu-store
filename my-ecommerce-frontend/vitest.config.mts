import path from 'path';
import { defineConfig } from 'vitest/config';

// API tests call the route handlers in app/api directly, against a real
// MongoDB at MONGO_TEST_URI (see tests/README.md). Each test file gets its
// own database, and files run one at a time.
export default defineConfig({
  resolve: {
    alias: { '@': path.resolve(import.meta.dirname) },
  },
  test: {
    environment: 'node',
    include: ['tests/**/*.test.ts'],
    setupFiles: ['tests/setup.ts'],
    fileParallelism: false,
    testTimeout: 20_000,
    hookTimeout: 30_000,
  },
});
