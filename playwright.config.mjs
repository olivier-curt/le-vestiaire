// Tests de bout en bout (npm run test:e2e) : le site construit est servi en local
// puis piloté dans Chromium, à la taille d'un téléphone.
import { defineConfig, devices } from "@playwright/test";

export default defineConfig({
  testDir: "tests/e2e",
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  reporter: process.env.CI ? "github" : "list",
  use: { baseURL: "http://localhost:4173", trace: "off" },
  projects: [{ name: "telephone", use: { ...devices["Pixel 7"] } }],
  webServer: {
    command: "npx vite build && npx vite preview --port 4173 --strictPort",
    url: "http://localhost:4173",
    reuseExistingServer: !process.env.CI,
  },
});
