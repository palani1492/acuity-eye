import { defineConfig, devices } from '@playwright/test';

export default defineConfig({
  // Voice specs time real listening windows; a busy CI runner can miss one. Retry there only.
  retries: process.env.CI ? 2 : 0,
  testDir: 'e2e',
  timeout: 30_000,
  // Headless and muted: no test run may make a sound (speech and clips are stubbed in e2e/silence.ts).
  use: { baseURL: process.env.BASE_URL ?? 'http://127.0.0.1:3100', permissions: [], headless: true, launchOptions: { args: ['--mute-audio', '--use-fake-device-for-media-stream', '--use-fake-ui-for-media-stream'] } },
  webServer: process.env.BASE_URL ? undefined : {
    command: 'npm run build && PORT=3100 SARVAM_API_KEY= node server/index.js',
    url: 'http://127.0.0.1:3100/api/health',
    reuseExistingServer: false,
  },
  projects: [
    // 14" MacBook Pro (1512×982 CSS px) and iPhone 16 Pro Max (440×956), on Chromium.
    { name: 'laptop', use: { ...devices['Desktop Chrome'], viewport: { width: 1512, height: 982 } } },
    {
      name: 'phone',
      use: {
        ...devices['Desktop Chrome'],
        viewport: { width: 440, height: 956 },
        deviceScaleFactor: 3,
        isMobile: true,
        hasTouch: true,
        userAgent: devices['iPhone 15 Pro Max'].userAgent,
      },
    },
  ],
});
