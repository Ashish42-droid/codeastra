import path from 'node:path';
import { defineConfig } from 'vitest/config';

export default defineConfig({
  resolve: {
    alias: {
      '@/backend': path.resolve(import.meta.dirname, 'backend'),
      '@/frontend': path.resolve(import.meta.dirname, 'frontend'),
      '@/tests': path.resolve(import.meta.dirname, 'tests'),
      '@': path.resolve(import.meta.dirname, '.'),
    },
  },
  test: {
    environment: 'node',
    include: ['tests/unit/**/*.test.ts'],
    coverage: {
      provider: 'v8',
      reporter: ['text', 'lcov'],
      include: ['backend/**/*.ts', 'frontend/lib/**/*.ts'],
      exclude: ['backend/dist/**'],
    },
  },
});
