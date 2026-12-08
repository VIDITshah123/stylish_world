import { defineConfig, devices } from '@playwright/test';
import path from 'node:path';

const rootDir = path.resolve(__dirname, '../..');

export default defineConfig({
  testDir: './e2e',
  timeout: 60_000,
  workers: 1,
  retries: 0,
  use: {
    baseURL: process.env.E2E_BASE_URL ?? 'http://127.0.0.1:3000',
    trace: 'on-first-retry',
  },
  webServer: [
    {
      command: 'pnpm --filter @stylish-world/api exec tsx src/server.ts',
      cwd: rootDir,
      url: 'http://127.0.0.1:4000/api/v1/healthz',
      reuseExistingServer: false,
      stdout: 'pipe',
      stderr: 'pipe',
      timeout: 60_000,
      env: {
        NODE_ENV: 'test',
        API_PORT: '4000',
        APP_URL: 'http://127.0.0.1:3000',
        API_URL: 'http://127.0.0.1:4000',
        DATABASE_PATH: path.join(rootDir, 'data', 'e2e.db'),
        UPLOAD_DIR: path.join(rootDir, 'uploads'),
        BACKUP_DIR: path.join(rootDir, 'data', 'backups'),
        ALLOW_DEV_AUTH: 'true',
        OWNER_EMAIL: 'owner@stylishworld.in',
        STORE_STATE_CODE: '24',
      },
    },
    {
      command: 'pnpm --filter @stylish-world/web exec next start -p 3000 -H 127.0.0.1',
      cwd: rootDir,
      url: 'http://127.0.0.1:3000',
      reuseExistingServer: false,
      stdout: 'pipe',
      stderr: 'pipe',
      timeout: 60_000,
      env: {
        API_URL: 'http://127.0.0.1:4000',
      },
    },
  ],
  projects: [
    {
      name: 'desktop',
      use: { ...devices['Desktop Chrome'], viewport: { width: 1440, height: 900 } },
    },
    {
      name: 'mobile',
      use: { ...devices['Pixel 5'], viewport: { width: 360, height: 780 } },
    },
  ],
});
