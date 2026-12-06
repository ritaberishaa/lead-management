import { defineConfig, devices } from '@playwright/test';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

/**
 * End-to-end tests against the real stack:
 * - the .NET API on its own port with a NEW SQLite database file, created and seeded with the five
 *   assignment leads plus twenty demo leads on start-up (so a run never depends on data left by an earlier run);
 * - the Angular app in API mode, proxied to that API;
 * - the Angular app in mock mode.
 * The ports differ from the normal development ports, so a running dev setup is never touched.
 */
const API_PORT = 5180;
const APP_PORT = 4280;
const MOCK_PORT = 4281;
const frontendDir = join(__dirname, '..');
const database = join(tmpdir(), 'leadline-e2e.db');
const isCI = !!process.env['CI'];

export default defineConfig({
  testDir: '.',
  outputDir: join(frontendDir, 'test-results'),
  // One worker, in file order: the journeys add leads, and the dashboard checks compare counts.
  fullyParallel: false,
  workers: 1,
  forbidOnly: isCI,
  retries: 0,
  reporter: isCI ? [['list'], ['html', { open: 'never', outputFolder: join(frontendDir, 'playwright-report') }]] : 'list',
  timeout: 30_000,
  expect: { timeout: 10_000 },
  use: {
    ...devices['Desktop Chrome'],
    viewport: { width: 1440, height: 900 },
    locale: 'en-US',
    timezoneId: 'Europe/Belgrade',
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure',
  },
  projects: [
    // Exact checks on the untouched seed data run first...
    { name: 'api-seed', testMatch: 'api/seed-data.spec.ts', use: { baseURL: `http://localhost:${APP_PORT}` } },
    // ...then the journeys, which create and edit their own leads.
    {
      name: 'api',
      testMatch: 'api/*.spec.ts',
      testIgnore: 'api/seed-data.spec.ts',
      dependencies: ['api-seed'],
      use: { baseURL: `http://localhost:${APP_PORT}` },
    },
    { name: 'mock', testMatch: 'mock/*.spec.ts', use: { baseURL: `http://localhost:${MOCK_PORT}` } },
  ],
  webServer: [
    {
      cwd: frontendDir,
      command: `node e2e/support/delete-database.mjs "${database}" && dotnet run --project ../backend/LeadManagement.Api --no-launch-profile`,
      url: `http://localhost:${API_PORT}/health`,
      env: {
        ASPNETCORE_ENVIRONMENT: 'Development',
        ASPNETCORE_URLS: `http://localhost:${API_PORT}`,
        ConnectionStrings__LeadManagement: `Data Source=${database}`,
      },
      reuseExistingServer: false,
      timeout: 240_000,
      stdout: 'ignore',
      stderr: 'pipe',
    },
    {
      cwd: frontendDir,
      command: `npx ng serve --port ${APP_PORT} --proxy-config e2e/support/proxy.e2e.json`,
      url: `http://localhost:${APP_PORT}`,
      env: { NG_CLI_ANALYTICS: 'false' },
      reuseExistingServer: false,
      timeout: 240_000,
    },
    {
      cwd: frontendDir,
      command: `npx ng serve --configuration mock --port ${MOCK_PORT}`,
      url: `http://localhost:${MOCK_PORT}`,
      env: { NG_CLI_ANALYTICS: 'false' },
      reuseExistingServer: false,
      timeout: 240_000,
    },
  ],
});
