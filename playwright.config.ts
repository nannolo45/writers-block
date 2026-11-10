// Screen tests (tests/ui): the built screen in a plain browser, against the in-memory vault (host.ts), at laptop
// size and at phone size (390 px, touch, Android), in Chromium (like WebView2 and Android's WebView) and WebKit
// (like WebKitGTK on Linux). PLAN, section 10.
//   npx playwright test                       all four
//   npx playwright test --project=phone-chromium
import { defineConfig, devices } from "@playwright/test";

const ANDROID_UA = "Mozilla/5.0 (Linux; Android 14; Pixel 7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0 Mobile Safari/537.36";
const phone = { viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true, userAgent: ANDROID_UA, deviceScaleFactor: 2 };
const laptop = { viewport: { width: 1280, height: 800 } };

export default defineConfig({
  testDir: "tests/ui",
  timeout: 30_000,
  fullyParallel: true,
  reporter: [["list"]],
  use: { baseURL: "http://localhost:4173", trace: "off", screenshot: "only-on-failure" },
  webServer: {
    command: "npm run build --workspace app && cd app && npx vite preview --port 4173 --strictPort",
    url: "http://localhost:4173",
    reuseExistingServer: true,
    timeout: 120_000,
  },
  projects: [
    { name: "laptop-chromium", use: { ...devices["Desktop Chrome"], ...laptop } },
    { name: "phone-chromium", use: { ...devices["Desktop Chrome"], ...phone } },
    { name: "laptop-webkit", use: { ...devices["Desktop Safari"], ...laptop } },
    { name: "phone-webkit", use: { ...devices["Desktop Safari"], ...phone } },
  ],
});
