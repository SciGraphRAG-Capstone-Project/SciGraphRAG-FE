import { defineConfig, devices } from '@playwright/test';
import { existsSync } from 'node:fs';
import { loadEnvFile } from 'node:process';

if (existsSync('.env.integration.local')) loadEnvFile('.env.integration.local');

// Live failure snapshots can contain account details even when traces are off.
process.env.PLAYWRIGHT_NO_COPY_PROMPT = '1';

const gatewayValue = process.env.FE_LIVE_GATEWAY_URL;
if (!gatewayValue || !process.env.FE_LIVE_EMAIL || !process.env.FE_LIVE_PASSWORD)
  throw new Error(
    'Set FE_LIVE_GATEWAY_URL, FE_LIVE_EMAIL and FE_LIVE_PASSWORD for a dedicated test account.',
  );
const gateway = new URL(gatewayValue);
if (
  !['http:', 'https:'].includes(gateway.protocol) ||
  gateway.username ||
  gateway.password ||
  gateway.pathname !== '/' ||
  gateway.search ||
  gateway.hash
)
  throw new Error(
    'FE_LIVE_GATEWAY_URL must be a public Gateway origin without credentials or a path.',
  );

export default defineConfig({
  testDir: './tests/live',
  workers: 1,
  retries: 0,
  reporter: 'list',
  outputDir: './artifacts/live-browser-tests',
  preserveOutput: 'never',
  testMatch:
    process.env.FE_LIVE_PROJECT_MUTATIONS === 'true'
      ? ['auth.spec.ts', 'project.spec.ts']
      : ['auth.spec.ts'],
  use: {
    baseURL: 'http://localhost:5173',
    // Do not store login payloads, tokens or account information in test artifacts.
    trace: 'off',
    video: 'off',
    screenshot: 'off',
    serviceWorkers: 'block',
  },
  projects: [{ name: 'chromium', use: { ...devices['Desktop Chrome'] } }],
  webServer: {
    command: 'npm run dev -- --configLoader runner',
    url: 'http://localhost:5173',
    reuseExistingServer: false,
    env: { VITE_API_BASE_URL: gateway.origin, VITE_API_MOCKING: 'false' },
  },
});
