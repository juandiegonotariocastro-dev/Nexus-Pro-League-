const { defineConfig, devices } = require('@playwright/test');

const productionBaseURL = process.env.NEXUS_BASE_URL;

module.exports = defineConfig({
  testDir: './tests/e2e',
  // Each test owns an isolated browser context and mocks all Supabase traffic.
  // Two workers use the GitHub-hosted runner efficiently without overloading it.
  fullyParallel: true,
  workers: process.env.CI ? 2 : undefined,
  retries: process.env.CI ? 1 : 0,
  reporter: 'line',
  use: {
    baseURL: productionBaseURL || 'http://127.0.0.1:4173',
    headless: true,
    // The suite validates layout and interaction, not motion; reduced motion
    // prevents smooth-scroll animations from making WebKit pointer targets unstable.
    reducedMotion: 'reduce',
    actionTimeout: 10000,
    navigationTimeout: 20000,
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure',
    video: 'retain-on-failure',
  },
  projects: [
    {
      name: 'chromium-desktop',
      use: { ...devices['Desktop Chrome'] },
    },
    {
      name: 'firefox-desktop',
      use: { ...devices['Desktop Firefox'] },
    },
    {
      name: 'webkit-desktop',
      use: { ...devices['Desktop Safari'] },
    },
    {
      name: 'chromium-mobile',
      use: { ...devices['Pixel 7'] },
    },
    {
      name: 'webkit-iphone',
      use: { ...devices['iPhone 13'] },
    },
    {
      name: 'edge-desktop',
      use: { ...devices['Desktop Edge'], channel: 'msedge' },
    },
  ],
  // Production checks stay read-only. Local CI serves the repository statically.
  webServer: productionBaseURL ? undefined : {
    command: 'python3 -m http.server 4173 --bind 127.0.0.1',
    url: 'http://127.0.0.1:4173',
    reuseExistingServer: !process.env.CI,
    timeout: 30000,
  },
});
