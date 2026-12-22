import react from "@vitejs/plugin-react";
import { VitePWA } from "vite-plugin-pwa";
import { defineConfig } from "vitest/config";

export default defineConfig({
  plugins: [
    react(),
    VitePWA({
      registerType: "prompt",
      injectRegister: false,
      manifest: false,
      workbox: {
        globPatterns: ["**/*.{js,css,html,ico,png,svg,webmanifest}"],
        navigateFallback: "index.html",
        cleanupOutdatedCaches: true,
        runtimeCaching: [],
        skipWaiting: false,
        clientsClaim: false,
      },
    }),
  ],
  base: "/ovr-touch/",
  test: {
    environment: "node",
    setupFiles: ["./src/test/setup.ts"],
  },
});
