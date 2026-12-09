/// <reference types="vitest/config" />
import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import { VitePWA } from "vite-plugin-pwa";
import { readFileSync } from "node:fs";

const pkg = JSON.parse(readFileSync(new URL("./package.json", import.meta.url), "utf8")) as { version: string };

export default defineConfig({
  define: { __APP_VERSION__: JSON.stringify(pkg.version) },
  plugins: [
    react(),
    VitePWA({
      registerType: "prompt",
      includeAssets: ["favicon.svg", "apple-touch-icon.png"],
      manifest: {
        name: "Media Library Curator",
        short_name: "Library",
        description: "A personal library that remembers why.",
        lang: "en-GB",
        start_url: "/",
        scope: "/",
        display: "standalone",
        orientation: "portrait",
        background_color: "#F5F2EE",
        theme_color: "#F5F2EE",
        // Appears in the Android share sheet once installed; a share opens Quick capture.
        share_target: {
          action: "/share",
          method: "GET",
          params: { title: "title", text: "text", url: "url" },
        },
        icons: [
          { src: "icon-192.png", sizes: "192x192", type: "image/png" },
          { src: "icon-512.png", sizes: "512x512", type: "image/png" },
          { src: "icon-maskable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
        ],
      },
      workbox: {
        globPatterns: ["**/*.{js,css,html,svg,png,woff2}"],
        navigateFallback: "/index.html",
        // The fallback barcode reader is only downloaded on phones without a built-in one,
        // so it is cached the first time it is used rather than precached for everyone.
        runtimeCaching: [
          {
            urlPattern: ({ url }) => url.pathname.endsWith(".wasm"),
            handler: "CacheFirst",
            options: { cacheName: "barcode-reader", expiration: { maxEntries: 2 } },
          },
          {
            // Game artwork from RAWG (and Steam or Wikimedia Commons, for the Wikidata backup): kept on the
            // device once seen, so game pages work offline (spec 2.5). Always requested with CORS
            // so the pixels stay readable. Clearable in Settings.
            urlPattern: ({ url }) => ["media.rawg.io", "upload.wikimedia.org", "thumb.wikimedia.org", "shared.akamai.steamstatic.com"].includes(url.hostname),
            handler: "CacheFirst",
            options: {
              cacheName: "rawg-images",
              expiration: { maxEntries: 400 },
              cacheableResponse: { statuses: [200] },
            },
          },
        ],
      },
    }),
  ],
  test: {
    environment: "node",
    include: ["src/**/*.test.ts"],
  },
});
