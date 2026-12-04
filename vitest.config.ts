import { mergeConfig } from 'vite';
import { defineConfig } from 'vitest/config';
import viteConfig from './vite.config';

export default mergeConfig(
  viteConfig,
  defineConfig({
    test: {
      environment: 'jsdom',
      globals: true,
      maxWorkers: 1,
      // Full UI journeys are slower under V8 coverage on shared CI runners.
      testTimeout: 90000,
      include: ['src/**/*.test.{ts,tsx}', 'tests/integration/**/*.test.{ts,tsx}'],
      setupFiles: ['./tests/integration/setup.ts'],
      coverage: {
        provider: 'v8',
        include: ['src/**/*.{ts,tsx}'],
        // MSW fixtures/adapters are test infrastructure, never production behavior.
        exclude: ['src/**/*.test.*', 'src/**/*.d.ts', 'src/main.tsx', 'src/mocks/**'],
        reporter: ['text', 'lcovonly'],
        thresholds: { lines: 80, branches: 70, functions: 80, statements: 80 },
      },
    },
  }),
);
