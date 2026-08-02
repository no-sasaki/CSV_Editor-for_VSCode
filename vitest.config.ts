import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    globals: true,
    environment: 'node',
    include: ['src/**/*.test.ts', 'test/unit/**/*.test.ts', 'test/acceptance/**/*.test.ts'],
    exclude: ['**/node_modules/**', '**/out/**', '**/dist/**']
  }
});
