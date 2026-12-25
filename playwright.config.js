const { defineConfig } = require('@playwright/test');

const productionBaseURL = process.env.NEXUS_BASE_URL;

module.exports = defineConfig({
  testDir: './tests/e2e',
  fullyParallel: false,
  retries: process.env.CI ? 1 : 0,
  reporter: 'line',
  use: {
    baseURL: productionBaseURL || 'http://127.0.0.1:4173',
    browserName: 'chromium',
    headless: true,
    viewport: { width: 1440, height: 900 },
  },
  // Production smoke checks exercise the deployed site; local CI starts a static server.
  webServer: productionBaseURL ? undefined : {
    command: 'python3 -m http.server 4173 --bind 127.0.0.1',
    url: 'http://127.0.0.1:4173',
    reuseExistingServer: !process.env.CI,
    timeout: 30000,
  },
});
